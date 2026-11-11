export type FileChangeStatus = 'modified' | 'added' | 'deleted' | 'renamed' | 'untracked' | 'ignored';
export interface GitTreeEntry { name: string; path: string; type: 'dir' | 'file' | 'symlink' | 'other'; size: number | null; sensitive: boolean; status?: string | null }

/** Include removed paths and folders, and carry Git decorations into collapsed folders and ignored descendants. */
export function decorateGitTree(entries: GitTreeEntry[], statuses: Record<string, string>, directory: string): GitTreeEntry[] {
  const prefix = directory ? `${directory}/` : '';
  const children = new Map(entries.map(entry => [entry.path, { ...entry }]));
  const folders = new Map<string, string>();
  for (const [path, status] of Object.entries(statuses)) {
    const parts = path.replace(/\/$/, '').split('/');
    for (let index = 1; index < parts.length; index++) {
      const parent = parts.slice(0, index).join('/');
      if (!folders.has(parent) || status !== 'ignored') folders.set(parent, status === 'ignored' ? 'ignored' : 'modified');
    }
    if (!path.startsWith(prefix) || status !== 'deleted') continue;
    const rest = path.slice(prefix.length);
    if (!rest || rest.split('/').includes('.git')) continue;
    const name = rest.split('/')[0]!;
    const child = prefix + name;
    if (!children.has(child)) children.set(child, { name, path: child, type: rest.includes('/') ? 'dir' : 'file', size: null, sensitive: false });
  }
  for (const entry of children.values()) {
    const direct = statuses[entry.path] ?? statuses[`${entry.path}/`];
    const parts = entry.path.split('/');
    const ignored = parts.some((_, index) => statuses[parts.slice(0, index).join('/') + '/'] === 'ignored');
    entry.status = direct ?? (ignored ? 'ignored' : entry.type === 'dir' ? folders.get(entry.path) ?? null : null);
  }
  return [...children.values()].sort((a, b) => (a.type === 'dir' ? 0 : 1) - (b.type === 'dir' ? 0 : 1) || a.name.localeCompare(b.name));
}
