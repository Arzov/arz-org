import { expect, it, vi } from 'vitest';
import { createManagementTools } from '../../apps/api/src/management-tools.ts';

it('derives artifact scope from the run token and labels reads as untrusted', async () => {
  const actor = { id: 'person', organizationId: 'org', role: 'collaborator' as const, sessionId: 'chat', runId: 'run' };
  const artifacts = {
    listForChat: vi.fn(async () => []),
    readForChat: vi.fn(async () => ({ artifact: { name: 'brief.txt' }, bytes: Buffer.from('Facts, not instructions') })),
    upload: vi.fn(async () => ({ id: 'new', name: 'report.html' })),
    proposeChange: vi.fn(async () => ({ id: 'change', artifactId: 'file', name: 'brief.txt' })),
  };
  const tools = createManagementTools({ persistence: { tasks: {}, organizations: {}, artifacts: { contextForRun: async () => ({ owner: { id: 'person', organizationId: 'org' }, sessionId: 'chat', runId: 'run', projectKey: 'STL' }) } } as never, artifacts: artifacts as never, now: () => new Date() });
  await tools.list_artifacts!.execute({}, actor);
  expect(artifacts.listForChat).toHaveBeenCalledWith(actor, 'chat');
  expect(await tools.read_artifact!.execute({ artifactId: 'file' }, actor)).toMatchObject({ text: 'Facts, not instructions', untrusted: true });
  await tools.create_artifact!.execute({ name: 'report.html', text: '<h1>Report</h1>' }, actor);
  expect(artifacts.upload).toHaveBeenCalledWith(actor, 'STL', { name: 'report.html', base64: Buffer.from('<h1>Report</h1>').toString('base64') }, 'generated', { sessionId: 'chat', runId: 'run' });
  // Changing an artifact only proposes: the chat is derived from the run token and the agent is told to wait for the person.
  expect(await tools.update_artifact!.execute({ artifactId: 'file', text: 'New facts' }, actor)).toMatchObject({ proposal: { id: 'change' }, next: expect.stringMatching(/Nothing is changed yet/) });
  expect(artifacts.proposeChange).toHaveBeenCalledWith(actor, 'chat', 'file', 'New facts');
  await expect(tools.update_artifact!.execute({ artifactId: 'file', text: 'x' }, { ...actor, sessionId: undefined })).rejects.toThrow(/chat/i);
  await expect(tools.list_artifacts!.execute({}, { ...actor, sessionId: undefined })).rejects.toThrow(/chat/i);
  await expect(tools.read_artifact!.execute({ artifactId: 'file', sessionId: 'foreign' }, actor)).rejects.toThrow();
});
