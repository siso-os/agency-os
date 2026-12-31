import { afterAll, beforeAll, expect, it } from 'vitest';
import { person, rig, type Rig } from './harness.ts';
let r: Rig;
beforeAll(async () => { r = await rig(); });
afterAll(async () => { await r?.close(); });
it('starts OIDC on the Docs origin into the real workspace with nonce-bound CSP and no upstream login race', async () => {
  const user = await person(r.db.pool, 'staff-entry', 'SALES');
  const status = await (await r.req('/api/b/docs/status', { as: user })).json() as { openUrl: string; workspace: { id: string } };
  const start = new URL(status.openUrl);
  expect(start.origin + start.pathname).toBe('http://docs.test/oidc/docs/start');
  expect(start.searchParams.get('path')).toBe(`/workspace/${status.workspace.id}/all`);
  const response = await r.req(start.href);
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('no-store');
  const html = await response.text();
  const nonce = /<script nonce="([^"]+)"/.exec(html)![1];
  expect(response.headers.get('content-security-policy')).toContain(`script-src 'nonce-${nonce}'`);
  expect(response.headers.get('content-security-policy')).toContain('frame-ancestors http://host.test');
  expect(html).toContain('/api/oauth/preflight');
  expect(html).toContain('global-state:auth-client-nonce');
  // no "Open in app" card over the editor, and a choice the person already made is left alone
  expect(html).toContain("if (localStorage.getItem('global-state:open-link-mode') === null) localStorage.setItem('global-state:open-link-mode', JSON.stringify('open-in-web'))");
  // AFFiNE's own sidebar (with its "Download App" button) starts folded inside the host; a stored choice is kept
  expect(html).toContain("if (localStorage.getItem('global-state:app-sidebar-state:open') === null) localStorage.setItem('global-state:app-sidebar-state:open', JSON.stringify(false))");
  expect(html).toContain("flow: 'redirect'");
  expect(html).not.toContain('/oauth/login');
});
it('the bridge trusts only the configured OS origin, never request or proxy origins', async () => {
  const response = await r.req('http://docs.test/oidc/docs/start', { headers: {
    origin: 'https://evil.test', 'x-forwarded-host': 'evil.test', 'x-forwarded-proto': 'https',
  } });
  const policy = response.headers.get('content-security-policy')!;
  expect(policy).toContain('frame-ancestors http://host.test');
  expect(policy).not.toContain('evil.test');
  expect(response.headers.get('x-frame-options')).toBeNull();
});
it('refuses foreign workspaces and hostile paths; an OS-origin bookmark redirects to Docs before preflight', async () => {
  const response = await r.req('http://host.test/oidc/docs/start?path=https://evil.test');
  expect(response.status).toBe(302);
  const location = new URL(response.headers.get('location')!);
  expect(location.origin).toBe('http://docs.test');
  const root = location.searchParams.get('path')!;
  expect(root).toMatch(/^\/workspace\//);
  for (const path of ['//evil.test', '/workspace/foreign/page', root+'/../elsewhere', root+'/<script>']) {
    const html = await (await r.req(`http://docs.test/oidc/docs/start?path=${encodeURIComponent(path)}`)).text();
    expect(html).toContain(`redirect_uri: ${JSON.stringify(root)}`);
    expect(html).not.toContain('evil.test');
  }
});
