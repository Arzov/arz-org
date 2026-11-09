import { randomBytes } from 'node:crypto';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import { z } from 'zod';
import { TaskError } from '../../../packages/domain/src/tasks.ts';
import type { ArtifactActions } from './artifacts.ts';
import { organizationFromQuery, sendSandboxedHtml } from './artifacts.ts';
import { previewBytes } from './file-preview.ts';
import { GoogleDriveError, type GoogleDrive, type GoogleDriveActor } from './google-drive.ts';

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';
const FOLDER = 'application/vnd.google-apps.folder';
const SHORTCUT = 'application/vnd.google-apps.shortcut';
const FIELDS = 'id,name,mimeType,size,modifiedTime,webViewLink,driveId,shortcutDetails(targetId,targetMimeType),capabilities(canEdit,canRename,canTrash,canDownload,canAddChildren)';
/** What a person can read of each Google-native type: Docs as a page, Sheets as rows, Slides as text, Drawings as an image. */
const NATIVE: Record<string, { read: { mime: string; extension: string }; download: { mime: string; extension: string } }> = {
  'application/vnd.google-apps.document': { read: { mime: 'text/html', extension: 'html' }, download: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', extension: 'docx' } },
  'application/vnd.google-apps.spreadsheet': { read: { mime: 'text/csv', extension: 'csv' }, download: { mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', extension: 'xlsx' } },
  'application/vnd.google-apps.presentation': { read: { mime: 'text/plain', extension: 'txt' }, download: { mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', extension: 'pptx' } },
  'application/vnd.google-apps.drawing': { read: { mime: 'image/png', extension: 'png' }, download: { mime: 'image/png', extension: 'png' } },
};
const READ_LIMIT = 10 * 1024 * 1024;
const DOWNLOAD_LIMIT = 100 * 1024 * 1024;
const ID = /^[A-Za-z0-9_-]{4,120}$/;
const bad = (message = 'Invalid request') => new GoogleDriveError(400, message);
const quote = (value: string) => `'${value.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const validName = (name: string) => name.length > 0 && name.length <= 255 && !/[\x00-\x1f\x7f/\\]/.test(name) && name !== '.' && name !== '..';

export interface DriveFile {
  id: string; name: string; mimeType: string; kind: 'folder' | 'file'; size: number | null; modifiedTime: string | null; webViewLink: string | null; driveId: string | null;
  /** A Google Doc, Sheet, Slides or Drawing: no bytes of its own, read and downloaded through an export. */
  google: boolean;
  can: { rename: boolean; trash: boolean; download: boolean; addChildren: boolean };
}
type Raw = { id?: string; name?: string; mimeType?: string; size?: string; modifiedTime?: string; webViewLink?: string; driveId?: string; shortcutDetails?: { targetId?: string; targetMimeType?: string }; capabilities?: Record<string, boolean> };

function file(raw: Raw): DriveFile {
  // A shortcut stands for what it points at: open that, not the shortcut.
  const shortcut = raw.mimeType === SHORTCUT && raw.shortcutDetails?.targetId ? raw.shortcutDetails : undefined;
  const mimeType = shortcut?.targetMimeType ?? raw.mimeType ?? 'application/octet-stream';
  const can = raw.capabilities ?? {};
  return {
    id: shortcut?.targetId ?? raw.id ?? '', name: raw.name ?? '', mimeType, kind: mimeType === FOLDER ? 'folder' : 'file', size: raw.size ? Number(raw.size) : null,
    modifiedTime: raw.modifiedTime ?? null, webViewLink: raw.webViewLink ?? null, driveId: raw.driveId ?? null, google: mimeType in NATIVE,
    can: { rename: can.canRename !== false, trash: can.canTrash !== false, download: can.canDownload !== false, addChildren: can.canAddChildren !== false },
  };
}

/**
 * The person's Drive and shared drives, read and changed with their own Google account: Google decides what each action may do,
 * and this only reports it. Changes are the person's own clicks (rename, new folder, upload, move to trash: never a permanent delete).
 */
export function createGoogleDriveFiles(options: { drive: GoogleDrive; artifacts: Pick<ArtifactActions, 'upload'>; fetch?: typeof fetch }) {
  const call = options.fetch ?? fetch;

  async function send(actor: GoogleDriveActor, url: string, init: RequestInit = {}, retried = false): Promise<Response> {
    const token = await options.drive.accessToken(actor);
    const response = await call(url, { ...init, headers: { ...init.headers as Record<string, string>, Authorization: `Bearer ${token}` } });
    if (response.status === 401 && !retried) { options.drive.forgetToken(actor); return send(actor, url, init, true); }
    if (response.ok) return response;
    const reason = await response.json().then((body: { error?: { errors?: { reason?: string }[] } }) => body.error?.errors?.[0]?.reason ?? '', () => '');
    if (response.status === 401) throw new GoogleDriveError(409, 'Google Drive needs to be connected again.');
    if (response.status === 404) throw new GoogleDriveError(404, 'That file is not available to you in Google Drive.');
    if (response.status === 429 || /rateLimit|quota/i.test(reason)) throw new GoogleDriveError(429, 'Google Drive is busy. Try again in a moment.');
    if (response.status === 403) throw new GoogleDriveError(403, /download/i.test(reason) ? 'Google does not allow downloading this file.' : 'Your Google account is not allowed to do that.');
    throw new GoogleDriveError(502, 'Google Drive could not do that right now.');
  }
  const json = async <T>(actor: GoogleDriveActor, url: string, init?: RequestInit) => await (await send(actor, url, init)).json() as T;
  const meta = (id: string) => `${API}/files/${id}?supportsAllDrives=true&fields=${encodeURIComponent(FIELDS)}`;
  const id = (value: string) => { if (!ID.test(value)) throw bad(); return value; };

  /** The bytes a person can read or keep: the file itself, or the export a Google-native one needs. */
  async function bytesOf(actor: GoogleDriveActor, target: DriveFile, purpose: 'read' | 'download') {
    if (!target.can.download && !target.google) throw new GoogleDriveError(403, 'Google does not allow downloading this file.');
    const native = NATIVE[target.mimeType];
    const limit = purpose === 'read' ? READ_LIMIT : DOWNLOAD_LIMIT;
    if (!native && target.size !== null && target.size > limit) throw new TaskError(409, `File is larger than ${limit / 1024 / 1024} MB to ${purpose === 'read' ? 'preview' : 'download'}`);
    const url = native ? `${API}/files/${target.id}/export?mimeType=${encodeURIComponent(native[purpose].mime)}` : `${API}/files/${target.id}?alt=media&supportsAllDrives=true`;
    const bytes = Buffer.from(await (await send(actor, url)).arrayBuffer());
    if (bytes.length > limit) throw new TaskError(409, `File is larger than ${limit / 1024 / 1024} MB to ${purpose === 'read' ? 'preview' : 'download'}`);
    const extension = native?.[purpose].extension;
    const name = extension && !target.name.toLowerCase().endsWith(`.${extension}`) ? `${target.name}.${extension}` : target.name;
    return { bytes, name, mime: native?.[purpose].mime ?? target.mimeType };
  }
  const get = async (actor: GoogleDriveActor, fileId: string) => file(await json<Raw>(actor, meta(id(fileId))));

  return {
    /** Where the person can start: their own drive, what others shared with them, and the shared drives they belong to. */
    async drives(actor: GoogleDriveActor) {
      const drives: { id: string; name: string }[] = [];
      let pageToken = '';
      for (let page = 0; page < 5; page++) {
        const result = await json<{ drives?: { id?: string; name?: string }[]; nextPageToken?: string }>(actor, `${API}/drives?pageSize=100&fields=${encodeURIComponent('nextPageToken,drives(id,name)')}${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`);
        for (const entry of result.drives ?? []) if (entry.id) drives.push({ id: entry.id, name: entry.name ?? entry.id });
        if (!result.nextPageToken) break;
        pageToken = result.nextPageToken;
      }
      return drives.sort((a, b) => a.name.localeCompare(b.name));
    },
    /** A new shared drive; Google (and the Workspace administrator's policy) decides whether this account may create one. The request ID makes a retry safe. */
    async createDrive(actor: GoogleDriveActor, name: string) {
      if (!validName(name)) throw bad('That name is not valid.');
      const created = await json<{ id?: string; name?: string }>(actor, `${API}/drives?requestId=${randomBytes(16).toString('hex')}&fields=${encodeURIComponent('id,name')}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) });
      return { id: created.id ?? '', name: created.name ?? name };
    },
    /** A folder's contents (`root` for My Drive, `shared` for what was shared with the person) or a search across everything they reach. */
    async list(actor: GoogleDriveActor, input: { parent?: string; driveId?: string; search?: string; pageToken?: string }) {
      const parent = input.parent ?? 'root';
      const search = input.search?.trim();
      const params = new URLSearchParams({ pageSize: '100', fields: `nextPageToken,files(${FIELDS})`, orderBy: 'folder,name_natural', supportsAllDrives: 'true', includeItemsFromAllDrives: 'true' });
      if (search) { params.set('q', `name contains ${quote(search)} and trashed = false`); params.set('corpora', 'allDrives'); }
      else if (parent === 'shared') params.set('q', 'sharedWithMe = true and trashed = false');
      else {
        params.set('q', `${quote(parent === 'root' ? 'root' : id(parent))} in parents and trashed = false`);
        if (input.driveId) { params.set('corpora', 'drive'); params.set('driveId', id(input.driveId)); }
      }
      if (input.pageToken) params.set('pageToken', input.pageToken);
      const result = await json<{ files?: Raw[]; nextPageToken?: string }>(actor, `${API}/files?${params}`);
      return { files: (result.files ?? []).map(file).filter((entry) => entry.id), nextPageToken: result.nextPageToken ?? null };
    },
    get,
    /** What the previewer shows: text, an image, or why there is nothing to show. A Google Doc is read as a page. */
    async preview(actor: GoogleDriveActor, fileId: string) {
      const target = await get(actor, fileId);
      if (target.kind === 'folder') throw new TaskError(409, 'A folder has no preview');
      const { bytes, name } = await bytesOf(actor, target, 'read');
      return previewBytes(bytes, name);
    },
    /** The HTML of a web page or Google Doc, for the sandboxed frame. */
    async html(actor: GoogleDriveActor, fileId: string) {
      const target = await get(actor, fileId);
      if (!(/\.html?$/i.test(target.name) || target.mimeType === 'text/html' || target.mimeType === 'application/vnd.google-apps.document')) throw new TaskError(409, 'Only web pages and Google Docs can be shown as a page');
      return (await bytesOf(actor, target, 'read')).bytes.toString('utf8');
    },
    async download(actor: GoogleDriveActor, fileId: string) {
      const target = await get(actor, fileId);
      if (target.kind === 'folder') throw new TaskError(409, 'A folder cannot be downloaded');
      return bytesOf(actor, target, 'download');
    },
    /** Keeps a copy in Zorg's artifacts, where agents and the previewer can work with it. Google files come as readable exports. */
    async importToArtifacts(actor: GoogleDriveActor, fileId: string) {
      const target = await get(actor, fileId);
      if (target.kind === 'folder') throw new TaskError(409, 'A folder cannot be imported');
      const { bytes, name } = await bytesOf(actor, target, 'read');
      return options.artifacts.upload({ id: actor.id, organizationId: actor.organizationId }, null, { name, base64: bytes.toString('base64') }, 'upload');
    },
    async createFolder(actor: GoogleDriveActor, input: { parent: string; name: string }) {
      if (!validName(input.name)) throw bad('That name is not valid.');
      const body = { name: input.name, mimeType: FOLDER, parents: [input.parent === 'root' ? 'root' : id(input.parent)] };
      return file(await json<Raw>(actor, `${API}/files?supportsAllDrives=true&fields=${encodeURIComponent(FIELDS)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }));
    },
    async upload(actor: GoogleDriveActor, input: { parent: string; name: string; bytes: Buffer; mimeType: string }) {
      if (!validName(input.name)) throw bad('That name is not valid.');
      const boundary = `zorg-${randomBytes(12).toString('hex')}`;
      const metadata = JSON.stringify({ name: input.name, parents: [input.parent === 'root' ? 'root' : id(input.parent)] });
      const body = Buffer.concat([
        Buffer.from(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${input.mimeType}\r\n\r\n`), input.bytes, Buffer.from(`\r\n--${boundary}--`),
      ]);
      return file(await json<Raw>(actor, `${UPLOAD}/files?uploadType=multipart&supportsAllDrives=true&fields=${encodeURIComponent(FIELDS)}`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body }));
    },
    async rename(actor: GoogleDriveActor, fileId: string, name: string) {
      if (!validName(name)) throw bad('That name is not valid.');
      return file(await json<Raw>(actor, `${API}/files/${id(fileId)}?supportsAllDrives=true&fields=${encodeURIComponent(FIELDS)}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name }) }));
    },
    /** Moves a file or folder under another folder (or shared drive root), keeping its ID so existing links keep working. Google decides whether this account may. */
    async move(actor: GoogleDriveActor, fileId: string, destination: string) {
      const target = id(fileId);
      const parent = destination === 'root' ? 'root' : id(destination);
      const current = await json<{ parents?: string[] }>(actor, `${API}/files/${target}?supportsAllDrives=true&fields=parents`);
      const params = new URLSearchParams({ supportsAllDrives: 'true', fields: FIELDS, addParents: parent });
      if (current.parents?.length) params.set('removeParents', current.parents.join(','));
      return file(await json<Raw>(actor, `${API}/files/${target}?${params}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{}' }));
    },
    /** Sends to Google's trash, where it can be restored; there is no permanent delete here. */
    async trash(actor: GoogleDriveActor, fileId: string) {
      await json<Raw>(actor, `${API}/files/${id(fileId)}?supportsAllDrives=true&fields=id`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) });
      return { trashed: true };
    },
  };
}
export type GoogleDriveFiles = ReturnType<typeof createGoogleDriveFiles>;

