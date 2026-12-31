// Three parts of the AI that were stand-ins and now run: credit and plans kept in the workspace's own SQLite, papers read by the programs of this machine,
// and a translator behind a door of this machine. Nothing here plays the server, the programs or the bench; only the model is made up.
import { execFile, execFileSync } from 'node:child_process'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { monthAt, purseOf, tellSpent } from '../workspace/src/agents/purse.ts'
import { EMPTY_BOOK, fundingOf, mayStart, meterBook, payBy, readBook, standOf, topUpBook, type BillingBook } from '../workspace/src/ai-billing/api.ts'
import { Box } from '../workspace/src/base/box.ts'
import type { House, Job } from '../workspace/src/base/model.ts'
import { serverSource } from '../workspace/src/base/server.ts'
import { readFile, readSeen } from '../workspace/src/buying-papers/invoice-read.ts'
import { LocalOcrError, localOcr, ocrStand, whatIs } from '../workspace/src/buying-papers/local-ocr.ts'
import { ocrHere, setOcr } from '../workspace/src/buying-papers/ocr.ts'
import { bringPaper, inOurs, stopsOf, sumsOf, writePaper } from '../workspace/src/buying-papers/papers.ts'
import type { Joined } from '../workspace/src/keys/services.ts'
import { aiMoney, dollarsIn, setPay, topUp } from '../workspace/src/settings/ai-money.ts'
import { hold } from '../workspace/src/translate/hold.ts'
import { addressOf, translator, translatorHere, type Asked, type Translator } from '../workspace/src/translate/index.ts'
import { AT, edit, folder, open, shutAll, stop, type Os } from './workspace-ways-kit.ts'

// The server needs Node's own SQLite, which a test inside a page does not have, so the one test of a page brings its window along. React looks for a window
// once, when it is loaded: it finds this one, which is then put aside until that test.
const w = await vi.hoisted(async () => {
  const { createRequire: from } = await import('node:module'), { JSDOM } = from(import.meta.url)('jsdom') as { JSDOM: new (html: string, options: object) => { window: typeof window } }
  const made = new JSDOM('<!doctype html><body></body>', { url: 'http://team.test' }).window; Object.assign(globalThis, { window: made, document: made.document }); await import('react-dom/client')
  Reflect.deleteProperty(globalThis, 'window'); Reflect.deleteProperty(globalThis, 'document'); return made
})
const real = globalThis.fetch, USD = 1_000_000n, KEY = [{ id: 'ai-openai', on: true, fields: [] }] as Joined[]
beforeAll(() => { setLocale('en') })
afterEach(async () => { vi.unstubAllGlobals(); setOcr(undefined); await shutAll() })

/** A server on this SQLite folder, and Ann's page on it: the same source, box and requests as in a browser. */
async function page(data?: string, who = 'ann') {
  const os = await open(data, { who: (request) => request.headers.get('user') })
  const as = async (path: string, init: RequestInit = {}) => os.fetch(new Request(AT + path, { ...init, headers: { ...Object.fromEntries(new Headers(init.headers)), user: who, origin: AT } }))
  vi.stubGlobal('fetch', (path: string | URL | Request, init?: RequestInit) => (String(path).startsWith('http://127.0.0.1:') ? real(path, init) : as(String(path), init)))
  const box = await Box.open(serverSource('/api', { who }), () => { throw new Error('the server has it') })
  return { os, box, as }
}
const JOB = (id: string, part: Partial<Job>): Job => ({ id, agent: 'scout', title: id, by: 'ann', at: Date.now(), state: 'done', steps: [], lines: [], cost: 0, ...part })
const billingOf = (os: Os) => os.box.one('house', 'house')!.ai!.billing!
const again = async (os: Os) => { await os.box.settled(); await stop(os); return page(os.data) }

