// origin: siso build. What the search opens on, before anything is typed: what needs this person, where they were last, who is here, and what they can
// start. A new business has none of that yet: it gets its places as drawn pictures. Settings never open the list.
import { useMemo, useState, type ReactNode } from 'react'
import { dateFormat, getLocale, intlLocale } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import type { CommandGroup, CommandItem } from '@siso-blocks/bos/ui'
import { asksAre } from './asks-late.ts'
import * as whole from './asks.ts'
import { beenBy } from './find-been.ts'
import { useBox, useMe, usePeople, type Box } from './base/box.ts'
import { clock, daysTo, partsOf, to, when, words } from './base/words.ts'
import { dayAt } from './fields/values.ts'
import type { Person } from './base/model.ts'
import { pageName } from './base/title.ts'
import { askDrawn, faceDrawn, glyphDrawn, NO, OPEN, personDrawn, placeDrawn, YES } from './find-draw.tsx'
import { langOf, startsIn } from './finds.tsx'
import { isSent, takeBack } from './hands/answer.ts'
import { isMoney, lineOf, mayPress } from './home/api.ts'
import { calledBy } from './inbox/threads.ts'
import { useSpots } from './live/live.ts'
import { pageOn, useNeeds, type Module } from './modules.tsx'
import { offNow } from './people/awake.ts'
import type { Need } from './needs.ts'
import { OWN } from './own/find.ts'
import { seesRoom } from './talk/rooms.ts'

asksAre(whole)
const useT = words(
  { needs: 'Needs you', back: 'Back to', people: 'People', places: 'Places', waits: '{n} waiting', at: 'In {it}', here: 'Here now', away: 'Away', awayTo: 'Away until {d}', backAt: 'Back at {d}', backOn: 'Back {d}', asleep: 'Asleep', over: 'Done for today', open: 'Open', review: 'Review', bills: 'Review {n} bills', yes: 'Approve', no: 'Decline', saidYes: 'Approved', saidNo: 'Declined', undo: 'Undo', m: '{n} min', h: '{n} h', d: '{n} d' },
  { needs: 'Cần bạn', back: 'Quay lại', people: 'Mọi người', places: 'Các trang', waits: '{n} đang chờ', at: 'Ở {it}', here: 'Đang có mặt', away: 'Đang vắng', awayTo: 'Vắng đến {d}', backAt: 'Trở lại lúc {d}', backOn: 'Trở lại {d}', asleep: 'Đang ngủ', over: 'Đã xong hôm nay', open: 'Mở', review: 'Xem', bills: 'Xem {n} khoản', yes: 'Duyệt', no: 'Từ chối', saidYes: 'Đã duyệt', saidNo: 'Đã từ chối', undo: 'Hoàn tác', m: '{n} phút', h: '{n} giờ', d: '{n} ngày' },
)
export interface Row extends CommandItem { run: () => void }
/** So many of each: together they fit on a small laptop without a scroll. */
const NEEDS = 3, BACK = 4, PEOPLE = 5, PLACES = 5, STARTS = 3
const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR

const kept = (box: Box, modules: readonly Module[], me: Person | undefined) => { const open = new Map(modules.map((one) => [one.id, one])); return (id: string | undefined) => { const one = id ? open.get(id) : undefined; return one && !one.aside && pageOn(box, one.id, me, OWN) ? one : undefined } }

