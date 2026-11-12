import { localFileActionPaths } from '../../../packages/domain/src/local-file-actions.ts';
import { assertWithinWorkFolder, loadRoot } from './config.ts';

/** Repeat the lexical policy on the computer and check existing path components for escaping symlinks. */
export async function assertLocalFileAction(input: Parameters<typeof localFileActionPaths>[0], cwd: string): Promise<void> {
  const paths = localFileActionPaths(input, { root: await loadRoot(), cwd, platform: process.platform });
  for (const path of paths) await assertWithinWorkFolder(path);
}
