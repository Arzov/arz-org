import { useEffect, useRef, useState } from 'react';
import { activeOrganizationId, ApiError, request } from './api';

export interface DraftChatAttachment {
  clientId: string; name: string; size: number; mime: string; previewUrl?: string;
  status: 'ready' | 'uploading' | 'error'; error?: string;
}
interface LocalAttachment extends DraftChatAttachment { file: File; dataUrl?: string; serverId?: string }

/** Only raster data URLs are ever rendered; SVG and arbitrary HTML stay downloads. */
export const safeAttachmentImage = (value: unknown): value is string => typeof value === 'string' && /^data:image\/(png|jpeg|gif|webp|avif);base64,[a-z0-9+/=\s]*$/i.test(value);

function readFile(file: File, signal: AbortSignal): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    const abort = () => { reader.abort(); reject(new DOMException('Aborted', 'AbortError')); };
    if (signal.aborted) { abort(); return; }
    signal.addEventListener('abort', abort, { once: true });
    const finish = () => signal.removeEventListener('abort', abort);
    reader.onload = () => { finish(); resolve(String(reader.result)); };
    reader.onerror = () => { finish(); reject(new Error(`Cannot read ${file.name}.`)); };
    reader.onabort = finish;
    reader.readAsDataURL(file);
  });
}

/** Draft bytes remain local until upload(); clear only after the message ACK, discard on abandonment. */
export function useChatAttachments(onSessionExpired: () => void) {
  const [items, setItems] = useState<DraftChatAttachment[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const entries = useRef<LocalAttachment[]>([]);
  const mounted = useRef(true);
  const epoch = useRef(0);
  const operation = useRef<AbortController | null>(null);
  const uploading = useRef<Promise<string[]> | null>(null);
  const protectedIds = useRef(new Set<string>());
  const deferredDeletes = useRef(new Map<string, string | null>());
  const organization = activeOrganizationId();
  const owner = useRef(organization);
  const expired = useRef(onSessionExpired);
  expired.current = onSessionExpired;
  const publish = () => { if (mounted.current) setItems(entries.current.map(({ file: _file, dataUrl: _dataUrl, serverId: _serverId, ...item }) => item)); };
  const current = (version: number) => mounted.current && epoch.current === version && activeOrganizationId() === owner.current;
  function deleteStaged(id: string, org: string | null) {
    // Never send a previous organization's ID under a new organization's header. Server TTL is the fallback.
    if (activeOrganizationId() !== org) return;
    void request(`/api/chat/attachments/${encodeURIComponent(id)}`, undefined, undefined, 'DELETE').catch(() => { /* Staged-byte TTL covers failed cleanup. */ });
  }
  function reset(removeBytes: boolean, update = true) {
    epoch.current++; operation.current?.abort(); operation.current = null; uploading.current = null;
    if (removeBytes) for (const item of entries.current) if (item.serverId) {
      if (protectedIds.current.has(item.serverId)) deferredDeletes.current.set(item.serverId, owner.current);
      else deleteStaged(item.serverId, owner.current);
    }
    entries.current = [];
    if (update && mounted.current) { publish(); setError(null); setBusy(false); }
  }
  useEffect(() => {
    mounted.current = true;
    if (owner.current !== organization) { reset(true); owner.current = organization; }
    return () => { mounted.current = false; reset(true, false); };
  }, [organization]);

  function add(files: File[]) {
    if (!files.length || operation.current || activeOrganizationId() !== owner.current) return;
    const all = [...entries.current.map(item => item.file), ...files];
    const problem = all.length > 8 ? 'Attach at most 8 files.'
      : files.some(file => file.size > 10 * 1024 * 1024) ? 'Each attachment must be at most 10 MiB.'
        : all.reduce((size, file) => size + file.size, 0) > 25 * 1024 * 1024 ? 'Attachments must total at most 25 MiB.' : null;
    if (problem) { setError(problem); return; }
    const added: LocalAttachment[] = files.map(file => ({ file, clientId: crypto.randomUUID(), name: file.name, size: file.size, mime: file.type || 'application/octet-stream', status: 'uploading' }));
    entries.current.push(...added); publish(); setError(null); setBusy(true);
    const controller = new AbortController(); operation.current = controller;
    const version = epoch.current;
    void (async () => {
      for (const item of added) {
        try {
          const data = await readFile(item.file, controller.signal);
          if (!current(version)) return;
          item.dataUrl = data; item.previewUrl = safeAttachmentImage(data) ? data : undefined; item.status = 'ready';
        } catch (cause) {
          if (!current(version)) return;
          item.status = 'error'; item.error = cause instanceof Error ? cause.message : 'Cannot read attachment.'; setError(item.error);
        }
        publish();
      }
    })().finally(() => { if (current(version)) { operation.current = null; setBusy(false); } });
  }
  function remove(clientId: string) {
    if (operation.current || activeOrganizationId() !== owner.current) return;
    const item = entries.current.find(entry => entry.clientId === clientId);
    if (item?.serverId) deleteStaged(item.serverId, owner.current);
    entries.current = entries.current.filter(entry => entry.clientId !== clientId);
    publish(); setError(entries.current.find(entry => entry.error)?.error ?? null);
  }
  function upload(): Promise<string[]> {
    if (uploading.current) return uploading.current;
    if (operation.current || activeOrganizationId() !== owner.current) return Promise.reject(new Error('Attachments are not ready.'));
    const controller = new AbortController(); operation.current = controller;
    const version = epoch.current; const org = owner.current;
    setBusy(true); setError(null);
    const pending = (async () => {
      for (const item of entries.current) {
        if (!current(version)) throw new Error('Attachment upload cancelled.');
        if (item.serverId) continue;
        item.status = 'uploading'; item.error = undefined; publish();
        try {
          const data = item.dataUrl ?? await readFile(item.file, controller.signal);
          if (!current(version)) throw new Error('Attachment upload cancelled.');
          const response = await request('/api/chat/attachments', { name: item.name, base64: data.slice(data.indexOf(',') + 1) }, controller.signal);
          const result = await response.json() as { attachment?: { id?: string } };
          const id = result.attachment?.id;
          if (!id || typeof id !== 'string') throw new Error('Invalid attachment response.');
          if (!current(version)) { deleteStaged(id, org); throw new Error('Attachment upload cancelled.'); }
          item.serverId = id; item.status = 'ready'; publish();
        } catch (cause) {
          if (current(version)) {
            item.status = 'error'; item.error = cause instanceof ApiError ? cause.detail ?? cause.message : cause instanceof Error ? cause.message : 'Attachment upload failed.';
            setError(item.error); publish();
            if (cause instanceof ApiError && cause.status === 401) expired.current();
          }
          throw cause;
        }
      }
      if (!current(version)) throw new Error('Attachment upload cancelled.');
      return entries.current.map(item => item.serverId!);
    })().finally(() => { if (current(version)) { operation.current = null; uploading.current = null; setBusy(false); } });
    uploading.current = pending;
    return pending;
  }
  function holdForSend() {
    const ids = entries.current.flatMap(item => item.serverId ? [item.serverId] : []);
    for (const id of ids) protectedIds.current.add(id);
    return (accepted: boolean) => {
      for (const id of ids) {
        protectedIds.current.delete(id);
        if (deferredDeletes.current.has(id)) {
          const org = deferredDeletes.current.get(id)!;
          deferredDeletes.current.delete(id);
          if (!accepted) deleteStaged(id, org);
        }
      }
    };
  }
  return { items, add, remove, upload, holdForSend, clear: () => reset(false), discard: () => reset(true), busy, error };
}