export function registerGoogleDriveFilesRoutes(server: FastifyInstance, options: {
  files: GoogleDriveFiles;
  authorize: (request: FastifyRequest, reply: FastifyReply) => Promise<GoogleDriveActor | undefined>;
}) {
  const { files } = options;
  const route = (operation: (request: FastifyRequest, reply: FastifyReply, actor: GoogleDriveActor) => Promise<unknown>) => async (request: FastifyRequest, reply: FastifyReply) => {
    const actor = await options.authorize(request, reply);
    if (!actor) return;
    try { return await operation(request, reply, actor); }
    catch (error) {
      if (error instanceof GoogleDriveError || error instanceof TaskError) return reply.code(error.statusCode).send({ error: error.message });
      if (error instanceof z.ZodError) return reply.code(400).send({ error: 'Invalid request' });
      throw error;
    }
  };
  const fileId = (request: FastifyRequest) => (request.params as { id: string }).id;
  const driveId = z.string().regex(ID);
  const parent = z.union([z.literal('root'), z.literal('shared'), z.string().regex(ID)]);
  const name = z.string().min(1).max(255);
  const attachment = (filename: string) => `attachment; filename="download"; filename*=UTF-8''${encodeURIComponent(filename).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16)}`)}`;

  server.get('/api/google-drive/drives', route(async (_request, reply, actor) => { reply.header('Cache-Control', 'private, no-store'); return { drives: await files.drives(actor) }; }));
  server.get('/api/google-drive/files', route(async (request, reply, actor) => {
    const query = z.strictObject({ parent: parent.optional(), driveId: driveId.optional(), search: z.string().max(200).optional(), pageToken: z.string().max(2000).optional() }).parse(request.query);
    reply.header('Cache-Control', 'private, no-store');
    return files.list(actor, query);
  }));
  server.get('/api/google-drive/files/:id/preview', route(async (request, reply, actor) => { reply.header('Cache-Control', 'private, no-store').header('X-Content-Type-Options', 'nosniff'); return files.preview(actor, fileId(request)); }));
  server.get('/api/google-drive/files/:id/render', { onRequest: organizationFromQuery }, route(async (request, reply, actor) => {
    z.strictObject({ scripts: z.literal('1').optional(), org: z.string().min(1).max(100).optional() }).parse(request.query);
    return sendSandboxedHtml(reply, await files.html(actor, fileId(request)), (request.query as { scripts?: string }).scripts === '1');
  }));
  server.get('/api/google-drive/files/:id/download', route(async (request, reply, actor) => {
    const { bytes, name: filename, mime } = await files.download(actor, fileId(request));
    return reply.header('Content-Type', mime).header('Content-Disposition', attachment(filename)).header('Cache-Control', 'private, no-store').header('X-Content-Type-Options', 'nosniff').send(bytes);
  }));
  server.post('/api/google-drive/files/:id/import', route(async (request, reply, actor) => reply.code(201).send({ artifact: await files.importToArtifacts(actor, fileId(request)) })));
  server.post('/api/google-drive/folders', route(async (request, reply, actor) => reply.code(201).send({ file: await files.createFolder(actor, z.strictObject({ parent, name }).parse(request.body)) })));
  server.post('/api/google-drive/files', { bodyLimit: 14 * 1024 * 1024 }, route(async (request, reply, actor) => {
    const input = z.strictObject({ parent, name, base64: z.string().max(14 * 1024 * 1024), mimeType: z.string().max(200).regex(/^[\w.+-]+\/[\w.+-]+$/).optional() }).parse(request.body);
    const bytes = Buffer.from(input.base64, 'base64');
    if (bytes.length > 10 * 1024 * 1024 || bytes.toString('base64') !== input.base64) throw bad('That file cannot be uploaded.');
    return reply.code(201).send({ file: await files.upload(actor, { parent: input.parent, name: input.name, bytes, mimeType: input.mimeType ?? 'application/octet-stream' }) });
  }));
  server.patch('/api/google-drive/files/:id', route(async (request, _reply, actor) => ({ file: await files.rename(actor, fileId(request), z.strictObject({ name }).parse(request.body).name) })));
  server.post('/api/google-drive/files/:id/trash', route(async (request, _reply, actor) => files.trash(actor, fileId(request))));
}
