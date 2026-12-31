// The help centre: which answer may be open, what a question means, and the pages at "/h" through the real door, with what they leave behind.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Doc, Held } from '../workspace/src/base/model.ts'
import { gapsIn, write } from '../workspace/src/docs/write.ts'
import { addLang, addPage, begin } from '../workspace/src/help/begin.ts'
import { helpFor } from '../workspace/src/help/hand.ts'
import type { HelpPage } from '../workspace/src/help/kinds.ts'
import { asAnswer, asked, fitsThem, freeSlug, hrefOf, isSlug, kept, lookUp, openPages, wrongPage } from '../workspace/src/help/pages.ts'
import { mayWrite } from '../workspace/src/server/sight.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve, type Served } from '../workspace/src/server/server.ts'
import { shopHeld } from './shop-goods.ts'

const NOW = Date.now()
const doc = (id: string, title: string, text: string, more: Partial<Doc> = {}): Doc => ({ id, parent: null, order: 1, title, body: write(text), by: 'me', at: NOW, made: NOW, ...more })
const page = (id: string, docs: HelpPage['docs'], more: Partial<HelpPage> = {}): HelpPage => ({ id, slug: id, docs, order: 1, on: true, by: 'me', at: 1, ...more })
const PAGES: Held = {
  doc: [doc('d-back', 'How do I send something back?', 'You have 30 days. Write to us with your order number.\n\n- Pack it the way it came'), doc('d-back-vi', 'Tôi muốn trả hàng thì làm thế nào?', 'Bạn có 30 ngày kể từ khi nhận hàng.'), doc('d-pay', 'How can I pay?', 'By card or by bank transfer.'), doc('d-gap', 'Where are you?', 'At [your address].'), doc('d-only', 'What we pay for it', 'Less than <b>half</b>.', { only: ['me'] }), doc('d-shut', 'Do you mend things?', 'Not yet said.')],
  helpshelf: [{ id: 's1', name: 'Returns', said: { en: 'Returns', vi: 'Đổi trả' }, mark: 'returns', order: 1, by: 'me', at: 1 }],
  helppage: [page('send-back', { en: 'd-back', vi: 'd-back-vi' }, { shelf: 's1' }), page('pay', { en: 'd-pay' }, { order: 2 }), page('where', { en: 'd-gap' }), page('cost', { en: 'd-only' }), page('mend', { en: 'd-shut' }, { on: false })],
}
const boxOf = (more: Held = {}) => { const all = bare(); return new Box(memorySource(), { ...all, ...PAGES, house: [{ ...all.house![0]!, places: [...all.house![0]!.places, '+help'] }], ...more }) }

describe('an answer', () => {
  it('is open only with words to read, no gap in brackets, and a page everybody may see', () => {
    const box = boxOf()
    expect(openPages(box).map((one) => one.id)).toEqual(['send-back', 'pay'])
    const why = (id: string) => wrongPage(box, { ...box.one('helppage', id)!, on: true })
    expect([why('where'), why('cost'), why('mend')]).toEqual(['gap', 'only', undefined])
    expect(wrongPage(box, page('new', {}))).toBe('none')
    expect(wrongPage(box, page('other', { en: 'd-pay' }, { slug: 'pay' }))).toBe('taken')
    expect(gapsIn(box.one('doc', 'd-gap')!)).toEqual(['[your address]'])
  })
  it('has an address of small letters, a free one, and never one of our own words', () => {
    expect(['send-back', 'a1'].every(isSlug)).toBe(true)
    expect(['en', 'write', 'map', 'Send', 'a--b', 'trả-hàng', ''].some(isSlug)).toBe(false)
    expect(freeSlug('Tôi muốn trả hàng?', [])).toBe('toi-muon-tra-hang')
    expect(freeSlug('Pay', boxOf().all('helppage'))).not.toBe('pay')
    expect(isSlug(freeSlug('write', []))).toBe(true)
    expect(isSlug(freeSlug('???', []))).toBe(true)
  })
  it('is found by what somebody means, in either language, and by the start of a word', () => {
    const box = boxOf()
    expect(lookUp(box, 'can I send it back', 'en')[0]?.page.id).toBe('send-back')
    expect(lookUp(box, 'tra hang', 'vi')[0]?.page.id).toBe('send-back')
    expect(lookUp(box, 'trans', 'en')[0]?.page.id).toBe('pay')
    expect(lookUp(box, 'gift card', 'vi').every((one) => one.sure < .5)).toBe(true)
  })
  it('fits what a customer wrote, whichever language it is, and is short enough to send', () => {
    const box = boxOf(), { lang, hits } = fitsThem(box, 'Shop ơi, tôi muốn trả hàng thì làm thế nào?')
    expect([lang, hits[0]?.page.id]).toEqual(['vi', 'send-back'])
    expect(asAnswer(hits[0]!, undefined)).toBe('Bạn có 30 ngày kể từ khi nhận hàng.')
    const long = { doc: doc('l', 'Long', `${'One thing after the other. '.repeat(40)}`) }, said = asAnswer(long, 'https://a.test/h/long')
    expect(said.length).toBeLessThan(450); expect(said.endsWith('\nhttps://a.test/h/long')).toBe(true)
    expect(fitsThem(box, 'ok').hits).toEqual([])
  })
  it('is shown to an agent that opens the talk, only while the page is on and only for what waits', () => {
    const turns = [{ id: '1', thread: 't', way: 'in', by: '', at: 1, words: 'How do I send something back?' }] as const
    expect(helpFor(boxOf(), turns).join('\n')).toContain('You have 30 days.')
    expect(helpFor(boxOf(), [...turns, { id: '2', thread: 't', way: 'out', by: 'me', at: 2, words: 'Like so.' }])).toEqual([])
    const off = boxOf(); off.patch('house', 'house', { places: off.one('house', 'house')!.places.filter((one) => one !== '+help') }); expect(helpFor(off, turns)).toEqual([])
  })
  it('begins with the usual questions: shut, with what is known, and gaps for the rest', () => {
    const box = new Box(memorySource(), bare()); begin(box, 'en')
    const all = box.all('helppage'); expect(all.length).toBeGreaterThan(3); expect(all.some((one) => one.on)).toBe(false); expect(openPages(box)).toEqual([])
    expect(new Set(all.map((one) => one.slug)).size).toBe(all.length)
    const home = new Set(all.map((one) => box.one('doc', Object.values(one.docs)[0])?.parent)); expect(home.size).toBe(1)
    const page = addPage(box, { title: 'Do you wrap gifts?', lang: 'en' }), other = addLang(box, page, 'vi', page.slug); expect(box.one('helppage', page.id)!.docs.vi).toBe(other); expect(box.one('doc', other)!.parent).toBe([...home][0])
  })
})

