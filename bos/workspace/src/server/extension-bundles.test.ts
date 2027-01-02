// @vitest-environment node
// origin: siso build. A business's own extensions, loaded as the server starts: a real bundle, and every way one may not fit.
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, expect, it } from 'vitest'
import { build } from 'rolldown'
import { createRegistry, type RouteContext } from '../../packages/sdk/index.ts'
import { loadBundles } from './extension-bundles.ts'

const made: string[] = [], folder = () => { const one = mkdtempSync(join(tmpdir(), 'bundles-')); made.push(one); return one }
afterEach(() => { for (const one of made.splice(0)) rmSync(one, { recursive: true, force: true }) })
const SDK = resolve(import.meta.dirname, '../../packages/sdk/index.ts')
const source = (id: string, more = '') => `export default { contract: 1, id: '${id}', version: '1.0.0', name: { en: '${id}' }${more} }\n`
function lay(at: string, id: string, text: string, more: Record<string, unknown> = {}) {
  mkdirSync(join(at, id), { recursive: true }); writeFileSync(join(at, id, 'extension.mjs'), text)
  writeFileSync(join(at, id, 'extension.json'), JSON.stringify({ contract: 1, id, version: '1.0.0', entry: 'extension.mjs', sha256: createHash('sha256').update(text).digest('hex'), ...more }))
}

it('loads one that was built apart against @agency-os/sdk, and it answers', async () => {
  const at = folder(), src = folder(); writeFileSync(join(src, 'index.ts'), `import { defineExtension } from '@agency-os/sdk'
import { createHash } from 'node:crypto'
export default defineExtension({ contract: 1, id: 'harbour', version: '1.0.0', name: { en: 'Harbour' }, routes: [{ method: 'GET', path: '/berths/:id', handle: (_request, { params }) => Response.json({ berth: params.id, seal: createHash('sha256').update(params.id!).digest('hex').slice(0, 4) }) }] })\n`)
  const { output } = await build({ input: join(src, 'index.ts'), platform: 'node', resolve: { alias: { '@agency-os/sdk': SDK } }, output: { format: 'esm' }, write: false })
  lay(at, 'harbour', output[0].code)
  const all = createRegistry(); expect(await loadBundles(at, all)).toEqual({ loaded: ['harbour'], refused: [] })
  const hit = all.route('harbour', 'GET', '/berths/7'); if (!hit || hit === 'method') throw new Error('no route')
  expect(await (await hit.spec.handle(new Request('http://x/berths/7'), { params: hit.params } as unknown as RouteContext)).json()).toEqual({ berth: '7', seal: '7902' })
})
it('needs no import at all when it asks to be handed the SDK', async () => {
  const at = folder(); lay(at, 'harbour', "export default (sdk) => sdk.defineExtension({ contract: sdk.contract, id: 'harbour', version: '1.0.0', name: { en: 'Harbour' } })\n")
  expect((await loadBundles(at, createRegistry())).loaded).toEqual(['harbour'])
})
it('leaves out what does not fit, says why, and loads the rest', async () => {
  const at = folder(), away = folder()
  lay(at, 'good', source('good')); lay(at, 'changed', source('changed'), { sha256: '0'.repeat(64) }); lay(at, 'older', source('older'), { contract: 0 }); lay(at, 'renamed', source('other')); lay(at, 'escapes', source('escapes'), { entry: '../good/extension.mjs' }); lay(at, 'talks', source('talks'), { note: 'hello' })
  lay(at, 'reaches', `import { serve } from '../../src/server/server.ts'\n${source('reaches')}`); lay(at, 'absolute', `import '/etc/hosts'\n${source('absolute')}`); lay(at, 'web', `const a = await import("https://example.test/a.js")\n${source('web')}`); lay(at, 'works-out', `const from = 'fs'; await import(from)\n${source('works-out')}`)
  lay(at, 'throws', "throw new Error('no wind')\n"); lay(at, 'strange', source('strange', ', hooks: []'))
  mkdirSync(join(at, 'empty')); mkdirSync(join(at, 'linked')); lay(away, 'linked', source('linked')); symlinkSync(join(away, 'linked/extension.json'), join(at, 'linked/extension.json')); symlinkSync(join(away, 'linked'), join(at, 'link'))
  const all = createRegistry(), { loaded, refused } = await loadBundles(at, all)
  expect(loaded).toEqual(['good']); expect(all.extensions().map((one) => one.id)).toEqual(['good'])
  expect(Object.fromEntries(refused.map(({ id, code }) => [id, code]))).toEqual({ absolute: 'IMPORT', changed: 'DIGEST', empty: 'MISSING', escapes: 'INVALID', link: 'INVALID', linked: 'INVALID', older: 'CONTRACT', reaches: 'IMPORT', renamed: 'INVALID', strange: 'INVALID', talks: 'INVALID', throws: 'FAILED', web: 'IMPORT', 'works-out': 'IMPORT' })
})
it('cannot take the place of one that is there', async () => {
  const at = folder(); lay(at, 'harbour', source('harbour'))
  const all = createRegistry().add({ contract: 1, id: 'harbour', version: '2.0.0', name: { en: 'Ours' } })
  expect((await loadBundles(at, all)).refused[0]!.code).toBe('DUPLICATE'); expect(all.get('harbour')!.version).toBe('2.0.0')
})
