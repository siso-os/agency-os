// The bench of translators on your own machine: what it lets through, what it catches, and that it starts however it is called.
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { bench, CORPUS, countedIn, judge, licenceOf, plainFigure, selfTest } from '../bin/bench-translator.mjs'

const BIN = fileURLToPath(new URL('../bin/bench-translator.mjs', import.meta.url)); let dir = ''
beforeAll(() => { dir = mkdtempSync(join(tmpdir(), 'translator-')) }); afterAll(() => { rmSync(dir, { recursive: true, force: true }) })
const run = (args: string[], file = BIN) => spawnSync(process.execPath, [file, ...args], { encoding: 'utf8' }), engine = (name: string, body: string) => { const file = join(dir, `${name}.mjs`); writeFileSync(file, body); return file }
const ANSWERS = `import { CORPUS } from ${JSON.stringify(new URL('../bin/bench-translator.mjs', import.meta.url).href)}\nconst said = ({ text }) => CORPUS.find((one) => one.text === text).reference\n`

describe('what it measures', () => {
  it('thirty made-up cases, five each way between three languages', () => {
    expect(CORPUS).toHaveLength(30); const pairs = new Map<string, number>(); for (const { from, to } of CORPUS as { from: string; to: string }[]) pairs.set(`${from}-${to}`, (pairs.get(`${from}-${to}`) ?? 0) + 1)
    expect([...pairs.values()]).toEqual([5, 5, 5, 5, 5, 5]); expect(new Set((CORPUS as { id: string }[]).map((one) => one.id)).size).toBe(30)
  })
  it('a figure is the same however a language writes it, and money by any of its names', () => {
    expect(['4.440.000', '4,440,000', '2,75', '51.00', '1.000', '0.125'].map((one) => plainFigure(one))).toEqual(['4440000', '4440000', '2.75', '51', '1000', '0.125'])
    expect(countedIn('运费420美元')).toEqual({ figures: ['420'], money: ['USD'] }); expect(countedIn('150元')).toEqual({ figures: ['150'], money: ['CNY'] })
  })
  it('every figure and code of the corpus, changed one at a time, is caught', () => {
    for (const item of CORPUS as { id: string; reference: string }[]) for (const { index: at } of item.reference.matchAll(/\d/g)) {
      const digit = Number(item.reference[at]), spoilt = `${item.reference.slice(0, at)}${(digit + 1) % 10}${item.reference.slice(at + 1)}`; expect(judge(item, spoilt), `${item.id}: ${spoilt}`).not.toEqual([])
    }
  })
})
describe('what a business may use', () => {
  it('free weights by name, and nobody by their own word where the page of the weights says otherwise', () => {
    for (const model of ['MADLAD-400-3B-MT', 'google/madlad400-3b-mt', 'Helsinki-NLP/opus-mt-vi-en']) expect(licenceOf(model), model).toMatchObject({ ok: true, licence: 'apache-2.0' })
    expect(licenceOf('OPUS-MT', 'Apache-2.0').ok).toBe(true); expect(licenceOf('ours', 'MIT').ok).toBe(true); expect(licenceOf('ours', 'BSD-3-Clause').ok).toBe(true)
    for (const [model, said] of [['NLLB-200', 'apache-2.0'], ['TranslateGemma', 'apache-2.0'], ['opus-mt-zh-en', 'apache-2.0'], ['OPUS-MT', ''], ['ours', 'CC-BY-NC-4.0'], ['ours', 'CC-BY-NC-SA-4.0'], ['ours', 'research-only'], ['ours', ''], ['ours', 'gpl-3.0'], ['', 'mit']]) expect(licenceOf(model, said).ok, `${model} ${said}`).toBe(false)
  })
})
describe('nothing leaves the machine', () => {
  let server: Server, port = 0; beforeAll(async () => { server = createServer((_, answer) => { answer.end('ok') }); await new Promise<void>((up) => { server.listen(0, '127.0.0.1', up) }); port = (server.address() as AddressInfo).port }); afterAll(() => { server.close() })
  const model = (translate: () => unknown) => ({ model: 'ours', licence: 'mit', translate }), few = CORPUS.slice(0, 1)
  it('a call, a socket, a name, a datagram or another program is refused and told, swallowed or not', async () => {
    const http = await import('node:http'), net = await import('node:net'), dns = await import('node:dns'), child = await import('node:child_process'), dgram = await import('node:dgram')
    const ways: Record<string, () => unknown> = { fetch: () => fetch('https://cloud.example/'), http: () => http.get('http://192.0.2.1/'), net: () => net.connect(443, '192.0.2.1'), dns: () => dns.promises.lookup('cloud.example'), program: () => child.default.execFileSync('true'), datagram: () => { const one = dgram.createSocket('udp4'); try { one.send('x', 53, '192.0.2.1') } finally { one.close() } } }
    for (const [name, way] of Object.entries(ways)) { const got = await bench(model(async () => { try { await way() } catch { /* swallowed */ } return few[0].reference }), { corpus: few }); expect(got.egress.ok, name).toBe(false); expect(got.ok, name).toBe(false) }
    expect(await fetch(`http://127.0.0.1:${port}/`).then((one) => one.text())).toBe('ok')
  })
  it('a model behind a door of this machine only when that is said', async () => {
    const near = model(async () => { await fetch(`http://127.0.0.1:${port}/`); return few[0].reference }); expect((await bench(near, { corpus: few })).ok).toBe(false); expect(await bench(near, { corpus: few, loopback: true })).toMatchObject({ ok: true, egress: { ok: true, tried: [] } })
  })
})
describe('the command', () => {
  it('catches every fault it plants itself', async () => { const got = await selfTest(); expect(got.checks.filter((one: { caught: boolean }) => !one.caught)).toEqual([]); expect(got.checks.length).toBeGreaterThan(10) })
  it('starts through a link as it does by itself', () => { const link = join(dir, 'bench'); symlinkSync(BIN, link); for (const file of [BIN, link]) { const got = run(['--self-test'], file); expect(got.status, got.stderr).toBe(0); expect(got.stdout).toContain('PASS every planted fault was caught') } })
  it('gives the same receipt for the same answers, and says that the reference is no model', () => { const [a, z] = [run(['--json']), run(['--json'])]; expect(a.stdout).toBe(z.stdout); expect(JSON.parse(a.stdout)).toMatchObject({ schema: 'bos.translator-bench/1', ok: true, note: expect.stringContaining('No model was measured'), corpus: { cases: 30 } }) })
  it('ends red for wrong figures, weights not for a business, a file that is none, and a word it does not know', () => {
    expect(run(['--engine', engine('good', `${ANSWERS}export default { model: 'ours', licence: 'mit', translate: said }`)]).status).toBe(0)
    const wrong = run(['--engine', engine('wrong', `${ANSWERS}export default { model: 'ours', licence: 'mit', translate: (one) => said(one).replace('8', '3') }`)]); expect(wrong.status).toBe(1); expect(wrong.stdout).toContain('FAIL')
    expect(run(['--engine', engine('closed', `${ANSWERS}export default { model: 'nllb-200', licence: 'mit', translate: said }`)]).status).toBe(1); expect(run(['--engine', join(dir, 'none.mjs')]).status).toBe(2); expect(run(['--fast']).status).toBe(2); expect(run(['--licence', 'NLLB-200']).status).toBe(1)
    expect(execFileSync(process.execPath, [BIN, '--licence', 'MADLAD-400-3B-MT'], { encoding: 'utf8' })).toContain('apache-2.0')
  })
})
