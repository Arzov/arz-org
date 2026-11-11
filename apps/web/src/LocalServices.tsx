import { Square } from 'lucide-react';
import { activeLocalService, type LocalService } from '../../../packages/domain/src/local-services';

const stateName: Record<LocalService['status'], string> = {
  starting: 'Starting', running: 'Running', stop_requested: 'Stopping', stopped: 'Stopped', exited: 'Exited', failed: 'Failed',
};

/** Services outlive the action/revision that started them; each keeps its own stop control and log. */
export function LocalServices({ services, pending, onStop }: { services: LocalService[]; pending: boolean; onStop: (service: LocalService) => void }) {
  if (!services.length) return null;
  const active = services.filter(activeLocalService);
  return <section className="local-services" aria-label="Local services">
    <p><strong>Local services</strong> · {active.length} active</p>
    <p className="form-note">Each process runs independently. Starting another action or updating the review does not stop these services.</p>
    <ul className="local-service-list">{services.map(service => <li key={service.id} className={`local-service is-${service.status}`}>
      <div className="local-service-header"><strong>{service.executable}{service.port ? ` · :${service.port}` : ''}</strong>
        <span className={service.status === 'failed' ? 'error' : 'muted'} role="status">{activeLocalService(service) && service.connected === false ? 'Runner offline · state unconfirmed' : stateName[service.status]}{service.exitCode != null ? ` (${service.exitCode})` : ''}</span></div>
      <p className="form-note">{service.repository} · {service.target} · <code>{service.revision.slice(0, 8)}</code> · service <code>{service.id.slice(0, 8)}</code></p>
      <code className="local-service-command">{[service.executable, ...service.args].join(' ')}</code>
      {service.previousSource && activeLocalService(service) && <p className="notice is-warning">Started on an earlier review. Reuse it if unaffected; stop and start only this service if it needs the new code.</p>}
      {service.output && <details><summary>Process output</summary><pre className="work-output" aria-label={`Output of ${service.executable} ${service.id.slice(0, 8)}`}>{service.output.text || 'No output yet.'}</pre>{service.output.truncated && <p className="form-note">Only the most recent output is kept.</p>}</details>}
      {activeLocalService(service) && <div className="form-actions"><button type="button" className="ghost" aria-label={`Stop service ${service.id.slice(0, 8)}`} disabled={pending || service.status === 'stop_requested' || service.connected === false} onClick={() => onStop(service)}><Square size={13} aria-hidden="true" />{service.status === 'stop_requested' ? 'Stopping…' : 'Stop this service'}</button></div>}
    </li>)}</ul>
  </section>;
}
