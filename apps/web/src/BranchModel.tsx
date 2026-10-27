import { Badge } from './ui/Badge';
import { effectiveBranchModel, type CustomBranchModel } from '../../../packages/domain/src/branch-model';

/** The repository's effective branch model: GitFlow unless an administrator registered another one. */
export function BranchModelSummary({ model }: { model?: CustomBranchModel }) {
  const effective = effectiveBranchModel(model);
  return <details className="branch-model">
    <summary><Badge tone={effective.kind === 'gitflow' ? 'neutral' : 'brand'}>{effective.kind === 'gitflow' ? 'GitFlow' : 'Custom branch model'}</Badge></summary>
    <p>{effective.description}</p>
    <ul className="branch-rules">{effective.branches.map(branch => <li key={branch.pattern}>
      <code>{branch.pattern}</code>
      <span>{[branch.purpose, branch.base && `from ${branch.base}`, branch.target && `into ${branch.target}`].filter(Boolean).join(' · ')}</span>
    </li>)}</ul>
    <p className="branch-meta">{[effective.mergeStrategy && `Merge: ${effective.mergeStrategy}`, effective.neverDelete.length && `Never deleted: ${effective.neverDelete.join(', ')}`].filter(Boolean).join(' · ')}</p>
  </details>;
}
