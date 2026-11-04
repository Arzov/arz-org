/** One branch family: a literal name (`main`) or a pattern (`feat/{slug}`, `{project}-dev`). */
export interface BranchRule { pattern: string; purpose?: string; base?: string; target?: string }
/**
 * Optional description of how an organization's branches flow, registered per repository by an administrator.
 * It is informational metadata only: the product assumes no branching model, merge strategy or release process.
 * How a company works (branches, pull requests, merges, what happens when a task is done) lives in its own skills.
 */
export interface CustomBranchModel { description: string; branches: BranchRule[]; mergeStrategy?: string; neverDelete: string[] }