/** A place somebody was in, as it is called today. What is gone, or not theirs any more, falls back to the page it was on, and that to nothing. */
export function placeSaid(box: Box, modules: readonly Module[], me: Person | undefined, href: string): { title: string; line?: string; icon: ReactNode; href: string; of: string } | null {
  const path = partsOf(href), one = kept(box, modules, me)(path[0])
  if (!one) return null
  const [, id, how, row] = path, picture = placeDrawn(one.id, one.icon, 28), all = { title: one.label, icon: picture, href: to(one.id), of: one.id }
  if (!id) return all
  const room = one.id === 'talk' ? box.one('room', id) : undefined
  if (room && !seesRoom(room, box.me)) return all
  const deep = one.id === 'tables' && how === 'row' && row ? 4 : 2, title = pageName(box, path.slice(0, deep))
  if (!title) return all
  const other = room?.kind === 'direct' ? room.people.find((who) => who !== box.me) : one.id === 'people' || one.id === 'agents' ? id : undefined, person = other ? box.one('person', other) : undefined
  const table = one.id === 'tables' ? box.one('table', id) : undefined, drawn = table?.icon ?? (one.id === 'docs' ? box.one('doc', id)?.icon : one.id === 'screens' ? box.one('screen', id)?.icon : undefined)
  return { title, line: deep === 4 && table ? table.name : one.label, icon: person ? personDrawn(person) : drawn ? glyphDrawn(drawn) : picture, href: to(...path.slice(0, deep)), of: one.id }
}
/** The last places of this person, each once, without the one they stand in. */
export function backTo(box: Box, modules: readonly Module[], me: Person | undefined, now: string, most = BACK) {
  const seen = new Set<string>([now]), out: NonNullable<ReturnType<typeof placeSaid>>[] = []
  for (const { href } of beenBy(box)) { const one = placeSaid(box, modules, me, href); if (one && !seen.has(one.href)) { seen.add(one.href); out.push(one) } if (out.length === most) break }
  return out
}
/** Who is here now, then who they wrote with last, then their own team. Agents are no people. */
export function whoFirst(box: Box, here: readonly string[], most = PEOPLE): Person[] {
  const all = box.all('person').filter((one) => one.id !== box.me && !one.agent && !one.left && one.access !== 'guest'), me = box.one('person', box.me)
  if (!all.length) return []
  const rooms = new Map(box.all('room').filter((one) => one.kind === 'direct' && one.people.length === 2 && one.people.includes(box.me)).map((one) => [one.id, one.people.find((who) => who !== box.me)!])), wrote = new Map<string, number>()
  for (const one of box.all('message')) { const who = rooms.get(one.room); if (who && one.at > (wrote.get(who) ?? 0)) wrote.set(who, one.at) }
  const is = new Set(here), rank = (one: Person) => (is.has(one.id) ? 3e15 : 0) + (wrote.get(one.id) ?? (me?.team && one.team === me.team ? 1 : 0))
  return [...all].sort((a, z) => rank(z) - rank(a) || (a.id < z.id ? -1 : 1)).slice(0, most)
}
/** A colleague who is not here: when they are back, as far as their days off, their shifts and their hours say it. */
export function awaySaid(box: Box, one: Person, now: number, t: { away: string; awayTo: string; backAt: string; backOn: string; asleep: string; over: string }): string {
  const off = offNow(box, one, now)
  if (off?.is === 'away') return t.awayTo.replace('{d}', dateFormat(intlLocale(getLocale()), { day: 'numeric', month: 'short' }).format(dayAt(off.until)))
  if (off?.is === 'off' && off.next) return daysTo(off.next) === 0 ? t.backAt.replace('{d}', clock(off.next)) : t.backOn.replace('{d}', when(off.next))
  return off?.is === 'asleep' ? t.asleep : off?.is === 'done' ? t.over : t.away
}
/** A bare yes or no is called what it does, where there is room for it. On the rota somebody is asked whether they can come, and says yes. */
const bare = (one: Pick<Need, 'of'>, label: string) => one.of !== 'rota' && /^(yes|no|đồng ý|không)$/i.test(label)
const called = (one: Pick<Need, 'of'>, label: string, whole: string) => (bare(one, label) ? { label: whole, short: label } : { label })
const billsIn = (one: Pick<Need, 'whole'>) => one.whole?.filter(([of]) => of === 'bill').length ?? 0
/** What can be started, from the places they open most: at most one of each, so three buttons are three kinds of work. */
export function startsHere(box: Box, modules: readonly Module[], front: readonly string[], most = STARTS): Row[] {
  const ours = startsIn(langOf(box)), at = (id: string) => { const n = front.indexOf(id); return n < 0 ? front.length : n }
  return modules.filter((one) => !one.aside).map((one, n) => ({ one, n })).sort((a, z) => at(a.one.id) - at(z.one.id) || a.n - z.n).flatMap(({ one }) => (one.starts ?? ours[one.id] ?? []).filter((each) => !each.may || each.may(box)).slice(0, 1))
    .slice(0, most).map((one) => ({ id: `start ${one.id}`, label: one.label, icon: one.icon, run: () => { location.hash = one.run(box) } }))
}

