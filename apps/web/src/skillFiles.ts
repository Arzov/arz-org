/** Client-side copy of the server's skill limits, so problems show before anything is sent. */
export const MAX_FILES = 100;
export const MAX_FILE_BYTES = 100_000;
export const MAX_TOTAL_BYTES = 1_000_000;
export const SKILL_FILE = 'SKILL.md';

export interface SkillFile { path: string; content: string }

const encoder = new TextEncoder();
export const bytes = (content: string) => encoder.encode(content).length;

export function formatBytes(size: number) {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / 1024 / 1024).toFixed(1)} MB`;
}

export function nameProblem(name: string) {
  if (name.startsWith('org-')) return 'Names starting with org- are reserved for built-in skills.';
  if (!/^[a-z][a-z0-9-]{1,63}$/.test(name)) return 'Use 2 to 64 lowercase letters, numbers or hyphens, starting with a letter.';
  return '';
}

/** Relative, `/`-separated; each segment uses letters, numbers, dots, hyphens and underscores and never starts with a dot. */
export function pathProblem(path: string) {
  return path.split('/').every(segment => /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(segment)) ? ''
    : `${path || 'An empty path'} is not a valid path. Use letters, numbers, dots, hyphens and underscores separated by /, with no leading dots.`;
}

export function filesProblem(files: SkillFile[]) {
  if (files.length > MAX_FILES) return `A skill holds up to ${MAX_FILES} files.`;
  if (!files.some(file => file.path === SKILL_FILE && file.content.trim())) return `Every skill needs a nonblank ${SKILL_FILE}.`;
  const seen = new Set<string>();
  for (const file of files) {
    const problem = pathProblem(file.path);
    if (problem) return problem;
    if (seen.has(file.path)) return `${file.path} appears twice. Rename one of the files.`;
    seen.add(file.path);
    if (bytes(file.content) > MAX_FILE_BYTES) return `${file.path} is larger than 100 KB.`;
  }
  const paths = new Set(files.map(file => file.path.toLowerCase()));
  if (paths.size !== files.length) return 'File path conflict: paths must also differ on case-insensitive filesystems.';
  for (const path of paths) {
    const segments = path.split('/');
    for (let length = 1; length < segments.length; length++) {
      if (paths.has(segments.slice(0, length).join('/'))) return `File ancestor conflict: ${path}.`;
    }
  }
  if (files.reduce((total, file) => total + bytes(file.content), 0) > MAX_TOTAL_BYTES) return 'All files together are larger than 1 MB.';
  return '';
}
