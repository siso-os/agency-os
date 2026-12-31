// Adapted from SISO Ecosystem v3.42.1 packages/ui-verify/route-contracts.ts (MIT, see ./README.md).
// Accept the declared routes in memory and check the body on the same response.
// Read-only HTTP contracts for a loopback test server. Never follow a redirect or print response values.
import { isRecord } from '../verify/contract/contract.api.ts';
import { assertLoopbackOrigin } from '../verify/ui-verify/dev-fuzz-guard.ts';

function parseRoute(row: unknown) {
  if (!isRecord(row)) throw new Error('expected a route object');
  if (Object.keys(row).some(k => !['path', 'status', 'headers'].includes(k))) throw new Error('unknown route field');
  const { path, status, headers = {} } = row;
  if (typeof path !== 'string' || !/^\/(?!\/)/.test(path) || /[\\#\s]/.test(path)) throw new Error('expected a local route path');
  if (typeof status !== 'number' || !Number.isInteger(status) || status < 200 || status > 599) throw new Error('expected an HTTP status');
  if (!isRecord(headers)) throw new Error('expected response headers');
  const expected = Object.entries(headers).map(([key, value]) => {
    if (!/^[a-z0-9-]+$/i.test(key) || typeof value !== 'string') throw new Error('invalid response header expectation');
    return { key, value };
  });
  return { path, status, expected };
}

async function checkRoute(origin: string, { path, status, expected }: ReturnType<typeof parseRoute>) {
  const failures: string[] = [];
  try {
    const response = await fetch(origin + path, { redirect: 'manual', signal: AbortSignal.timeout(5000) });
    const text = await response.text();
    if (hasStackTrace(text)) failures.push(`GET ${path}: error trace in response`);
    if (response.status !== status) failures.push(`GET ${path}: expected ${status}, received ${response.status}`);
    for (const { key, value } of expected) {
      if (response.headers.get(key) !== value) failures.push(`GET ${path}: missing or incorrect ${key}`);
    }
  } catch {
    failures.push(`GET ${path}: request failed`);
  }
  return failures;
}

export function hasStackTrace(text: string) {
  return /(?:^|\n|\\n)\s*at [^\n]*:\d+:\d+|Traceback \(most recent call last\)|"stack"\s*:/i.test(text);
}

export async function verifyRoutes(origin: string, routes: readonly unknown[]) {
  const url = new URL(origin);
  assertLoopbackOrigin(url.origin);
  if (url.origin !== origin || !/^(?:localhost|127\.[0-9.]+|\[::1\])$/.test(url.hostname)) throw new Error('expected a loopback origin');
  if (!routes.length) throw new Error('expected a nonempty routes array');
  const failures: string[] = [];
  for (const route of routes.map(parseRoute)) failures.push(...await checkRoute(origin, route));
  return { verdict: failures.length ? 'refused' : 'pass', checked: routes.length, failures };
}