export interface Done { id: string; words: string; back?: () => void }
export function useOpening(modules: Module[], front: readonly string[], on: boolean) {
  const box = useBox(), me = useMe(), t = useT(), needs = useNeeds(), spots = useSpots(), people = usePeople(), now = useNow(MINUTE), [done, setDone] = useState<Done | null>(null), at = typeof location === 'undefined' ? '' : location.hash
  const ago = (ms: number) => (ms >= DAY ? t.d.replace('{n}', String(Math.floor(ms / DAY))) : ms >= HOUR ? t.h.replace('{n}', String(Math.floor(ms / HOUR))) : t.m.replace('{n}', String(Math.max(1, Math.floor(ms / MINUTE)))))
  const say = (one: Need, name: string, how: { label: string; run: () => unknown }) => {
    // Whether it can be taken back is read from what it did: one step of theirs, or what an agent was let do.
    let step = false
    const stop = box.heed(() => { step = true })
    try { void how.run() } finally { stop() }
    const deed = box.one('deed', one.id), back = deed ? (deed.state === 'done' && !isSent(deed) ? () => { takeBack(box, deed) } : undefined) : step && box.canUndo ? box.aimed(() => { box.undo() }) : undefined
    setDone({ id: `${one.id} ${Date.now()}`, words: `${bare(one, how.label) ? (how === one.yes ? t.saidYes : t.saidNo) : how.label} · ${name}`, back: back && (() => { back(); setDone(null) }) })
  }
  const list = useMemo(() => {
    if (!on) return { items: [] as Row[], groups: {} as Record<string, CommandGroup> }
    const open = kept(box, modules, me)
    const mine = needs.yours.slice(0, NEEDS).map((one): Row => {
      const lang = box.one('house', 'house')?.lang, by = one.by && one.by !== box.me ? people.get(one.by) : undefined, who = by && !by.agent ? calledBy(by.name, lang) : undefined, since = one.rank === 'late' && one.until !== undefined ? one.until : one.at, ms = since > 0 ? now - since : 0
      // What has to be read first, or is answered on its own page, is opened. All else is answered here.
      const bills = billsIn(one), { words: title, line, sum } = lineOf(box, one), name = who && !title.includes(who) ? `${who}: ${title}` : title
      return { id: `need ${one.id}`, group: t.needs, label: name, sum, description: line, note: ms > MINUTE && !(one.task && one.rank === 'rest') ? ago(ms) : undefined, late: one.rank === 'late', icon: askDrawn(one),
        actions: one.yes && mayPress(box, one) ? [...(one.no ? [{ id: 'no', ...called(one, one.no.label, t.no), icon: NO, run: () => say(one, name, one.no!) }] : []), { id: 'yes', yes: true, ...called(one, one.yes.label, t.yes), icon: YES, run: () => say(one, name, one.yes!) }] : [{ id: 'open', opens: true, label: isMoney(box, one) ? (bills > 1 ? t.bills.replace('{n}', String(bills)) : t.review) : t.open, icon: OPEN, run: () => undefined }], run: () => { location.hash = one.href } }
    })
    const was = backTo(box, modules, me, at).map((one): Row => ({ id: `back ${one.href}`, group: t.back, label: one.title, description: one.line, icon: one.icon, run: () => { location.hash = one.href } }))
    const first = was.length ? [] : [...new Set([...front, ...modules.map((one) => one.id)])].flatMap((id) => (id === 'home' ? [] : open(id) ?? [])).slice(0, PLACES).map((one): Row => ({ id: `place ${one.id}`, group: t.places, label: one.short ?? one.label, icon: placeDrawn(one.id, one.icon, 48), run: () => { location.hash = to(one.id) } }))
    const where = new Map(spots.map((one) => [one.who, open(one.path.split('/')[0])?.label]))
    const faces = open('people') || open('talk') ? whoFirst(box, spots.map((one) => one.who)).map((one): Row => ({ id: `who ${one.id}`, group: t.people, label: calledBy(one.name, box.one('house', 'house')?.lang), description: where.has(one.id) ? (where.get(one.id) ? t.at.replace('{it}', where.get(one.id)!) : t.here) : awaySaid(box, one, now, t), icon: faceDrawn(one, where.has(one.id)), run: () => { location.hash = open('people') ? to('people', one.id) : to('talk') } })) : []
    return { items: [...mine, ...was, ...first, ...faces], groups: { [t.needs]: { look: 'tall', count: needs.yours.length }, [t.people]: { look: 'faces' }, [t.places]: { look: 'pictures' } } as Record<string, CommandGroup> }
  }, [on, box, box.beat, modules, me, needs, people, now, at, spots, front, t])
  const starts = useMemo(() => startsHere(box, modules, front), [box, modules, front, t])
  return { ...list, starts, done, undo: t.undo, forget: () => setDone(null) }
}
