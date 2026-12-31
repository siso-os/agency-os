// origin: siso build. The made-up company at work, for a look around without a server: people come and go, one writes in the page you
// opened, an agent goes down the table you look at. Nothing here runs in a real business.
import type { Box } from '../base/box.ts'
import { newId, type Air, type Card, type Doc, type Place, type Row, type Spot } from '../base/model.ts'
import { write, type Block } from '../docs/door.ts'
import { empty, rowsOf } from '../fields/values.ts'
import { pretendCalls } from '../voice/pretend.ts'
import { liveOf, thingAt } from './live.ts'
import { sampleFives } from './sample-fives.ts'
import { sampleTea } from './sample-tea.ts'

type Said = [who: string, en: string, vi: string]
const PAGES: Record<string, Said> = {
  plan: ['hana', 'One more thing from Monday: Leo has the van on Fridays, so the workshop loads on Thursday evening.', 'Thêm một việc từ thứ Hai: thứ Sáu Leo dùng xe, nên xưởng chất hàng từ tối thứ Năm.'],
  voice: ['quill', 'Write the way you would say it across a table, and leave out the word that is only there to sound important.', 'Viết như khi nói chuyện trực tiếp, và bỏ những từ chỉ để nghe cho sang.'],
  handbook: ['priya', 'New this week: the key to the side door hangs behind the desk, second hook.', 'Mới tuần này: chìa khoá cửa hông treo sau bàn, móc thứ hai.'],
}
const TALK: Record<string, Said[]> = {
  everyone: [['hana', 'The new pictures are in Files, have a look before lunch.', 'Ảnh mới đã ở mục Tệp, mọi người xem trước giờ trưa nhé.'], ['marcus', 'Seen them. The third one is the cover.', 'Xem rồi. Tấm thứ ba làm bìa nhé.']],
  work: [['marcus', 'The booking page is up on the test address. Try to break it.', 'Trang đặt lịch đã lên địa chỉ thử. Mọi người thử phá xem.'], ['priya', 'Broke it. Two people, same hour. Writing it down now.', 'Phá được rồi. Hai người, cùng một giờ. Đang ghi lại đây.']],
  care: [['scout', 'Two answers wait for a person: one asks for a discount, the other is about a lost parcel.', 'Có hai tin cần người trả lời: một xin giảm giá, một về bưu kiện thất lạc.']],
  lunch: [['leo', 'Soup or noodles? I am walking past both.', 'Súp hay bún? Tôi đang đi ngang cả hai.'], ['amara', 'Noodles. Always noodles.', 'Bún. Luôn luôn là bún.']],
  site: [['leo', 'Hooks are up on the second floor. Pictures tonight.', 'Móc treo ở tầng hai xong rồi. Tối nay gửi ảnh.']],
  'd-priya': [['priya', 'Do you have five minutes before the call?', 'Bạn có năm phút trước cuộc gọi không?']],
}
/** Where they are when nobody looks, and where an agent goes next when you go along with it. */
const WAYS = ['docs/plan', 'tables/projects', 'docs/voice', 'tables/tasks', 'talk/work', 'calendar', 'numbers', 'tables/companies', 'docs/handbook', 'money', 'files'], TOUR = ['tables/tasks', 'docs/plan', 'numbers', 'tables/companies', 'docs/voice', 'tables/projects']
/** The card an agent puts up while you look at a board of numbers, and before which one it goes. */
const PUTS: Record<string, [before: number, card: Pick<Card, 'ask' | 'as' | 'wide' | 'tall'>]> = {
  first: [4, { ask: { of: 'table', table: 'tasks', by: 'who' }, as: 'lying', wide: 4, tall: true }],
  money: [3, { ask: { of: 'table', table: 'companies', figure: 'worth', by: 'stage' }, as: 'ring', wide: 5, tall: true }],
  care: [2, { ask: { of: 'table', table: 'companies', figure: 'worth', by: 'who' }, as: 'lying', wide: 4, tall: true }],
}
const CAST = ['hana', 'priya', 'marcus', 'scout', 'quill', 'leo'], MOVES = [2, 5, 3, 7, 1, 6, 4]

