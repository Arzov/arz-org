import { ChevronRight } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ApiError, failureMessage, request } from './api';
import { Button } from './ui/Button';
import type { IconComponent } from './ui/BrandIcons';
import { CloudflareIcon, NgrokIcon } from './ui/BrandIcons';
import { Notice } from './ui/Notice';
import { PageHeader } from './ui/PageHeader';

type Mode = 'off' | 'cloudflare' | 'ngrok';
interface Publication {
  mode: Mode; hostname: string | null;
  status: { state: 'stopped' | 'starting' | 'running' | 'error'; url: string | null; error: string | null };
  secrets: { cloudflare: boolean; ngrok: boolean };
  mfa: { you: boolean; missing: number };
  origin: string;
}
const link = (href: string, text: string) => <a href={href} target="_blank" rel="noopener noreferrer">{text}</a>;
const choicesFor = (origin: string): { mode: Mode; label: string; hint: string; icon?: IconComponent; steps?: ReactNode[] }[] => [
  { mode: 'off', label: 'Off', hint: 'Only reachable on this computer.' },
  { mode: 'cloudflare', label: 'Cloudflare Tunnel with my domain', icon: CloudflareIcon,
    hint: 'A stable address on a domain you own, such as a subdomain like zorg.example.com. The domain must use Cloudflare for its DNS.', steps: [
      <>You need a domain whose DNS is on Cloudflare. If it already is, you only add a subdomain: nothing else changes for the rest of the domain. A new domain costs about US$10 a year at any registrar, and adding it to Cloudflare is free. Without a domain, use ngrok instead.</>,
      <>In {link('https://one.dash.cloudflare.com', 'Cloudflare Zero Trust')} open <strong>Networks → Tunnels</strong>, create a tunnel of type <strong>Cloudflared</strong> and name it, for example <code>zorg</code>. If you already have a tunnel for this server, open it instead.</>,
      <>Copy the <strong>tunnel token</strong> Cloudflare shows (the long string after <code>--token</code>, or the whole install command; the token is picked out of it) and keep it at hand. Save the tunnel; you do not need to run anything on your own computer.</>,
      <>Before pressing Apply, create the route: in the tunnel's <strong>Routes</strong> tab choose <strong>Add route</strong> and pick the option to publish an application with a hostname: subdomain <code>zorg</code>, your domain (for example <code>example.com</code>), service type <code>HTTP</code>, URL <code>http://{origin}</code> (where this server's app answers). Cloudflare creates the DNS record for you. If that name already has a DNS record, delete it first in the domain's DNS settings, or the route is refused.</>,
      <>Now come back here: paste the token, type the full hostname you routed (for example <code>zorg.example.com</code>; a pasted <code>https://</code> address is fine) and press Apply. Zorg connects the tunnel and checks that the address answers; the tunnel's Overview then shows one healthy replica. If it says the address does not answer, the route is missing or still propagating: check it and press Apply again. Two-step verification is recommended (Security) but not required.</>,
    ] },
  { mode: 'ngrok', label: 'ngrok (free account, fixed address)', icon: NgrokIcon,
    hint: 'A free ngrok account includes one fixed address, like your-name.ngrok-free.dev, that does not change on restart. No domain of your own needed.', steps: [
      <>Create a free account at {link('https://dashboard.ngrok.com/signup', 'ngrok.com')}.</>,
      <>In the dashboard open {link('https://dashboard.ngrok.com/domains', 'Domains')}: ngrok assigns your account a fixed address such as <code>your-name.ngrok-free.dev</code>. That is the hostname to type below.</>,
      <>Open {link('https://dashboard.ngrok.com/get-started/your-authtoken', 'Your Authtoken')}, copy it and paste it below. It is stored privately and never shown again.</>,
      <>Press Apply. Free plan limits (from ngrok's pricing page): 1 GB of transfer and 20,000 requests a month. ngrok may also show visitors a short notice page before your app on the free plan.</>,
      <>Anyone on the internet can reach the sign-in page. Two-step verification is recommended (Security) but not required.</>,
    ] },
];

/** Instance owner only: where this server is reachable from. Keys and tokens are write-only. */
export function PublishingPage({ onSessionExpired }: { onSessionExpired: () => void }) {
  const [current, setCurrent] = useState<Publication | null>(null);
  const [mode, setMode] = useState<Mode>('off');
  const [hostname, setHostname] = useState('');
  const [secret, setSecret] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState('');
  const [loadError, setLoadError] = useState('');

  const adopt = (next: Publication) => { setCurrent(next); setMode(next.mode); setHostname(next.hostname ?? ''); };
  useEffect(() => {
    void request('/api/publication').then(async response => adopt(await response.json() as Publication)).catch(failure => {
      if (failure instanceof ApiError && failure.status === 401) onSessionExpired();
      else setLoadError(failureMessage(failure, failure instanceof ApiError && failure.detail ? failure.detail : 'Unable to load publishing settings.'));
    });
  }, [onSessionExpired]);

  async function save(event: FormEvent) {
    event.preventDefault();
    setPending(true);
    setError('');
    try {
      const named = mode === 'cloudflare' || mode === 'ngrok';
      const body = { mode, ...named && hostname.trim() ? { hostname: hostname.trim() } : {}, ...named && secret ? { secret } : {} };
      adopt(await (await request('/api/publication', body, undefined, 'PUT')).json() as Publication);
      setSecret('');
    } catch (failure) {
      if (failure instanceof ApiError && failure.status === 401) onSessionExpired();
      else setError(failure instanceof ApiError && failure.detail ? failure.detail : failureMessage(failure, 'Unable to publish. Try again.'));
      void request('/api/publication').then(async response => adopt(await response.json() as Publication)).catch(() => {});
    } finally { setPending(false); }
  }

  return <div className="catalog">
    <PageHeader title="Publishing" description="Choose where this server is reachable from. Only the server owner can change it." />
    {loadError && <Notice tone="error">{loadError}</Notice>}
    {!current ? !loadError && <p role="status" className="loading">Loading publishing settings…</p> : <>
      {current.status.state === 'running' && <Notice tone="success">Published at <a href={current.status.url!}>{current.status.url}</a></Notice>}
      {current.status.state === 'error' && <Notice tone="error">{current.status.error}</Notice>}
      {(mode !== 'off' || current.mode !== 'off') && current.mfa.missing > 0 && <Notice tone="warning">
        Warning: anyone on the internet will be able to reach the sign-in page. {current.mfa.missing === 1 ? '1 account does' : `${current.mfa.missing} accounts do`} not use two-step verification yet{current.mfa.you ? '' : ', including yours'}.
        It is recommended, not required: turn it on in <a href="#security">Security</a>.</Notice>}
      <form onSubmit={save} aria-busy={pending} className="publish-form">
        <fieldset disabled={pending}>
          <legend>Reachable through</legend>
          {choicesFor(current.origin).map(choice => <div key={choice.mode} className={`publish-option${mode === choice.mode ? ' is-selected' : ''}`}>
            <input type="radio" id={`publish-${choice.mode}`} name="publish-mode" checked={mode === choice.mode} onChange={() => setMode(choice.mode)} />
            <div>
              <label htmlFor={`publish-${choice.mode}`}>{choice.icon && <choice.icon size={16} />}{choice.label}</label>
              <p className="form-note">{choice.hint}</p>
              {choice.steps && <details className="publish-more"><summary><ChevronRight className="disclosure-chevron" size={14} aria-hidden="true" />More info</summary>
                <ol>{choice.steps.map((step, index) => <li key={index}>{step}</li>)}</ol></details>}
            </div>
          </div>)}
          {(mode === 'cloudflare' || mode === 'ngrok') && <>
            <label htmlFor="publish-hostname">{mode === 'ngrok' ? 'Your ngrok domain' : 'Hostname you routed to the tunnel'}</label>
            <input id="publish-hostname" autoComplete="off" required value={hostname} placeholder={mode === 'ngrok' ? 'your-name.ngrok-free.dev' : 'zorg.example.com'} onChange={event => setHostname(event.target.value)} />
            <label htmlFor="publish-secret">{mode === 'ngrok' ? 'ngrok authtoken' : 'Cloudflare tunnel token'}</label>
            <input id="publish-secret" type="password" autoComplete="off" required={!current.secrets[mode]} value={secret} onChange={event => setSecret(event.target.value)} />
            <p className="form-note">{current.secrets[mode] ? 'A token is already saved; leave blank to keep it.' : 'Stored privately on the server and never shown again.'}</p>
          </>}
          <button type="submit" className="primary">{pending ? 'Applying…' : 'Apply'}</button>
        </fieldset>
        {error && <p className="error" role="alert">{error}</p>}
      </form>
    </>}
  </div>;
}