describe('credit and plans, kept with the business', () => {
  it('prepaid: topped up once, used, and to the last microdollar the same after a restart', async () => {
    const one = await page()
    await one.os.write('ann', [edit('house', one.os.box.one('house', 'house')!, { ...one.os.box.one('house', 'house')!, currency: 'USD' })]).catch(() => null)
    one.os.box.patch('house', 'house', { currency: 'USD' }); one.os.box.put('job', JOB('before', { cost: 300 })); await one.os.box.settled(); await stop(one.os)
    const two = await page(one.os.data)
    expect(aiMoney(two.box, KEY, Date.now())).toMatchObject({ funding: { mode: 'byok', usedMicroUsd: 3n * USD } })
    expect(setPay(two.box, { mode: 'prepaid_wallet', at: 5n * USD, refill: 20n * USD }, Date.now())).toBe(true)
    // What it cost under its own key stays there: the wallet starts at nothing, and nothing is refused work.
    expect(aiMoney(two.box, KEY, Date.now())).toMatchObject({ funding: { mode: 'prepaid_wallet', httpStatus: 402, refusal: 'PAYMENT_REQUIRED_INSUFFICIENT_FUNDS', topUpMicroUsd: 20n * USD }, wallet: { left: 0n, owed: 0n } })
    const pay = { reference: 'FT-0001', micro: dollarsIn('10.07')! }
    expect([topUp(two.box, pay, Date.now()), topUp(two.box, pay, Date.now()), topUp(two.box, { ...pay, micro: 99n * USD }, Date.now())]).toEqual(['done', 'again', 'other'])
    await two.box.settled(); expect(two.box.saving).toEqual({ state: 'saved' })
    expect(aiMoney(two.box, KEY, Date.now())!.wallet!.left).toBe(10_070_000n)

    // An agent's job puts money aside when it starts (reserve) and gives back what it did not need (settle); the clock of the server writes the use down.
    const { os } = two; os.box.put('job', JOB('j1', { state: 'running', kept: 250 })); await os.box.settled()
    expect(aiMoney(os.box, KEY, Date.now())!.funding).toMatchObject({ httpStatus: 200, keptMicroUsd: 2_500_000n, remainingMicroUsd: 7_570_000n })
    os.box.put('job', JOB('j1', { cost: 201 })); tellSpent(os.box); tellSpent(os.box)
    const kept = structuredClone(billingOf(os)); expect(aiMoney(os.box, KEY, Date.now())!.wallet!.left).toBe(8_060_000n)

    const three = await again(os); expect(billingOf(three.os)).toEqual(kept)
    for (const box of [three.os.box, three.box]) expect(aiMoney(box, KEY, Date.now())).toMatchObject({ wallet: { left: 8_060_000n, owed: 0n }, funding: { mode: 'prepaid_wallet', httpStatus: 200, keptMicroUsd: 0n } })
    const { proof } = standOf(billingOf(three.os), new Date().toISOString().slice(0, 10))
    expect(proof).toMatchObject({ ok: true, sumTopUpsMicroUsd: 10_070_000n, sumSettledMicroUsd: 2_010_000n, recordedAvailableMicroUsd: 8_060_000n })
    expect(proof.expectedAvailableMicroUsd - proof.recordedAvailableMicroUsd).toBe(0n)

    // Used up, and past it: refused, no new work starts, and the next payment settles what is owed first.
    three.os.box.put('job', JOB('j2', { cost: 900 })); tellSpent(three.os.box); const four = await again(three.os)
    expect(aiMoney(four.box, KEY, Date.now())).toMatchObject({ funding: { httpStatus: 402, refusal: 'PAYMENT_REQUIRED_INSUFFICIENT_FUNDS', remainingMicroUsd: 0n }, wallet: { left: 0n, owed: 940_000n } })
    expect(purseOf(four.os.box, null, monthAt(four.os.box, Date.now()))!.left).toBe(0)
    expect(topUp(four.box, { reference: 'FT-0002', micro: 2n * USD }, Date.now())).toBe('done'); await four.box.settled()
    expect(aiMoney(four.box, KEY, Date.now())).toMatchObject({ funding: { httpStatus: 200 }, wallet: { left: 1_060_000n, owed: 0n } })
    // Away and back: the credit is still in it.
    setPay(four.box, { mode: 'byok' }, Date.now()); expect(aiMoney(four.box, KEY, Date.now())!.funding.mode).toBe('byok')
    setPay(four.box, { mode: 'prepaid_wallet', at: null, refill: null }, Date.now()); expect(aiMoney(four.box, KEY, Date.now())!.wallet!.left).toBe(1_060_000n)
  })
  it('a job that needs more than the credit asks instead of starting, on the server itself', async () => {
    const { os, box } = await page(); os.box.patch('house', 'house', { currency: 'USD' }); await os.box.settled()
    setPay(os.box, { mode: 'prepaid_wallet', at: null, refill: null }, Date.now()); topUp(os.box, { reference: 'A', micro: USD }, Date.now()); await os.box.settled()
    const start = async (id: string, most: number) => { const job = JOB(id, { state: 'waiting', most }); await os.write('ann', [edit('job', null, job)]); await os.write('scout', [edit('job', os.box.one('job', id)!, { ...os.box.one('job', id)!, state: 'running' })]); return os.box.one('job', id)! }
    expect(await start('small', 60)).toMatchObject({ state: 'running', kept: 60 })
    expect(await start('large', 60)).toMatchObject({ state: 'asks', ask: { money: { of: 'house', left: 40 } } }); void box
  })
  it('a monthly plan stops at its cap and at its day, and goes on after a restart', async () => {
    const { os } = await page(); os.box.patch('house', 'house', { currency: 'USD' })
    setPay(os.box, { mode: 'managed_cap', month: 10n * USD, day: null }, Date.now()); os.box.put('job', JOB('a', { cost: 999 })); tellSpent(os.box)
    expect(aiMoney(os.box, null, Date.now())!.funding).toMatchObject({ mode: 'managed_cap', httpStatus: 200, near: true, remainingMicroUsd: 10_000n })
    os.box.put('job', JOB('b', { cost: 1 })); tellSpent(os.box); const next = await again(os)
    expect(aiMoney(next.box, null, Date.now())!.funding).toMatchObject({ httpStatus: 402, refusal: 'PAYMENT_REQUIRED_MANAGED_CAP_EXCEEDED', usedBps: 10_000, remainingMicroUsd: 0n })
    setPay(next.box, { mode: 'managed_cap', month: 50n * USD, day: 10n * USD }, Date.now()); expect(aiMoney(next.box, null, Date.now())!.funding).toMatchObject({ httpStatus: 402, capMicroUsd: 10n * USD })
    setPay(next.box, { mode: 'managed_cap', month: 50n * USD, day: 12n * USD }, Date.now()); expect(aiMoney(next.box, null, Date.now())!.funding).toMatchObject({ httpStatus: 200, remainingMicroUsd: 2n * USD })
  })
  it('two owners top up at once: both count, and one payment written by both counts once', async () => {
    const { os, box, as } = await page(); os.box.patch('house', 'house', { currency: 'USD' }); setPay(os.box, { mode: 'prepaid_wallet', at: null, refill: null }, Date.now()); await os.box.settled(); void box
    const was = structuredClone(os.box.one('house', 'house')!), put = (id: string, by: string) => { const { book } = topUpBook(was.ai!.billing!, { id, micro: 5n * USD, at: 1, by }); return edit('house', was, { ...was, ai: { ...was.ai, billing: book } }) }
    for (const [who, id] of [['ann', 'ONE'], ['olga', 'TWO']] as const) await os.write(who, [put(id, who)])
    await expect(os.write('olga', [put('ONE', 'olga')])).rejects.toThrow('stays as it was made')
    expect(billingOf(os).topUps.map((one) => one.id).sort()).toEqual(['ONE', 'TWO']); expect(aiMoney(os.box, null, Date.now())!.wallet!.left).toBe(10n * USD)
    // A page that is behind writes the same reference with another amount: what is written down stays as it is.
    const wrong = put('ONE', 'olga'), line = (wrong.now as House).ai!.billing!.topUps.at(-1)!; Object.assign(line, { micro: '99000000' }); await expect(os.write('olga', [wrong])).rejects.toThrow(); expect(billingOf(os).topUps.find((one) => one.id === 'ONE')!.micro).toBe('5000000')
    // Nobody else reads it or writes it.
    const change = put('MINE', 'bob'); await expect(os.write('bob', [change])).rejects.toThrow(); expect(billingOf(os).topUps).toHaveLength(2)
    const boot = await (await os.fetch(new Request(`${AT}/api/boot`, { headers: { user: 'bob' } }))).text(); expect(boot).not.toContain('"billing"'); void as
  })
  it('a job that is thrown away is still paid for, and makes nothing after it free', async () => {
    const { os } = await page(); os.box.patch('house', 'house', { currency: 'USD' }); setPay(os.box, { mode: 'prepaid_wallet', at: null, refill: null }, Date.now()); topUp(os.box, { reference: 'A', micro: 20n * USD }, Date.now())
    os.box.put('job', JOB('a', { cost: 500 })); tellSpent(os.box); os.box.drop('job', 'a'); tellSpent(os.box); expect(aiMoney(os.box, null, Date.now())!.wallet!.left).toBe(15n * USD)
    os.box.put('job', JOB('b', { cost: 300 })); tellSpent(os.box); tellSpent(os.box); expect(aiMoney(os.box, null, Date.now())!.wallet!.left).toBe(12n * USD); expect(purseOf(os.box, null, monthAt(os.box, Date.now()))!.left).toBe(1200)
  })
  it('a book with a wrong line is no money', async () => {
    const good = topUpBook(payBy(EMPTY_BOOK, { mode: 'prepaid_wallet', at: null, refill: null }), { id: 'A', micro: USD, at: 1, by: 'ann' }).book, bad = (part: object) => ({ ...good, ...part }) as unknown as BillingBook
    expect(readBook(good).ok).toBe(true); expect(readBook(JSON.parse(JSON.stringify(good)))).toEqual({ ok: true, book: good })
    const faults = [bad({ v: 2 }), bad({ mode: 'free' }), bad({ topUps: [{ ...good.topUps[0], micro: '-5' }] }), bad({ topUps: [{ ...good.topUps[0], micro: 1e30 }] }), bad({ topUps: [good.topUps[0], good.topUps[0]] }), bad({ used: [{ id: 'x', micro: '1', minor: 1 }] }), bad({ mode: 'managed_cap' })]
    const { os } = await page(); os.box.patch('house', 'house', { currency: 'USD' })
    for (const billing of faults) {
      expect(readBook(billing).ok).toBe(false); os.box.patch('house', 'house', { ai: { billing } }); expect(aiMoney(os.box, KEY, Date.now())).toMatchObject({ book: null, funding: { httpStatus: 402, remainingMicroUsd: 0n } })
      expect(purseOf(os.box, null, monthAt(os.box, Date.now()))!.left).toBe(0); expect(topUp(os.box, { reference: 'B', micro: USD }, Date.now())).toBe('refused')
    }
  })
  it('many odd amounts over a year never drift, and the record stays small', () => {
    let book = topUpBook(payBy(EMPTY_BOOK, { mode: 'prepaid_wallet', at: null, refill: null }), { id: 'A', micro: 10_000n * USD, at: 1, by: 'ann' }).book, all = 0n
    const months: Record<string, number> = {}, micros = (minor: number) => BigInt(minor) * 38_461n / 1_000n
    for (let n = 0; n < 365; n++) { const day = new Date(Date.UTC(2027, 0, 1 + n)).toISOString().slice(0, 10), month = day.slice(0, 7), more = 1 + n * 7919 % 9973; months[month] = (months[month] ?? 0) + more; all += micros(more); book = meterBook(book, day, Object.entries(months).map(([one, minor]) => ({ month: one, minor })), micros); expect(meterBook(book, day, Object.entries(months).map(([one, minor]) => ({ month: one, minor })), micros)).toBe(book) }
    const { proof, availableMicroUsd } = standOf(book, '2027-12-31'); expect(proof.sumSettledMicroUsd).toBe(all); expect(availableMicroUsd).toBe(10_000n * USD - all); expect(book.used.length).toBeLessThanOrEqual(11 + 31)
    expect(mayStart(book, '2027-12-31', availableMicroUsd)).toMatchObject({ ok: true, availableMicroUsd: 0n }); expect(mayStart(book, '2027-12-31', availableMicroUsd + 1n)).toMatchObject({ ok: false, httpStatus: 402 }); expect(fundingOf(book, '2027-12-31').httpStatus).toBe(200)
  })
  it('the page itself: choose, save, add a payment, and the 402 is gone', async () => {
    for (const key of Object.getOwnPropertyNames(w)) if (!(key in globalThis)) vi.stubGlobal(key, Reflect.get(w, key))
    for (const key of ['Event', 'CustomEvent', 'navigator']) vi.stubGlobal(key, Reflect.get(w, key))
    vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true); vi.stubGlobal('requestAnimationFrame', (run: () => void) => setTimeout(run, 0)); vi.stubGlobal('cancelAnimationFrame', clearTimeout)
    const { act, createElement: h } = await import('react'), { createRoot } = await import('react-dom/client'), { BoxContext } = await import('../workspace/src/base/box.ts'), { default: AiMoney } = await import('../workspace/src/settings/ai-money.tsx'), { ToastProvider } = await import('@siso-blocks/ui')
    const { os } = await page(); os.box.patch('house', 'house', { currency: 'USD' }); const at = document.createElement('div'); document.body.append(at); const root = createRoot(at)
    const press = async (name: string) => { const one = [...at.querySelectorAll<HTMLElement>('button, [role="radio"], label')].find((each) => each.textContent?.trim() === name); if (!one) throw new Error(`no ${name} in ${at.textContent}`); await act(async () => { one.click() }) }
    const type = async (label: string, text: string) => { const id = [...at.querySelectorAll('label')].find((one) => one.textContent?.startsWith(label))!.htmlFor, field = document.getElementById(id) as HTMLInputElement; await act(async () => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(field, text); field.dispatchEvent(new Event('input', { bubbles: true })) }) }
    await act(async () => { root.render(h(BoxContext, { value: os.box }, h(ToastProvider, null, h(AiMoney)))) })
    await press('Prepaid credit'); expect(os.box.one('house', 'house')!.ai?.billing).toBeUndefined(); await press('Use this'); expect(billingOf(os).mode).toBe('prepaid_wallet'); expect(at.innerHTML).toContain('data-http="402"')
    await type('Amount paid', 'ten'); await type('Payment reference', 'FT-9'); await press('Add credit'); expect(billingOf(os).topUps).toHaveLength(0); expect(at.textContent).toContain('An amount in dollars')
    await type('Amount paid', '10,50'); await press('Add credit'); expect(billingOf(os).topUps).toMatchObject([{ id: 'FT-9', micro: '10500000', by: os.box.me }]); expect(at.innerHTML).not.toContain('data-http="402"'); expect(at.textContent).toContain('$10.50')
    await press('Monthly plan'); await type('Most in a month', '30'); await press('Use this'); expect(billingOf(os)).toMatchObject({ mode: 'managed_cap', cap: { month: '30000000', day: null }, topUps: [{ id: 'FT-9' }] })
    await act(async () => { root.unmount() }); at.remove(); await new Promise((done) => { setTimeout(done, 50) })
  })
  it('a house in another money goes by its own rate', async () => {
    const { os } = await page(); os.box.patch('house', 'house', { currency: 'VND', rates: [{ id: 'r', currency: 'USD', rate: '25000', per: 'theirs', from: '2020-01-01', by: 'ann', at: 1 }] } as unknown as Partial<House>)
    setPay(os.box, { mode: 'prepaid_wallet', at: null, refill: null }, Date.now()); topUp(os.box, { reference: 'A', micro: 10n * USD }, Date.now()); os.box.put('job', JOB('a', { cost: 100_001 })); tellSpent(os.box)
    expect(aiMoney(os.box, null, Date.now())!.wallet!.left).toBe(10n * USD - 4_000_040n); expect(purseOf(os.box, null, monthAt(os.box, Date.now()))!.left).toBe(149_999)
  })
})

