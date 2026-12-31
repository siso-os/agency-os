import { expect, it } from 'vitest';
import { configFromEnv } from '../src/server.ts';
import { hostFrameAncestor, safeWorkspacePath } from '../src/workspace-path.ts';

it('accepts only the server workspace path grammar, scoped to the known workspace', () => {
  expect(safeWorkspacePath('/workspace/ws-one/doc_2', 'ws-one')).toBe('/workspace/ws-one/doc_2');
  for (const value of [null, '', '//evil.test', 'https://evil.test', 'javascript:alert(1)', '/workspace/foreign/page', '/workspace/ws-one/../admin', '/workspace/ws-one/a%2fb', '/workspace/ws-one/a?url=https://evil.test', '/workspace/ws-one/a#x', '/workspace/ws-one/a\\b']) {
    expect(safeWorkspacePath(value, 'ws-one'), String(value)).toBeNull();
  }
});

it('framing fails closed without an HTTP(S) configured host, and uses only its origin', () => {
  expect(hostFrameAncestor('https://os.test/a?x=1')).toBe('https://os.test');
  for (const host of ['', 'garbage', 'javascript:alert(1)', 'https://user@evil.test']) expect(hostFrameAncestor(host)).toBe("'none'");
  const cfg = configFromEnv({ DOCS_OIDC_CLIENT_SECRET: 'synthetic-config-secret', DOCS_AFFINE_ADMIN_PASSWORD: 'synthetic-password' });
  expect(cfg).not.toBeNull();
  expect(hostFrameAncestor(cfg!.hostUrl)).toBe("'none'");
});
