import { join } from 'node:path';

/** Synthetic-free copy of an importable definitions folder (the `arz-ai` layout) used by tests; the real artifacts live in `Arzov/arz-ai`. */
export const DEFINITIONS = join(process.cwd(), 'tests/fixtures/definitions');
