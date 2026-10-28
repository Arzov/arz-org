import { Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Badge } from './ui/Badge';
import { Button } from './ui/Button';
import { Field } from './ui/Field';
import { Select } from './ui/Select';
import type { BranchRule, CustomBranchModel } from '../../../packages/domain/src/branch-model';

export const MERGE_STRATEGIES = ['no-ff', 'squash', 'rebase', 'fast-forward', 'direct'] as const;
const STARTER: CustomBranchModel = { description: '', branches: [{ pattern: 'main', purpose: 'Production' }], mergeStrategy: 'no-ff', neverDelete: ['main'] };
const RULE_FIELDS = ['pattern', 'purpose', 'base', 'target'] as const;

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

/** What blocks saving a custom model, or an empty string. */
export function branchModelProblem(model?: CustomBranchModel) {
  if (!model) return '';
  if (!model.description.trim()) return 'Describe how branches flow.';
  if (!model.branches.length) return 'Add at least one branch.';
  if (model.branches.some(branch => !branch.pattern.trim())) return 'Every branch needs a pattern.';
  return '';
}

/** Trimmed copy without empty optional fields, as the server stores it. */
export function cleanBranchModel(model: CustomBranchModel): CustomBranchModel {
  const branches = model.branches.map(branch => Object.fromEntries(RULE_FIELDS.map(field => [field, branch[field]?.trim()]).filter(([, value]) => value)) as unknown as BranchRule);
  return { description: model.description.trim(), branches, mergeStrategy: model.mergeStrategy ?? 'no-ff', neverDelete: model.neverDelete };
}

/** No branch model by default; one can describe its branches, merge strategy and protected names. */
export function BranchModelEditor({ value, onChange }: { value?: CustomBranchModel; onChange: (value?: CustomBranchModel) => void }) {
  const [neverDelete, setNeverDelete] = useState((value ?? STARTER).neverDelete.join(', '));
  const rule = (model: CustomBranchModel, index: number, field: typeof RULE_FIELDS[number], text: string) => onChange({ ...model, branches: model.branches.map((branch, at) => at === index ? { ...branch, [field]: text } : branch) });
  return <fieldset className="branch-model-editor"><legend>Branches</legend>
    <Field id="branch-model-kind" label="Branch model"><Select id="branch-model-kind" value={value ? 'custom' : 'none'}
      onChange={kind => { setNeverDelete(STARTER.neverDelete.join(', ')); onChange(kind === 'custom' ? { ...STARTER, branches: [...STARTER.branches] } : undefined); }}
      options={[{ value: 'none', label: 'None' }, { value: 'custom', label: 'Describe one' }]} /></Field>
    {value && <>
      <Field id="branch-model-description" label="Model description"><textarea id="branch-model-description" rows={2} value={value.description} onChange={event => onChange({ ...value, description: event.target.value })} /></Field>
      <ul className="branch-rows">{value.branches.map((branch, index) => <li key={index}>
        {RULE_FIELDS.map(field => <input key={field} aria-label={`Branch ${index + 1} ${field}`} placeholder={field} className={field === 'pattern' ? 'mono' : undefined} value={branch[field] ?? ''} onChange={event => rule(value, index, field, event.target.value)} />)}
        <Button variant="ghost" icon={Trash2} iconOnly aria-label={`Remove branch ${index + 1}`} onClick={() => onChange({ ...value, branches: value.branches.filter((_, at) => at !== index) })} />
      </li>)}</ul>
      <Button icon={Plus} onClick={() => onChange({ ...value, branches: [...value.branches, { pattern: '' }] })}>Add branch</Button>
      <div className="field-pair">
        <Field id="branch-model-merge" label="Merge strategy"><Select id="branch-model-merge" value={value.mergeStrategy ?? 'no-ff'} onChange={mergeStrategy => onChange({ ...value, mergeStrategy })}
          options={MERGE_STRATEGIES.map(strategy => ({ value: strategy, label: strategy }))} /></Field>
        <Field id="branch-model-never-delete" label="Never delete" hint="Comma-separated branch names or patterns.">
          <input id="branch-model-never-delete" className="mono" aria-describedby="branch-model-never-delete-hint" value={neverDelete}
            onChange={event => { setNeverDelete(event.target.value); onChange({ ...value, neverDelete: event.target.value.split(',').map(entry => entry.trim()).filter(Boolean) }); }} /></Field>
      </div>
    </>}
  </fieldset>;
}