export function pretend(box: Box): Air {
  const all = new Map<string, Spot>(), busy = new Set<string>(), done = new Set<string>(), here = CAST.filter((one) => one !== box.me && box.one('person', one))
  let run: (all: Spot[]) => void = () => {}, thing = '', mine: Place = { path: '' }, round = 0, told = false
  const say = (en: string, vi: string) => (box.one('house', 'house')?.lang === 'vi' ? vi : en)
  const tell = () => { if (!told) { told = true; queueMicrotask(() => { told = false; run([...all.values()]) }) } }
  const set = (who: string, path: string, on?: string, does?: 'writes') => { if (here.includes(who)) { all.set(who, { who, tab: who, path, ...calls.of(who), ...thingAt(box, path.split('/')), ...(on ? { on } : {}), ...(does ? { does } : {}), at: Date.now() }); tell() } }
  const calls = pretendCalls(box, here, (who) => { const { call: _, ...spot } = all.get(who) ?? { who, tab: who, path: '', at: Date.now() }; all.set(who, { ...spot, ...calls.of(who) }); tell() })
  const play = (scene: Generator<number>, on: () => boolean) => { const next = () => { if (!on()) return; const { done, value } = scene.next(); if (!done) setTimeout(next, value) }; next() }
  const along = () => { const who = liveOf(box).with; return who && here.includes(who) ? who : null }
  /** An agent you go with does not stay for ever. */
  const on = (who: string) => { if (along() !== who) return; const at = TOUR.findIndex((one) => mine.path.startsWith(one)); busy.delete(who); set(who, TOUR[(at + 1) % TOUR.length]!) }

  function* wanders(who: string, first: number): Generator<number> { yield first; for (let n = CAST.indexOf(who); ; n += 3) { if (!busy.has(who) && along() !== who) set(who, WAYS[n % WAYS.length]!); yield 8_000 + ((n * 2_777) % 7_000) } }

  function* table(id: string): Generator<number> {
    const table = box.one('table', id), helper = along() ?? 'scout', other = helper === 'priya' ? 'marcus' : 'priya', path = mine.path
    const view = table?.views.find((one) => one.id === path.split('/')[2]) ?? table?.views[0]
    if (!table || !view) return
    const order = table.fields.find((one) => one.id === view.group)?.options?.map((one) => one.id), place = (row: Row) => (order ? order.indexOf(String(row.values[view.group!] ?? '')) : 0)
    const rows = rowsOf(box, table, view, box.all('row')).map((one, n) => ({ one, n })).sort((a, z) => place(a.one) - place(z.one) || a.n - z.n).map(({ one }) => one.id), fields = table.fields.filter((one) => !view.hidden?.includes(one.id))
    if (!rows.length) return
    const hole = fields.find((one) => one.type === 'choice' && rows.filter((row) => empty(box.one('row', row)?.values[one.id])).length > 3)
    const stand = (who: string, row: number, field: number, does?: 'writes') => { busy.add(who); set(who, path, `${rows[Math.max(0, Math.min(rows.length - 1, row))]}/${fields[Math.max(0, Math.min(fields.length - 1, field))]!.id}`, does) }
    yield 900; stand(other, 2, 1)
    yield 900
    const col = hole ? fields.indexOf(hole) : 0
    for (let n = 0; n < Math.min(rows.length, 14); n++) {
      const row = box.one('row', rows[n]), fills = hole && row && empty(row.values[hole.id])
      stand(helper, n, col, fills ? 'writes' : undefined); yield fills ? 620 : 340
      if (fills) { box.hear([{ id: newId(), of: 'row', item: row.id, was: row, now: { ...row, values: { ...row.values, [hole.id]: hole.options![MOVES[n % 7]! % hole.options!.length]!.id }, by: helper, at: Date.now() }, by: helper, at: Date.now() }]); yield 420 }
      if (n % 3 === 1) stand(other, MOVES[n % 7]!, MOVES[(n + 2) % 7]! % 4, n % 6 === 4 ? 'writes' : undefined)
    }
    yield 1_400; on(helper)
    for (let n = 0; ; n++) { stand(other, MOVES[n % 7]!, MOVES[(n + 3) % 7]! % 4, n % 4 === 2 ? 'writes' : undefined); yield 2_600; if (!along()) stand(helper, MOVES[(n + 4) % 7]!, 0); yield 1_900 }
  }

  function* page(id: string): Generator<number> {
    const [whose, en, vi] = PAGES[id] ?? ['hana', '', ''], who = along() ?? whose, line = say(en, vi), path = mine.path
    const texts = () => ((box.one('doc', id)?.body ?? []) as Block[]).filter((one) => ['paragraph', 'heading', 'bulletListItem', 'numberedListItem', 'checkListItem'].includes(one.type) && Array.isArray(one.content) && one.content.length)
    const reads = (name: string, n: number) => { const some = texts(), one = some[n % Math.max(1, some.length)]; if (one) { busy.add(name); set(name, path, `${one.id}/${9 + ((n * 17) % 40)}`) } }
    yield 1_100; reads(who, 0); yield 700
    const other = who === 'marcus' ? 'priya' : 'marcus'
    reads(other, 2); yield 900
    if (line && !done.has(`doc/${id}`) && !mine.on) {
      done.add(`doc/${id}`)
      const fresh = (write('.') as Block[])[0]!, lay = (words: string) => {
        const doc = box.one('doc', id)
        if (!doc) return
        const body = doc.body as Block[], at = body.findIndex((one) => one.id === fresh.id), now = { ...fresh, content: [{ type: 'text', text: words, styles: {} }] } as Block, spot = Math.max(1, body.findIndex((one) => one.type === 'paragraph') + 1), next: Doc = { ...doc, body: at < 0 ? [...body.slice(0, spot), now, ...body.slice(spot)] : body.map((one) => (one.id === fresh.id ? now : one)), by: who, at: Date.now() }
        box.hear([{ id: newId(), of: 'doc', item: id, was: doc, now: next, by: who, at: Date.now() }]); set(who, path, `${fresh.id}/${words.length}`, 'writes')
      }
      for (let n = 3; n < line.length + 3; n += 3) { lay(line.slice(0, n)); yield n % 24 === 0 ? 260 : 105 }
      set(who, path, `${fresh.id}/${line.length}`)
    }
    yield 1_600; on(who)
    for (let n = 1; ; n++) { yield 2_400; reads(other, n * 2 + 1); yield 2_000; if (!along()) reads(who, n * 3) }
  }

  function* panel(id: string): Generator<number> {
    const who = along() ?? 'scout', other = who === 'priya' ? 'marcus' : 'priya', path = mine.path, cards = () => box.all('card').filter((one) => one.panel === id).sort((a, z) => a.order - z.order || a.id.localeCompare(z.id)).filter((_, n) => n < 8)
    const stand = (name: string, one: Card | undefined, does?: 'writes') => { if (one) { busy.add(name); set(name, path, `${one.id}/`, does) } }
    yield 1_000; stand(other, cards()[2]); yield 700; stand(who, cards()[0]); yield 1_300; stand(who, cards()[3]); yield 1_300
    const [before, card] = PUTS[id] ?? [0, null], next = cards()[before]
    if (card && next && !done.has(`panel/${id}`)) {
      done.add(`panel/${id}`)
      const now = Date.now(), one: Card = { id: newId(), panel: id, order: ((cards()[before - 1]?.order ?? next.order - 1) + next.order) / 2, ...card, by: who, at: now }
      box.hear([{ id: newId(), of: 'card', item: one.id, was: null, now: one, by: who, at: now }]); stand(who, one, 'writes'); yield 4_600
    }
    on(who)
    for (let n = 1; ; n++) { stand(other, cards()[MOVES[n % 7]!]); yield 2_600; if (!along()) stand(who, cards()[MOVES[(n + 3) % 7]!]); yield 2_400 }
  }

  function* room(id: string): Generator<number> {
    const path = mine.path
    for (const [who, en, vi] of (TALK[id] ?? []).filter(([who]) => who !== box.me)) {
      if (done.has(`room/${id}/${who}`)) continue
      yield 1_700; busy.add(who); set(who, path); yield 900; set(who, path, 'write', 'writes'); yield 3_000; done.add(`room/${id}/${who}`)
      const now = Date.now(), one = newId()
      box.hear([{ id: newId(), of: 'message', item: one, was: null, now: { id: one, room: id, by: who, at: now, words: say(en, vi), marks: {} }, by: who, at: now }]); set(who, path)
    }
    yield* passes()
  }
  /** Nothing to do here: whoever you go with goes on. */
  function* passes(): Generator<number> { for (;;) { yield 2_400; const who = along(); if (who) on(who) } }
  here.forEach((who, n) => { play(wanders(who, 500 + n * 420), () => true) })
  return sampleTea(box, sampleFives(box, {
    say(place) {
      const key = `${place.of}/${place.item}/${place.path.split('/').slice(0, 3).join('/')}`
      mine = place; calls.went(place.call)
      if (key === thing) return
      thing = key; busy.clear()
      const n = ++round, scene = { table, doc: page, room, panel }[place.of as string]
      play(scene && place.item ? scene(place.item) : passes(), () => round === n)
    },
    hear(hears) { run = hears; tell(); return () => { run = () => {} } },
    plays: calls.plays,
  }))
}
