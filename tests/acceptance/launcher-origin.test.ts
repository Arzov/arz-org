import { expect, it } from 'vitest';
import { localConnectionOrigin } from '../../apps/api/src/launcher.ts';

it('uses the live Publishing URL before the configured domain', () => {
  expect(localConnectionOrigin('http://localhost:3000', { mode: 'ngrok', hostname: null }, 'https://example.ngrok.app')).toBe('https://example.ngrok.app');
  expect(localConnectionOrigin('http://localhost:3000', { mode: 'cloudflare', hostname: 'org.example.com' })).toBe('https://org.example.com');
});

it('uses the service localhost when publishing is off or has no public address', () => {
  expect(localConnectionOrigin('http://localhost:3001', { mode: 'off', hostname: 'old.example.com' }, 'https://stale.example.com')).toBe('http://localhost:3001');
  expect(localConnectionOrigin('http://localhost:3000', { mode: 'ngrok', hostname: null })).toBe('http://localhost:3000');
});

it('never embeds credentials or shell metacharacters in launcher origins', () => {
  expect(localConnectionOrigin('http://localhost:3000', { mode: 'ngrok', hostname: null }, 'https://user:secret@example.com')).toBe('http://localhost:3000');
  expect(localConnectionOrigin('http://localhost:3000', { mode: 'cloudflare', hostname: 'bad"$(whoami)' })).toBe('http://localhost:3000');
});
