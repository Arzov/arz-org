import { Badge } from './ui/Badge';
import type { CustomBranchModel } from '../../../packages/domain/src/branch-model';

/** The branch model an administrator registered for the repository, if any: the product assumes none. */
export function BranchModelSummary({ model }: { model?: CustomBranchModel }) {
  if (!model) return <details className="branch-model">
    <summary><Badge tone="neutral">No branch model set</Badge></summary>
    <p>The workflow comes from your organization's skills.</p>
  </details>;
  return <details className="branch-model">
    <summary><Badge tone="brand">Custom branch model</Badge></summary>
    <p>{model.description}</p>
    <ul className="branch-rules">{model.branches.map(branch => <li key={branch.pattern}>
      <code>{branch.pattern}</code>
      <span>{[branch.purpose, branch.base && `from ${branch.base}`, branch.target && `into ${branch.target}`].filter(Boolean).join(' · ')}</span>
    </li>)}</ul>
    <p className="branch-meta">{[model.mergeStrategy && `Merge: ${model.mergeStrategy}`, model.neverDelete.length && `Never deleted: ${model.neverDelete.join(', ')}`].filter(Boolean).join(' · ')}</p>
  </details>;
}
