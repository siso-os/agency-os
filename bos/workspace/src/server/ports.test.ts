// @vitest-environment node
// origin: siso build. Modules that declare themselves fill the ports of the core; what does not fit is refused before the server begins, and a server without them runs on.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { bare } from '../bare.ts'
import { createRegistry, ExtensionRefused, type ExtensionDefinition } from '../../packages/sdk/index.ts'
import { handsByPage, pageHand } from '../hands/page-hands.ts'
import { extensionsHere } from './extensions-found.ts'
import { fitsPorts, isAt, portOf } from './ports.ts'
import { serve, type Served } from './server.ts'
import { sqliteKeep } from './keep.ts'

const made = (services: Record<string, unknown>): ExtensionDefinition => ({ contract: 1, id: 'stranger', version: '1.0.0', name: { en: 'Stranger' }, services })
const refusal = (run: () => unknown) => { try { run() } catch (error) { return error instanceof ExtensionRefused ? `${error.code} ${error.message}` : `other: ${String(error)}` } return 'let in' }
const hiring = { path: '/jobs', door: () => null, lettersOut: () => 0, outOfTime: () => [] }

describe('the ports', () => {
  it('are filled by the modules that declare themselves, and not by the core', () => {
    const here = extensionsHere()
    expect(portOf(here, 'hiring')?.path).toBe('/jobs'); expect(portOf(here, 'news')?.path).toBe('/n'); expect(portOf(here, 'outside-news')?.open).toBeTypeOf('function')
    expect(portOf(undefined, 'hiring')).toBeUndefined(); expect(portOf(createRegistry(), 'news')).toBeUndefined()
  })
  it('refuse what the core could not call', () => {
    expect(fitsPorts(made({ hiring }))).toBeTruthy(); expect(fitsPorts(made({ 'country-pack': {} }))).toBeTruthy()
    expect(refusal(() => extensionsHere([made({ hiring: 'yes' })]))).toMatch(/^INVALID .*filled with an object/)
    expect(refusal(() => fitsPorts(made({ hiring: { ...hiring, lettersOut: 3 } })))).toMatch(/^INVALID .*needs lettersOut/)
    expect(refusal(() => fitsPorts(made({ hiring: { ...hiring, path: '/' } })))).toMatch(/^INVALID .*needs path/)
    expect(refusal(() => fitsPorts(made({ hiring: { ...hiring, path: '/api/../x' } })))).toMatch(/^INVALID .*needs path/)
    expect(refusal(() => fitsPorts(made({ hiring: { ...hiring, sudo: () => 1 } })))).toMatch(/^INVALID .*does not know sudo/)
  })
  it('belong to one: a stranger cannot take a port over', () => expect(refusal(() => extensionsHere([made({ hiring })]))).toMatch(/^CONFLICT .*filled by hiring/))
  it('match their own address and what is below it, and nothing that only begins like it', () => {
    expect(isAt({ path: '/n' }, '/n')).toBe(true); expect(isAt({ path: '/n' }, '/n/vi/hello')).toBe(true); expect(isAt({ path: '/n' }, '/news')).toBe(false); expect(isAt(undefined, '/n')).toBe(false)
  })
})
describe('the pages agents write', () => {
  it('are found with their module', () => { expect(pageHand('jobs')).toBe(pageHand('tuyen dung')); expect(pageHand('newsletter')).toBeTruthy(); expect(pageHand('vault')).toBeUndefined() })
  it('refuse one that does nothing, and two that answer to one word', () => {
    const one = { pages: ['jobs'], write: () => '' }
    expect(() => handsByPage({ a: {} })).toThrow(/declares no page hand/); expect(() => handsByPage({ a: { default: { pages: [], write: () => '' } } })).toThrow(/declares no page hand/)
    expect(() => handsByPage({ a: { default: one }, b: { default: one } })).toThrow(/b: another module answers to jobs/)
  })
})
describe('a server', () => {
  let folder = '', os: Served | undefined
  afterEach(async () => { await os?.close(); os = undefined; rmSync(folder, { recursive: true, force: true }) })
  const open = async (extensions?: ReturnType<typeof extensionsHere>) => { folder = mkdtempSync(join(tmpdir(), 'bos-ports-')); os = await serve({ keep: sqliteKeep(folder), first: () => { const held = bare(), house = held.house![0]!; return { ...held, house: [{ ...house, places: [...house.places, '+hiring'] }] } }, ...(extensions ? { extensions } : {}) }); return async (path: string) => (await os!.fetch(new Request(`https://os.test${path}`, { redirect: 'manual' }), '10.1.9.1')).status }
  it('opens without the modules, and their addresses lead nowhere', async () => { const at = await open(); expect(await at('/jobs')).toBe(404); expect(await at('/n/')).toBe(404) })
  it('keeps their addresses when they are there', async () => { const at = await open(extensionsHere()); expect(await at('/jobs')).toBe(200) })
})
