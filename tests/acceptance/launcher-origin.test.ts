import { expect, it } from 'vitest';
import { localConnectionOrigin, publishedOrigin } from '../../apps/api/src/launcher.ts';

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

it('reports no published origin when publishing is off or its address is unsafe', () => {
  expect(publishedOrigin({ mode: 'cloudflare', hostname: 'org.example.com' }, 'https://org.example.com/path')).toBe('https://org.example.com');
  expect(publishedOrigin({ mode: 'off', hostname: 'old.example.com' }, 'https://stale.example.com')).toBeNull();
  expect(publishedOrigin({ mode: 'ngrok', hostname: null })).toBeNull();
  expect(publishedOrigin({ mode: 'ngrok', hostname: null }, 'javascript:alert(1)')).toBeNull();
});