// ---- papers

/** A page of a PDF, made here: `lines` in a fixed-width letter, or a JPEG of a page and no words at all. */
function pdf(lines: readonly string[], jpeg?: { bytes: Buffer; wide: number; high: number; colours: number }): Buffer {
  const draw = jpeg ? 'q 595 0 0 842 0 0 cm /I Do Q' : `BT /F 11 Tf 40 790 Td 20 TL ${lines.map((one) => `(${one.replace(/[\\()]/g, '\\$&')}) Tj T*`).join(' ')} ET`
  const parts: Buffer[] = [Buffer.from('%PDF-1.4\n')], starts: number[] = [], size = () => parts.reduce((n, one) => n + one.length, 0)
  const put = (body: string, stream?: Buffer) => { starts.push(size()); parts.push(Buffer.from(`${starts.length} 0 obj\n${body}\n`)); if (stream) parts.push(Buffer.from('stream\n'), stream, Buffer.from('\nendstream\n')); parts.push(Buffer.from('endobj\n')) }
  put('<</Type/Catalog/Pages 2 0 R>>'); put('<</Type/Pages/Kids[3 0 R]/Count 1>>'); put('<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F 5 0 R>>/XObject<</I 6 0 R>>>>>>')
  put(`<</Length ${draw.length}>>`, Buffer.from(draw)); put('<</Type/Font/Subtype/Type1/BaseFont/Courier>>'); put(jpeg ? `<</Type/XObject/Subtype/Image/Width ${jpeg.wide}/Height ${jpeg.high}/ColorSpace/${jpeg.colours === 3 ? 'DeviceRGB' : 'DeviceGray'}/BitsPerComponent 8/Filter/DCTDecode/Length ${jpeg.bytes.length}>>` : '<</Length 0>>', jpeg?.bytes ?? Buffer.alloc(0))
  const from = size(); parts.push(Buffer.from(`xref\n0 ${starts.length + 1}\n0000000000 65535 f \n${starts.map((one) => `${String(one).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size ${starts.length + 1}/Root 1 0 R>>\nstartxref\n${from}\n%%EOF`)); return Buffer.concat(parts)
}
const PAPER = (total: string) => ['Sample Ceramics Ltd', 'Tax Invoice', 'Invoice No: QC-2041', 'Invoice Date: 28/02/2027', 'Bill to: The Sample Shop', '', 'Code     Description      Qty   Unit Price   Amount', 'BW-01    Blue bowl          5        2.10    10.50', 'PL-07    Dinner plate      12        4.25    51.00', '', 'Subtotal                               61.50', `Total                                 $${total}`]
const has = existsSync('/usr/bin/tesseract') && existsSync('/usr/bin/pdftotext') && existsSync('/usr/bin/pdftoppm')
/** A build that says it has the programs must not pass by leaving these out. */
if (process.env.OCR_REQUIRED && !has) throw new Error('OCR_REQUIRED is set, but tesseract, pdftotext or pdftoppm is not in /usr/bin.')

describe.skipIf(!has)('papers, read by the programs of this machine', () => {
  let dir = ''; beforeAll(() => { dir = mkdtempSync(join(tmpdir(), 'papers-')) }); afterAll(() => { rmSync(dir, { recursive: true, force: true }) })
  const photo = (lines: readonly string[], as: 'png' | 'jpeg') => { const from = join(dir, 'from.pdf'), to = join(dir, `photo-${as}`); writeFileSync(from, pdf(lines)); execFileSync('/usr/bin/pdftoppm', [`-${as}`, '-gray', '-r', '200', '-singlefile', from, to]); return readFileSync(`${to}.${as === 'png' ? 'png' : 'jpg'}`) }
  const blob = (bytes: Buffer, type: string) => new File([new Uint8Array(bytes)], 'paper', { type })
  const GOOD = { kind: 'bill', number: 'QC-2041', day: '2027-02-28', currency: 'USD', all: 6150, lines: [{ code: 'BW-01', count: 5, sum: 1050 }, { code: 'PL-07', count: 12, sum: 5100 }] }

  it('a PDF with words, a photo, and a scan without words all come out the same', async () => {
    const jpeg = photo(PAPER('61.50'), 'jpeg'), view = new DataView(new Uint8Array(jpeg).buffer), papers: [string, Buffer, string][] = [['pdftotext', pdf(PAPER('61.50')), 'application/pdf'], ['tesseract png', photo(PAPER('61.50'), 'png'), 'image/png'], ['tesseract jpeg', jpeg, 'image/jpeg']]
    let at = 2; while (view.getUint8(at + 1) !== 0xc0) at += 2 + view.getUint16(at + 2)
    papers.push(['pdftoppm + tesseract', pdf([], { bytes: jpeg, high: view.getUint16(at + 5), wide: view.getUint16(at + 7), colours: view.getUint8(at + 9) }), 'application/pdf'])
    for (const [name, bytes, type] of papers) {
      const words = await localOcr({ room: dir }).extract(bytes, type), read = readSeen(words, 'USD'); if (process.env.SHOW) console.log(`--- ${name}\n${words}`)
      expect(read, `${name}\n${words}`).toMatchObject(GOOD); expect(sumsOf(read as never).apart, name).toBe(0)
    }
    expect(readdirSync(dir).filter((one) => one.startsWith('paper-'))).toEqual([])
  }, 60_000)
  it('a total that is not the sum of the lines is never a purchase, in a photo or a PDF', async () => {
    for (const [bytes, type] of [[photo(PAPER('71.50'), 'png'), 'image/png'], [pdf(PAPER('71.50')), 'application/pdf']] as const) {
      const words = await localOcr().extract(bytes, type); expect(words).toContain('71.50'); expect(words).toContain('51.00')
      const { box, os } = await page(); os.box.patch('house', 'house', { currency: 'USD' }); await os.box.settled(); await shutAll()
      const next = await page(os.data), { paper } = await bringPaper(next.box, blob(bytes, type), 'bill'); void box
      const why = stopsOf(next.box, paper).map((one) => one.why); if (process.env.SHOW) console.log('mismatch', type, why, paper.wrong, paper.read && sumsOf(paper.read))
      expect(why).toContain('sums'); expect(writePaper(next.box, paper.id)).toBeUndefined(); expect(next.box.all('buy')).toEqual([])
    }
  }, 60_000)
  it('put in on a page, it is read by the server of that page, with nothing set up', async () => {
    const { os } = await page(); os.box.patch('house', 'house', { currency: 'USD' }); await os.box.settled(); await shutAll(); const { box, as } = await page(os.data)
    expect(ocrHere()).toBeUndefined(); const { paper } = await bringPaper(box, blob(photo(PAPER('61.50'), 'png'), 'image/png'), 'photo.png')
    expect(paper.wrong).toBeUndefined(); expect(paper.read).toMatchObject(GOOD); expect(stopsOf(box, paper).map((one) => one.why)).not.toContain('sums')
    // Whoever puts a reader of their own in place goes first.
    setOcr({ execution: 'on-box', extract: () => 'nothing to see' }); expect((await bringPaper(box, blob(photo(PAPER('61.50'), 'jpeg'), 'image/jpeg'), 'photo.jpg')).paper.wrong).toBe('layout')
    const ask = async (who: string, body: string | Uint8Array<ArrayBuffer>) => (await as('/api/modules/files/words', { method: 'POST', body, headers: { user: who } })).status
    expect(await ask('ann', '/etc/passwd\nhttps://api.example.com/x.png')).toBe(415)
    for (const who of ['gus', 'scout']) expect((await os.fetch(new Request(`${AT}/api/modules/files/words`, { method: 'POST', body: 'x', headers: { user: who, origin: AT } })).catch(() => ({ status: 0 }))).status).not.toBe(200)
  }, 60_000)
  it('others go on saving while a paper is read', async () => {
    const { os, box, as } = await page(), said = await as('/api/modules/files/words', { method: 'POST', body: new Uint8Array(photo(PAPER('61.50'), 'png')) }); let over = false
    const words = said.json().then((one) => { over = true; return one as { words: string } }); await os.write('ann', [edit('job', null, JOB('meanwhile', {}))]); expect(over).toBe(false); expect(os.box.one('job', 'meanwhile')).toBeDefined()
    expect((await words).words).toContain('QC-2041'); void box
  }, 60_000)
  it('closed where it should be: no program, no time, no picture, too many dots', async () => {
    const png = photo(PAPER('61.50'), 'png'), why = async (bytes: Uint8Array, options = {}) => { try { await localOcr(options).extract(bytes, ''); return 'read' } catch (error) { return (error as LocalOcrError).why } }
    expect(await why(png, { folders: [dir] })).toBe('unavailable'); expect(await why(pdf(PAPER('1')), { folders: [dir] })).toBe('unavailable'); expect(await ocrStand({ folders: [dir] })).toEqual({ words: false, pictures: false, missing: ['pdftotext', 'pdftoppm', 'tesseract'] })
    expect(await readFile(blob(png, 'image/png'), 'USD', localOcr({ folders: [dir] }))).toBe('unread')
    expect(await why(png, { longest: 5 })).toBe('late'); expect(await why(Buffer.from('/etc/passwd'))).toBe('type'); expect(whatIs(Buffer.from('https://api.example.com'))).toBeUndefined()
    const bomb = Buffer.from(png); bomb.writeUInt32BE(60_000, 16); bomb.writeUInt32BE(60_000, 20); expect(await why(bomb)).toBe('size'); expect(await why(png.subarray(0, 400))).toBe('failed')
  }, 60_000)
})

// ---- words

/** A model as those servers offer it: it gets the masked sentence and says what a person made of it, or what `spoil` turns that into. */
const BENCH = join(import.meta.dirname, '../bin/bench-translator.mjs')
const CORPUS = JSON.parse(execFileSync(process.execPath, ['--input-type=module', '-e', `import { CORPUS } from ${JSON.stringify(BENCH)}; console.log(JSON.stringify(CORPUS))`], { encoding: 'utf8' })) as { id: string; text: string; reference: string }[]
const plain = (text: string) => text.replace(/美元|人民币|元|CNY|USD|¥|\$/g, '').replace(/[^A-Za-z\d]/g, '')
function answerTo(masked: string): string {
  for (const item of CORPUS) {
    const from = hold(item.text); if (from.text !== masked) continue
    const to = hold(item.reference), taken = new Set<string>(), names = new Map(to.marks.map((one) => { const same = from.marks.find((each) => !taken.has(each.mark) && plain(each.is) === plain(one.is)); if (same) taken.add(same.mark); return [one.mark, same?.mark ?? ''] }))
    const said = to.text.replace(/⟦[A-Z]+⟧/g, (mark) => names.get(mark)!).replace(/美元|人民币|CNY|USD/g, ''); return said + from.marks.filter((one) => !taken.has(one.mark)).map((one) => ` ${one.mark}`).join('')
  }
  return masked
}
describe('a translator on this machine', () => {
  let server: Server, at = '', spoil = (said: string) => said, model = 'qwen3:4b', wait = 0; const heard: { url: string; body: { model: string; messages: { role: string; content: string }[] } }[] = []
  beforeAll(async () => {
    server = createServer((request, answer) => { let body = ''; request.on('data', (part) => { body += part }); request.on('end', () => {
      if (request.url === '/away/chat/completions') { answer.writeHead(302, { location: 'https://api.example.com/v1/chat/completions' }); answer.end(); return }
      answer.setHeader('content-type', 'application/json'); if (request.url === '/v1/models') { answer.end(JSON.stringify({ object: 'list', data: [{ id: model, object: 'model' }] })); return }
      if (request.url !== '/v1/chat/completions') { answer.writeHead(404); answer.end('{}'); return }
      const said = JSON.parse(body); heard.push({ url: request.url, body: said }); setTimeout(() => answer.end(JSON.stringify({ id: 'x', object: 'chat.completion', model, choices: [{ index: 0, finish_reason: 'stop', message: { role: 'assistant', content: spoil(answerTo(said.messages.at(-1).content)) } }] })), wait)
    }) }); await new Promise<void>((up) => { server.listen(0, '127.0.0.1', up) }); at = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })
  afterAll(() => { server.close() }); beforeEach(() => { spoil = (said) => said; model = 'qwen3:4b'; wait = 0; heard.length = 0 })
  const make = (part = {}): Translator => translator({ endpoint: at, model: 'qwen3:4b', licence: 'apache-2.0', ...part }), BILL: Asked = { text: CORPUS[0]!.text, from: 'vi', to: 'en' }
  const why = async (work: () => Promise<unknown> | unknown) => { try { await work(); return 'said' } catch (error) { return (error as { why?: string }).why } }
  const command = (...args: string[]) => new Promise<{ code: number; out: string; err: string }>((done) => { execFile(process.execPath, [BENCH, ...args], { encoding: 'utf8' }, (error, out, err) => { done({ code: error ? Number(error.code) : 0, out, err }) }) })

  it('codes, amounts and names come through to the letter, and the model never sees them', async () => {
    const said = await make().translate(BILL); expect(said).toBe('Invoice 1C27TAA-00000017: 24 ceramic bowls GM-CH-024, amount 4.440.000 ₫.')
    expect(heard[0]).toMatchObject({ url: '/v1/chat/completions', body: { model: 'qwen3:4b', temperature: 0, stream: false } }); expect(heard[0]!.body.messages.at(-1)!.content).toBe('Hoá đơn ⟦A⟧: ⟦B⟧ chén gốm ⟦C⟧, thành tiền ⟦D⟧.')
    spoil = () => 'Please thank ⟦A⟧ of ⟦B⟧.'; expect(await make({ names: ['Xưởng Gốm Mẫu'] }).translate({ text: 'Nhờ cảm ơn chị Lan Mẫu của Xưởng Gốm Mẫu.', names: ['Lan Mẫu'], from: 'vi', to: 'en' })).toBe('Please thank Lan Mẫu of Xưởng Gốm Mẫu.')
    heard.length = 0; expect(await make().translate({ text: 'PL-07: 4.250.000 ₫', from: 'vi', to: 'zh' })).toBe('PL-07: 4.250.000 ₫'); expect(heard).toEqual([])
  })
  it('an answer with another figure, one too many, one too few or in the wrong language is refused', async () => {
    const faults: [string, (said: string) => string][] = [['made-up', (said) => said.replace('⟦D⟧', '4.440.008 ₫')], ['made-up', (said) => `${said} Total 99`], ['made-up', (said) => said.replace('⟦D⟧', '⟦D⟧ USD')], ['lost', (said) => said.replace('⟦C⟧', '')], ['twice', (said) => `${said} ⟦D⟧`], ['made-up', (said) => `${said} ⟦Z⟧`], ['language', () => 'Hoá đơn ⟦A⟧: ⟦B⟧ chén ⟦C⟧, ⟦D⟧.'], ['empty', () => ' '], ['long', (said) => said + ' and so on'.repeat(200)]]
    for (const [is, how] of faults) { spoil = how; expect(await why(() => make().translate(BILL)), how.toString()).toBe(is) }
  })
  it('only this machine: every other address is refused before anything is sent, and so is a redirect', async () => {
    const asked = vi.fn(); for (const endpoint of ['https://api.example.com', 'http://api.example.com:8080', 'http://127.0.0.1.example.com:80', 'http://localhost.example.com:80', 'http://10.0.0.5:8080', 'http://169.254.169.254:80', 'http://0.0.0.0:80', 'http://127.0.0.1@api.example.com:80', 'http://2130706433:80', 'http://[::ffff:10.0.0.5]:80', 'file:///etc/passwd', '']) expect(await why(() => translator({ endpoint, model: 'qwen3:4b', licence: 'apache-2.0', fetch: asked })), endpoint).toBe('address')
    expect(asked).not.toHaveBeenCalled(); expect(addressOf('http://localhost:11434').url).toBe('http://127.0.0.1:11434/v1'); expect(addressOf('http://[::1]:8000/v1/').url).toBe('http://[::1]:8000/v1')
    expect(await why(() => make({ endpoint: `${at}/away` }).translate(BILL))).toBe('answer'); wait = 400; expect(await why(() => make({ longest: 50 }).translate(BILL))).toBe('late')
  })
  it('a model that answers here and runs elsewhere is never asked', async () => {
    const asked = vi.fn(); for (const name of ['gpt-oss:120b-cloud', 'qwen3:cloud', 'GLM-4.6:Cloud ']) expect(await why(() => make({ model: name, fetch: asked })), name).toBe('address')
    const set: Record<string, string> = { LOCAL_ONLY: '1', LOCAL_MODEL_URL: `${at}/v1`, LOCAL_MODEL_NAME: 'gpt-oss:120b-cloud', LOCAL_MODEL_LICENCE: 'apache-2.0' }; expect(translatorHere((name) => set[name])).toBeNull()
    set.LOCAL_MODEL_NAME = 'cloudy-7b'; expect(translatorHere((name) => set[name])?.model).toBe('cloudy-7b'); expect(asked).not.toHaveBeenCalled(); expect(heard).toEqual([])
  })
  it('the names on a supplier’s paper, asked from a page: right ones shown, a wrong one left as it was, nothing without a model', async () => {
    const { box, os } = await page(), names = ['青花瓷碗 BW-01', '餐盘 PL-07']; expect(await inOurs(box, names)).toBeUndefined()
    const set = { LOCAL_ONLY: '1', LOCAL_MODEL_URL: `${at}/v1`, LOCAL_MODEL_NAME: 'qwen3:4b', LOCAL_MODEL_LICENCE: 'apache-2.0' }; for (const [name, is] of Object.entries(set)) vi.stubEnv(name, is)
    try {
      spoil = (said) => (said.includes('青花') ? 'Blue and white bowl ⟦A⟧' : 'Dinner plate ⟦A⟧ 12'); expect(await inOurs(box, names)).toEqual(new Map([[names[0], 'Blue and white bowl BW-01']]))
      expect((await os.fetch(new Request(`${AT}/api/modules/files/translate`, { method: 'POST', body: JSON.stringify({ names }), headers: { user: 'gus', origin: AT, 'content-type': 'application/json' } }))).status).toBe(404)
      vi.stubEnv('LOCAL_MODEL_URL', 'http://api.example.com:80/v1'); expect(translatorHere((name) => process.env[name])).toBeNull(); expect(await inOurs(box, names)).toBeUndefined()
    } finally { vi.unstubAllEnvs() }
  })
  it('weights a business may not use are never asked', async () => {
    for (const [name, licence] of [['translategemma:4b', 'apache-2.0'], ['qwen3:4b', 'cc-by-nc-4.0'], ['nllb-200', 'mit'], ['Qwen2.5-3B-Instruct', 'apache-2.0'], ['ours', '']]) expect(await why(() => make({ model: name, licence })), name).toBe('licence')
    expect(heard).toEqual([])
  })
  it('the bench over the same door: all thirty pass, a changed amount or another address does not', async () => {
    const good = await command('--endpoint', at, '--json'); expect(good.err).toBe(''); expect(good.code).toBe(0); expect(JSON.parse(good.out)).toMatchObject({ ok: true, model: 'qwen3:4b', licence: { ok: true, licence: 'apache-2.0' }, egress: { ok: true, tried: [], loopback: true }, scores: { codes: 1, figures: 1, money: 1, script: 1 } }); expect(heard).toHaveLength(30)
    spoil = (said) => said.replace('⟦D⟧', '4,440,008 ₫'); const bad = await command('--endpoint', at, '--json'), got = JSON.parse(bad.out); expect(bad.code).toBe(1); expect(got.rows.find((row: { id: string }) => row.id === 'vi-en-01')).toMatchObject({ ok: false, wrong: ['empty'] })
    const away = await command('--endpoint', 'https://api.example.com'); expect(away.code).toBe(1); expect(away.err).toContain('Refused: Only a model on this machine'); model = 'translategemma:4b'; const terms = await command('--endpoint', at); expect(terms.code).toBe(1); expect(terms.err).toContain('gemma')
    expect((await command('--endpoint', at, '--engine', 'x.mjs')).code).toBe(2)
  }, 60_000)
})