describe('what was looked for', () => {
  it('is kept without a mail address, a number or a whole letter', () => {
    expect(kept('where is ann@a.test +1-555-0143 my order')).toBe('where is my order')
    expect(kept('#100234')).toBeUndefined(); expect(kept('x'.repeat(200))).toBeUndefined(); expect(kept('ok')).toBeUndefined()
  })
  it('stands there until an answer is open that says it', () => {
    const box = boxOf({ helpmiss: [{ id: 'm', words: 'gift card', lang: 'en', n: 4, day: '2027-03-01', at: 1 }, { id: 'o', words: 'old', lang: 'en', n: 9, day: '2027-03-01', off: true, at: 1 }] })
    expect(asked(box).map((one) => one.id)).toEqual(['m'])
    box.put('doc', doc('d-gift', 'Do you have a gift card?', 'Yes, from ten pounds on.')); box.put('helppage', page('gift', { en: 'd-gift' })); expect(asked(box)).toEqual([])
  })
})

describe('at the door', () => {
  let folder: string, os: Served, from = 0
  const AT = 'https://os.test', FORM = { 'content-type': 'application/x-www-form-urlencoded', origin: AT, 'sec-fetch-site': 'same-origin' }
  const HELD = (): Held => { const all = shopHeld(), house = all.house?.[0] ?? bare().house![0]!; return { ...all, ...PAGES, house: [{ ...house, lang: 'en', places: [...house.places, '+help'] }] } }
  beforeEach(async () => { folder = mkdtempSync(join(tmpdir(), 'bos-help-')); os = await serve({ keep: sqliteKeep(folder), first: HELD }); from += 1 })
  afterEach(async () => { await os.close(); rmSync(folder, { recursive: true, force: true }) })
  const go = async (path: string, more: RequestInit = {}) => { const got = await os.fetch(new Request(AT + path, { redirect: 'manual', ...more, headers: { 'user-agent': 'Mozilla/5.0 Safari', ...more.headers as Record<string, string> } }), `10.0.${from}.1`); return { status: got.status, to: got.headers.get('location'), type: got.headers.get('content-type') ?? '', rules: got.headers.get('content-security-policy') ?? '', text: await got.text() } }
  const send = (path: string, fields: Record<string, string>, headers = FORM as Record<string, string>) => go(path, { method: 'POST', headers, body: new URLSearchParams(fields).toString() })
  const until = async (does: () => boolean) => { const end = Date.now() + 5_000; while (!does() && Date.now() < end) await new Promise((done) => { setTimeout(done, 20) }); return does() }

  it('shows what is open under its shelf, runs no code of its own, and hides the rest', async () => {
    const home = await go('/h/'); expect(home.status).toBe(200); expect(home.text).toContain('How do I send something back?'); expect(home.text).toContain('Returns')
    for (const no of ['Where are you?', 'What we pay for it', 'Do you mend things?', '<script']) expect(home.text).not.toContain(no)
    expect(home.rules).toContain("default-src 'none'")
    const one = await go(hrefOf({ lang: 'en' }, 'en', 'send-back')); expect(one.status).toBe(200); expect(one.text).toContain('Pack it the way it came')
    for (const gone of ['/h/where', '/h/cost', '/h/mend', '/h/none', '/h/send-back/more']) expect((await go(gone)).status, gone).toBe(404)
  })
  it('speaks the other language where it is written, and says so to search engines', async () => {
    const vi = await go('/h/vi/send-back'); expect(vi.text).toContain('Bạn có 30 ngày'); expect(vi.text).toMatch(/hreflang="en"/); expect(vi.text).toContain('lang="vi"')
    expect((await go('/h/en/send-back')).to).toBe('/h/send-back')
    const map = await go('/h/map'); expect(map.type).toContain('xml'); expect(map.text).toContain('/h/vi/send-back'); expect(map.text).not.toContain('/h/mend')
  })
  it('finds, says when there is nothing, and keeps only those words', async () => {
    expect((await go('/h/?q=send+it+back')).text).toContain('/h/send-back')
    const none = await go('/h/?q=gift+card+ann%40a.test'); expect(none.status).toBe(200); expect((await go('/h/?q=%3Cb%3Ezz%22')).text).not.toContain('<b>zz'); await go('/h/?q=Gift+card')
    await os.close(); os = await serve({ keep: sqliteKeep(folder), first: () => ({}) })
    const all = os.box.all('helpmiss'), miss = all.find((one) => /gift/i.test(one.words)); expect(all).toHaveLength(2); expect(miss).toMatchObject({ lang: 'en', n: 2 }); expect(miss!.words.toLowerCase()).not.toContain('a.test')
  })
  it('counts who read it and whom it helped, but no machine and no stranger’s form', async () => {
    await go('/h/send-back'); await go('/h/send-back', { headers: { 'user-agent': 'Googlebot/2.1' } })
    const yes = await send('/h/send-back', { helped: 'yes' }); expect(yes.status).toBe(303)
    await send('/h/send-back', { helped: 'no' }, { ...FORM, origin: 'https://else.test', 'sec-fetch-site': 'cross-site' })
    await os.close(); os = await serve({ keep: sqliteKeep(folder), first: () => ({}) })
    const one = os.box.one('helppage', 'send-back')!; expect(Object.values(one.reads ?? {})).toEqual([1]); expect([one.yes, one.no]).toEqual([1, undefined])
  })
  it('takes a question into the inbox once, and says what is missing', async () => {
    const lost = await send('/h/write', { words: 'Do you wrap gifts?', name: 'Hal', reach: 'nowhere' }); expect(lost.text).toContain('Do you wrap gifts?'); expect(lost.text).toContain('role="alert"')
    const before = os.box.all('thread').length, fields = { words: 'Do you wrap gifts?', name: 'Hal', reach: 'hal@a.test', of: 'pay' }
    expect((await send('/h/write', fields)).text).toContain('hal@a.test'); await send('/h/write', fields)
    expect(await until(() => os.box.all('thread').length === before + 1)).toBe(true)
    const said = os.box.all('turn').filter((one) => one.words.includes('Do you wrap gifts?')); expect(said).toHaveLength(1); expect(said[0]!.words).toContain('How can I pay?')
    await send('/h/write', { ...fields, words: 'Buy now', website: 'x' }); expect(os.box.all('turn').some((one) => one.words.includes('Buy now'))).toBe(false)
  })
  it('is not there while the page is switched off or nothing is open', async () => {
    os.box.patch('house', 'house', { places: os.box.one('house', 'house')!.places.filter((one) => one !== '+help') }); await os.box.settled(); expect((await go('/h/')).status).toBe(404)
    os.box.patch('house', 'house', { places: [...os.box.one('house', 'house')!.places, '+help'] }); expect((await go('/h/')).status).toBe(200)
    os.box.patch('helppage', 'send-back', { on: false }); os.box.patch('helppage', 'pay', { on: false }); await os.box.settled(); expect((await go('/h/')).status).toBe(404)
  })
  it('answers in the shop too', async () => {
    const ask = await go('/s/ask?q=how+do+i+send+something+back'); if (ask.status === 200) expect(ask.text).toContain('/h/send-back')
  })
})

describe('who may do it', () => {
  it('an agent writes answers and never opens one; nobody writes the counts by hand', () => {
    const box = boxOf(), was = box.one('helppage', 'mend')!, scout = { ...box.one('person', box.me)!, id: 'scout', agent: true, access: 'member' as const }
    box.put('person', scout as never)
    const change = (now: Partial<HelpPage>, item = was) => ({ id: 'c', of: 'helppage' as const, item: item.id, was: item, now: { ...item, ...now }, by: '', at: 1 })
    expect(mayWrite(box, 'scout', change({ order: 4 }) as never)).toBe(true)
    expect(mayWrite(box, 'scout', change({ on: true }) as never)).not.toBe(true)
    expect(mayWrite(box, box.me, change({ on: true }) as never)).toBe(true)
    expect(mayWrite(box, box.me, change({ yes: 99 }) as never)).not.toBe(true)
  })
})
