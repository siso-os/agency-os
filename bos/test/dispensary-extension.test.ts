// @vitest-environment node
// The dispensary pack against `@agency-os/sdk`: built, loaded and asked as a server does it, and every way it has to say no.
import { appendFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createRegistry, SDK, type Caller, type ExtensionDefinition, type PageContext, type RouteContext } from '../workspace/packages/sdk/index.ts'
import { loadBundles } from '../workspace/src/server/extension-bundles.ts'
import { bare } from '../workspace/src/bare.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import { buildExtension } from '../../packs/build.mjs'
import dispensary, { checkLot, rolesFor } from '../../packs/dispensary/extension.ts'
import pack from '../../packs/dispensary/pack.json' with { type: 'json' }

const ENTRY = fileURLToPath(new URL('../../packs/dispensary/extension.ts', import.meta.url))
const PAPERS = { coaPassed: true, gacpOnFile: true, expiresOn: '2027-06-30', today: '2027-01-02' }
const nok: Caller = { id: 'nok', name: 'Nok', access: 'member', roles: [] }
const context = (caller: Caller | undefined, params: Record<string, string> = {}) => ({ extension: 'dispensary', caller, params, house: { name: 'Demo <Buds>', currency: 'THB', lang: 'en' } }) as unknown as RouteContext
let folder = ''
beforeEach(() => { folder = mkdtempSync(join(tmpdir(), 'dispensary-')) })
afterEach(() => rmSync(folder, { recursive: true, force: true }))
const ask = async (method: string, path: string, caller: Caller | undefined, body?: unknown) => {
  const hit = createRegistry().add(dispensary(SDK)).route('dispensary', method, path); if (!hit || hit === 'method') return hit ?? 404
  const said = await hit.spec.handle(new Request('https://os.test/', { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) }), context(caller, hit.params)); return [said.status, await said.json()] as const
}

describe('the dispensary on the SDK', () => {
  it('says what pack.json says, and is there only where its money is', () => {
    const one = dispensary(SDK); expect([one.id, one.version, one.name.en, one.when]).toEqual([pack.id, pack.version, pack.name, { currency: pack.currency }]); expect(one.services).toBeUndefined(); expect(one.env).toBeUndefined()
  })
  it('sells only what has every paper, is in date and was not recalled', () => {
    expect(checkLot(PAPERS)).toEqual({ stage: 'on-sale', name: 'On sale', missing: [] })
    expect(checkLot({ ...PAPERS, today: '2027-06-30' }).stage).toBe('on-sale'); expect(checkLot({ ...PAPERS, today: '2027-07-01' }).stage).toBe('expired')
    expect(checkLot({ ...PAPERS, coaPassed: false, gacpOnFile: false })).toMatchObject({ stage: 'on-hold', missing: ['COA', 'GACP certificate'] }); expect(checkLot({ ...PAPERS, recalled: true }).stage).toBe('recalled')
  })
  it('knows who may do what from the roles of the pack', async () => {
    expect(rolesFor('dispensary.set-pin').map((one) => one.id)).toEqual(['DISPENSARY_OWNER']); expect(rolesFor('dispensary.void').map((one) => one.id)).toEqual(['DISPENSARY_OWNER', 'DISPENSARY_MANAGER'])
    expect(await ask('GET', '/may/sell', nok)).toMatchObject([200, { action: 'dispensary.sell' }]); expect(await ask('GET', '/may/fly', nok)).toMatchObject([404, {}])
  })
  it('lets in nobody who is not signed in, and no guest', async () => {
    for (const [path, method] of [['/may/sell', 'GET'], ['/lots/check', 'POST']] as const) { const body = method === 'POST' ? PAPERS : undefined; expect((await ask(method, path, undefined, body) as readonly unknown[])[0]).toBe(401); expect((await ask(method, path, { ...nok, access: 'guest' }, body) as readonly unknown[])[0]).toBe(403) }
  })
  it('takes no paper for granted: what is missing, of another kind, unknown or no day is refused', async () => {
    const { gacpOnFile: _gone, ...less } = PAPERS
    for (const wrong of [less, { ...PAPERS, coaPassed: 'yes' }, { ...PAPERS, price: 1 }, { ...PAPERS, expiresOn: '2027-02-31' }, { ...PAPERS, today: 'soon' }, [], null, 'lot']) expect((await ask('POST', '/lots/check', nok, wrong) as readonly unknown[])[0], JSON.stringify(wrong)).toBe(400)
    expect(await ask('POST', '/lots/check', nok, PAPERS)).toMatchObject([200, { stage: 'on-sale' }]); expect(await ask('GET', '/lots/check', nok)).toBe('method')
  })
  it('draws the team, and no name becomes markup', async () => { const html = await dispensary(SDK).pages![0]!.render(context(nok) as unknown as PageContext); expect(html).toContain('Budtender'); expect(html).not.toContain('<Buds>') })
  it('is refused whole when a part of it is not typed as the SDK has it', () => {
    const one = dispensary(SDK), refused = (more: object) => { try { createRegistry().add({ ...one, ...more } as ExtensionDefinition) } catch (error) { return (error as { code: string }).code } return 'let in' }
    expect(refused({ contract: 2 })).toBe('CONTRACT'); expect(refused({ sudo: true })).toBe('INVALID'); expect(refused({ routes: [{ method: 'GET', path: '/x' }] })).toBe('INVALID'); expect(refused({ tools: [{ ...one.tools![0], input: { properties: { coaPassed: { type: 'any' } } } }] })).toBe('INVALID'); expect(refused({})).toBe('let in')
  })
})
describe('built into a bundle', () => {
  it('comes out the same twice, and a server loads it and answers', async () => {
    const first = await buildExtension(ENTRY, folder) as { sha256: string }, second = await buildExtension(ENTRY, folder) as { sha256: string }; expect(second.sha256).toBe(first.sha256)
    const extensions = createRegistry(); expect(await loadBundles(folder, extensions)).toEqual({ loaded: ['dispensary'], refused: [] })
    const data = mkdtempSync(join(tmpdir(), 'dispensary-os-')), held = bare(), os = await serve({ keep: sqliteKeep(data), first: () => ({ ...held, house: [{ ...held.house![0]!, currency: 'THB' }] }), extensions })
    try { expect((await os.fetch(new Request('https://os.test/api/ext/dispensary/may/sell'), '10.1.1.1')).status).toBeGreaterThanOrEqual(401) } finally { await os.close(); rmSync(data, { recursive: true, force: true }) }
  })
  it('is left out when a byte of it changed', async () => {
    await buildExtension(ENTRY, folder); appendFileSync(join(folder, 'dispensary/extension.mjs'), '\n//\n')
    expect((await loadBundles(folder, createRegistry())).refused).toMatchObject([{ id: 'dispensary', code: 'DIGEST' }])
  })
  it('does not build what the registry would refuse, or what brings in more than itself', async () => {
    const file = join(folder, 'own.ts'); writeFileSync(file, "import { defineExtension } from '@agency-os/sdk'\nexport default defineExtension({ contract: 1, id: 'BAD', version: '1.0.0', name: { en: 'Bad' } })\n"); await expect(buildExtension(file, folder)).rejects.toThrow(/its id/)
    writeFileSync(file, "import left from 'left-pad'\nexport default left\n"); await expect(buildExtension(file, folder)).rejects.toThrow(/left-pad/)
  })
  it('imports nothing of the core', () => expect([...readFileSync(ENTRY, 'utf8').matchAll(/^import (type )?.*from '([^']+)'/gm)].filter((one) => !one[1]).map((one) => one[2])).toEqual(['./pack.json']))
})
