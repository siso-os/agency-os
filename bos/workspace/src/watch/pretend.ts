// origin: siso build. How the server of a made-up business stands, for looking around where there is none: nearly all is well, one thing is late,
// the newest copy is half as large as it should be, customers met a page that breaks, and every button does what it would do. Fetched when it is asked for, never with the first page.
import type { Box } from '../base/box.ts'
import { newId, type Source } from '../base/model.ts'
import type { Line, Run } from '../runs/names.ts'
import { againAt, DAY, HOUR, lateFrom, MINUTE } from './late.ts'
import { clock } from '../base/words.ts'
import { causes, isStopping, saysCause } from '../snags/cause.ts'
import { isOpen } from '../snags/snags.ts'
import { ALARMS, levelOf } from './level.ts'
import type { Tried } from './ladder.ts'
import type { Seen, Watching, Wrong } from './names.ts'
import { COPY_SAYS, type CopyWrong } from './copies.ts'

/** `bad`: a business with no good backup, to see what its owner sees. `fails`: the server cannot make one, and says why; with `make` left out it has no way to. */
export function pretendWatch(box: Box, bad?: { wrong: CopyWrong; make?: boolean; fails?: string }): Required<Pick<Source, 'runs' | 'watch'>> {
  const vi = box.one('house', 'house')?.lang === 'vi', t = (en: string, viet: string) => (vi ? viet : en), began = Date.now(), minute = (every: number) => Math.floor(Date.now() / every) * every
  const EVERY: [id: string, every: number, did?: number, hoursAgo?: number][] = [['rules', 20_000, 2, 3], ['later', 20_000, 1, 26], ['again', 20_000], ['visits', 20_000], ['remind', 20_000, 3, 2], ['paper', 20_000, 9, 4], ['budgets', 20_000], ['phones', 20_000], ['feeds', 20_000, 1, 1], ['lists', 20_000, 14, 8], ['watch', 20_000, 1, 5], ['copies', 15 * MINUTE], ['copy', 15 * MINUTE, 1, 70], ['send', 20_000, 6, 1]]
  const ran = new Map<string, number>(), run = ([id, every, did, ago = 0]: (typeof EVERY)[number]): Run => { const last = Math.max(minute(every), ran.get(id) ?? 0); return { id, every, state: 'well', last, next: last + every, took: 12, ...(did ? { did, when: began - ago * HOUR } : {}) } }, one = (id: string) => run(EVERY.find(([name]) => name === id)!)
  const night = new Date(began); night.setHours(3, 10, 0, 0); if (night.getTime() > began - HOUR) night.setTime(night.getTime() - DAY)
  /** Since this morning, or the last three hours of a day that has only begun. */
  const eight = new Date(began); eight.setHours(8, 5, 0, 0); const late = Math.min(eight.getTime(), began - 3 * HOUR), seen = new Map<string, Seen>()
  let made: number | undefined, things = [{ id: 'th-stock', name: t('Stock list to the marketplace', 'Danh sách hàng lên sàn'), every: HOUR, last: began - 4 * MINUTE }, { id: 'th-till', name: t('Till at Quayside', 'Máy tính tiền ở Quayside'), every: HOUR, last: late }], outside: Watching['outside'] = { can: true, on: true, host: 'watch.shop.example', last: began - 2 * MINUTE, ok: true }
  const days = (bad: Record<number, string>, from = 0) => Array.from({ length: 90 }, (_, n) => (n < from ? ' ' : bad[n] ?? '0')).join(''), saw = { looked: began - MINUTE, parts: [{ id: 'web', name: ['Website', 'Trang web'] as [string, string], state: 'up' as const, since: began - 4 * DAY, bars: days({ 61: '1', 85: '1' }), share: 99.98 }, { id: 'book', name: ['Booking', 'Đặt lịch'] as [string, string], state: 'up' as const, since: began - 31 * DAY, bars: days({ 58: '2' }), share: 99.96 }, { id: 'pay', name: ['Payments', 'Thanh toán'] as [string, string], state: 'up' as const, since: began - 12 * DAY, bars: days({ 77: '3' }, 29), share: 99.85 }] }
  const owner = box.all('person').find((one) => one.access === 'owner' && !one.agent)?.id, tries = (does: Tried['does'], ...minutes: number[]): Tried[] => minutes.map((ago) => ({ does, at: began - ago * MINUTE, ended: began - ago * MINUTE + 4_000, came: 'no', next: began - ago * MINUTE + 15 * MINUTE })), told = (ago: number): Tried[] => (owner ? [{ does: 'person', at: began - ago * MINUTE, ended: began - ago * MINUTE, came: 'did', who: owner, next: began - ago * MINUTE + HOUR }] : [])
  /** How far each got: one still tries by itself, one is somebody's. */
  const WAY: Record<string, Pick<Wrong, 'tried' | 'before'>> = { 'job.lists': { tried: tries('again', 21, 16, 1), before: { at: began - 9 * DAY, by: 'again', tried: 1 } }, copies: { tried: [...tries('look', 74, 63), ...told(52)] }, 'thing.th-till': { tried: [...tries('wait', 150), ...told(135)] } }
  /** By night it is quiet: from ten until seven. */
  const morning = (at: number) => { const day = new Date(at), hour = day.getHours(); if (hour >= 7 && hour < 22) return at; day.setHours(7, 0, 0, 0); return day.getTime() + (hour >= 22 ? DAY : 0) }
  function wrongs(now: number, all: Watching['things']): Wrong[] {
    const level = (kind: Wrong['kind']) => levelOf(box.one('house', 'house'), kind)
    /** Told a moment after it began, and again at the times it would have been. */
    const one = (part: Pick<Wrong, 'id' | 'kind' | 'name' | 'line' | 'page' | 'since' | 'thing'>, first: number): Wrong => { const loud = level(part.kind) === 'now', by = seen.get(part.id); let told = loud ? first : morning(first), times = 1; if (told > now) return { ...part, level: level(part.kind), times: 0, next: told, ...(by ? { seen: by } : {}) }; for (let next = againAt(told, times, { loud }); !by && next <= now; next = againAt(told, times, { loud })) { told = next; times += 1 } return { ...part, level: level(part.kind), told, times, next: loud || by ? againAt(told, times, { loud, seen: by?.at }) : morning(againAt(told, times)), ...(by ? { seen: by } : {}) } }
    const met = causes(box.all('snag').filter((each) => each.how === 'outside' && isOpen(each) && each.state === 'new')).filter(isStopping)
    const some = [...met.map((each) => one({ id: `snag.${each.key}`, kind: 'customers', name: ALARMS.customers[1], line: [saysCause(each, false, clock), saysCause(each, true, clock)], page: 'problems', since: each.since }, each.last)),
      ...(made ? [] : [one({ id: 'copies', kind: 'backup', name: ['The backup', 'Bản sao lưu'], line: COPY_SAYS[bad?.wrong ?? 'small'], page: 'settings/runs', since: night.getTime() }, night.getTime() + MINUTE)]),
      ...all.filter((each) => each.late).map((each) => one({ id: `thing.${each.id}`, kind: 'arrive', name: [each.name, each.name], line: ['It has not reported', 'Chưa báo về'], page: 'settings/runs', since: each.last! + HOUR, thing: each.id }, lateFrom(each))),
      ...(ran.has('lists') ? [] : [one({ id: 'job.lists', kind: 'jobs', name: ['Price lists from suppliers', 'Bảng giá nhà cung cấp'], line: ['It did not work', 'Chưa chạy được'], page: 'settings/runs', since: began - 22 * MINUTE }, began - 21 * MINUTE)])]
    return some.map((each): Wrong => { const way = WAY[each.id] ?? { tried: [] }, last = way.tried!.findLast((step) => step.does === 'person'); return { ...each, ...way, ...(each.id === 'job.lists' ? { job: 'lists' } : {}), has: each.seen ? { kind: 'person', who: each.seen.by } : last ? { kind: 'person', who: last.who! } : { kind: 'machine' } } })
  }
  if (bad && owner) box.quietly(() => { box.put('notice', { id: 'n-copies', to: owner, by: owner, at: began - 20 * MINUTE, words: `${t('The backup', 'Bản sao lưu')}. ${t(...COPY_SAYS[bad.wrong])}.`, alarm: 'morning', wrong: ['copies'], on: { of: 'settings', id: 'runs' }, backup: { wrong: bad.wrong, since: night.getTime(), ...(bad.make === false ? {} : { make: true as const }) } }) })
  const shown = (): Watching => {
    const now = Date.now(), all = things.map((each) => ({ ...each, late: now >= lateFrom(each), address: `https://shop.example/in/beat/${each.id}` }))
    return { now, looked: minute(20_000), things: all, outside: outside.on ? { ...outside, saw } : outside, alive: 'https://shop.example/api/alive', copies: { looked: minute(15 * MINUTE), opened: night.getTime(), at: night.getTime(), size: 21_400_000, wrong: 'small', people: box.all('person').length, many: 14, place: '/srv/shop/copies', ...(made ? { opened: made, at: made, size: 43_100_000, wrong: undefined, many: 15 } : bad?.wrong === 'never' || bad?.wrong === 'gone' ? { at: undefined, size: undefined, people: undefined, wrong: bad.wrong, many: 0 } : bad ? { wrong: bad.wrong } : {}) }, offsite: { code: 'OK', at: now - 40_000 },
      wrong: wrongs(now, all) }
  }
  return {
    runs: { list: async () => EVERY.map(run), lines: async (id): Promise<Line[]> => { const { last = began, did, when } = one(id); return [{ at: last, ok: true, took: 12, many: 540, from: last - 3 * HOUR }, ...(did && when ? [{ at: when, ok: true, took: 40, did }] : [])] }, now: async (id) => { ran.set(id, Date.now()); return one(id) } },
    watch: {
      look: async () => shown(),
      async outside(address) { const at = address.trim(); if (at && !/^https:\/\/[^\s/]+\.[^\s]+$/i.test(at)) throw new Error(t('That is not an address. It begins with https://', 'Đây không phải địa chỉ. Địa chỉ bắt đầu bằng https://')); outside = at ? { can: true, on: true, host: new URL(at).host, last: Date.now(), ok: true } : { can: true, on: false }; return shown() },
      async try() { outside = { ...outside, last: Date.now(), ok: true }; return shown() },
      async add(name, every) { things = [...things, { id: newId(), name: name.trim(), every } as (typeof things)[number]]; return shown() },
      async end(id) { things = things.filter((each) => each.id !== id); return shown() },
      async seen(ids) { for (const id of ids) if (!seen.has(id)) seen.set(id, { by: box.me, at: Date.now() }); return shown() },
      async copy() {
        await new Promise((done) => { setTimeout(done, 2_400) })
        if (bad?.fails) throw new Error(bad.fails)
        made = Date.now(); box.quietly(() => { for (const { id, backup } of box.all('notice')) if (backup) box.patch('notice', id, { backup: undefined, read: true }) })
        return shown()
      },
    },
  }
}
