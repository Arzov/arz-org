import { basename } from 'node:path';
import { TaskError } from '../../../packages/domain/src/tasks.ts';

export const MAX_PREVIEW_BYTES = 512 * 1024;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const imageExtension = /\.(?:png|jpe?g|gif|webp|avif|bmp|ico|svg)$/i;
export const SECRET_NAME = /^(?:\.env(?:\..*)?|\.npmrc|\.pypirc|\.netrc|id_(?:rsa|ed25519)(?:\..*)?|.*\.(?:pem|key|p12|pfx|jks|keystore|mobileprovision))$/i;

/** Signatures, not extensions alone, authorize inert image previews. */
export function imageMime(bytes: Buffer, path: string): string | undefined {
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return 'image/jpeg';
  if (/^GIF8[79]a$/.test(bytes.subarray(0, 6).toString('ascii'))) return 'image/gif';
  if (bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP') return 'image/webp';
  if (bytes.subarray(4, 8).toString() === 'ftyp' && /^(?:avif|avis)$/.test(bytes.subarray(8, 12).toString())) return 'image/avif';
  if (bytes.subarray(0, 2).toString() === 'BM') return 'image/bmp';
  if (bytes.subarray(0, 4).equals(Buffer.from([0, 0, 1, 0]))) return 'image/x-icon';
  if (/\.svg$/i.test(path) && /^\s*(?:<\?xml[^>]*>\s*)?(?:<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(bytes.toString('utf8'))) return 'image/svg+xml';
}

export function previewBytes(bytes: Buffer, path: string, size = bytes.length) {
  const mime = imageExtension.test(path) ? imageMime(bytes, path) : undefined;
  if (mime && bytes.length <= MAX_IMAGE_BYTES) return { kind: 'image' as const, path, size: bytes.length, mime, dataUrl: `data:${mime};base64,${bytes.toString('base64')}`, sensitive: false };
  if (bytes.length > MAX_PREVIEW_BYTES) throw new TaskError(409, 'File is larger than 512 KB to preview');
  if (bytes.subarray(0, 8192).includes(0)) throw new TaskError(409, 'Binary file preview is not supported');
  return { kind: 'text' as const, path, size, text: bytes.toString('utf8'), sensitive: SECRET_NAME.test(basename(path)) };
}
