// What a Vietnamese business has besides (packages/pack-vn-sea): its file there, and where it stands in a kit that was given out and in an app.
// The pack's own server, its chat intake and its migrations stay home: they need a Postgres, and the workspace has none.
const PACK = ['country-pack', 'vietqr-confirm', 'vn-banks', 'vietqr', 'statement-vn', 'vat-vn', 'payroll-vn', 'admin-vn', 'lookup-vn', 'einvoice-queue', 'cod-carriers', 'carriers/vtp', 'carriers/ghtk', 'carriers/shared']
/** `src/` of the pack to `packages/` of the workspace. */
export const VIETNAM_FILES = { 'vn-keys.ts': 'vn-keys.ts', ...Object.fromEntries(PACK.map((name) => [`${name}.ts`, `vietnam/${name}.ts`])) }
