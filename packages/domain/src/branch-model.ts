/** One branch family: a literal name (`main`) or a pattern (`feat/{scope}-{task}-{slug}`, `{project}-dev`). */
export interface BranchRule { pattern: string; purpose?: string; base?: string; target?: string }
/** An administrator-defined model from the project registry (`branch_model`). */
export interface CustomBranchModel { description: string; branches: BranchRule[]; mergeStrategy?: string; neverDelete: string[] }
export type BranchModel = CustomBranchModel & { kind: 'gitflow' | 'custom' };

/** Every repository's model unless an administrator registers another one. */
export const GITFLOW: BranchModel = {
  kind: 'gitflow',
  description: 'GitFlow: long-lived dev and main. Work branches start from dev and merge back with --no-ff; releases and hotfixes merge into main and back into dev.',
  branches: [
    { pattern: 'main', purpose: 'Production' },
    { pattern: 'dev', purpose: 'Integration; pull requests target it by default' },
    // Names follow skills/arzov/arz-tch-technology/references/gitflow-guide.md.
    { pattern: 'feat/{scope}-{task}-{slug}', purpose: 'New work', base: 'dev', target: 'dev' },
    { pattern: 'fix/{scope}-{task}-{slug}', purpose: 'Fixes for dev', base: 'dev', target: 'dev' },
    { pattern: 'chore/{scope}-{task}-{slug}', purpose: 'Maintenance', base: 'dev', target: 'dev' },
    { pattern: 'rel/{scope}-{task}-{version}-{slug}', purpose: 'Release preparation; back-merged into dev', base: 'dev', target: 'main' },
    { pattern: 'hfx/{scope}-{task}-{version}-{slug}', purpose: 'Production fixes; back-merged into dev', base: 'main', target: 'main' },
  ],
  mergeStrategy: 'no-ff',
  neverDelete: ['main', 'dev'],
};

export function effectiveBranchModel(model?: CustomBranchModel): BranchModel {
  return model ? { kind: 'custom', ...model } : GITFLOW;
}
