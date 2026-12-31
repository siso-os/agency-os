// origin: siso build. The made-up company in a call, for a look around without a server: two of them talk already, a third comes in with
// you and shows a screen, an agent says something. They move their mouths and make no sound.
import type { Box } from '../base/box.ts'
import { newId, type InCall, type Point } from '../base/model.ts'
import { babble, seedOf } from './babble.ts'

/** Who talks after whom, and how long. Counted round among those who are there. */
const TURNS: readonly (readonly [who: number, ms: number])[] = [[0, 5_200], [1, 3_400], [0, 1_500], [2, 4_600], [1, 2_300], [0, 3_800], [2, 2_100]], ROUND = TURNS.reduce((sum, [, ms]) => sum + ms, 0)
/** Where the one who shows a screen goes on it, and where somebody else points, as they talk. */
const WAY: readonly (readonly [x: number, y: number, tap?: true])[] = [[.2, .3], [.26, .44], [.22, .64, true], [.42, .58], [.66, .4], [.74, .3, true], [.6, .22], [.36, .14], [.16, .2]], OTHER: typeof WAY = [[.8, .7], [.7, .52], [.68, .36, true], [.55, .5], [.3, .66, true], [.5, .8]]
const STEP = 60, MOVES = 1_500

export function pretendCalls(box: Box, here: readonly string[], change: (who: string) => void) {
  const inside = new Map<string, InCall>(), hears = new Set<(tab: string, at: Point) => void>()
  let mine: InCall | undefined, round = 0, since = 0, clock: ReturnType<typeof setInterval> | undefined
  const vi = () => box.one('house', 'house')?.lang === 'vi', set = (who: string, call: InCall | null) => { if (!here.includes(who)) return; if (call) inside.set(who, call); else inside.delete(who); change(who) }
  const comes = (who: string, room: string, part: Partial<InCall> = {}) => set(who, { room, at: inside.get(who)?.at ?? Date.now(), mic: true, ...part }), later = (n: number, ms: number, run: () => void) => { setTimeout(() => { if (round === n) run() }, ms) }
  const along = (way: typeof WAY, now: number): { x: number; y: number; tap: boolean } => {
    const at = now / MOVES, n = Math.floor(at), part = at - n, [x0, y0] = way[n % way.length]!, [x1, y1, tap] = way[(n + 1) % way.length]!, ease = part < .7 ? (1 - Math.cos((part / .7) * Math.PI)) / 2 : 1
    return { x: x0 + (x1 - x0) * ease, y: y0 + (y1 - y0) * ease, tap: !!tap && part >= .72 && part < .72 + STEP / MOVES }
  }
  const points = () => {
    const now = Date.now(), shows = [...inside].find(([, one]) => one.screen)?.[0]
    if (!shows || !hears.size) return
    for (const run of hears) { run(shows, { on: shows, ...along(WAY, now) }); if (inside.has('marcus') && Math.floor(now / 9_000) % 2) run('marcus', { on: shows, ...along(OTHER, now) }) }
  }
  const begins = () => { comes('marcus', 'work'); setTimeout(() => comes('hana', 'work'), 700) }
  setTimeout(begins, 2_600)
  // Somebody calls you, once, when you have looked round for a while.
  setTimeout(() => { if (mine || !box.one('room', 'd-priya')) return; comes('priya', 'd-priya'); setTimeout(() => { if (mine?.room !== 'd-priya') set('priya', null) }, 22_000) }, 80_000)

  return {
    of: (who: string): { call?: InCall } => { const call = inside.get(who); return call ? { call } : {} },
    /** You came into a call, or went. */
    went(call: InCall | undefined) {
      if (call?.room === mine?.room) { mine = call; return }
      const n = ++round, was = mine
      mine = call; clearInterval(clock)
      if (was) {
        const room = box.one('room', was.room), who = [box.me, ...[...inside].filter(([, one]) => one.room === was.room).map(([one]) => one)], to = Date.now()
        set('priya', null)
        if (was.room !== 'work') { for (const one of who) if (one !== box.me) set(one, null); if (room && to - since > 5_000) { const id = newId(); box.hear([{ id: newId(), of: 'message', item: id, was: null, now: { id, room: room.id, by: box.me, at: to, words: vi() ? 'Đã trò chuyện' : 'Talked', marks: {}, talked: { from: since, to, who } }, by: box.me, at: to }]) } }
        else if (!inside.has('marcus')) begins()
      }
      if (!call) return
      since = Date.now()
      if (call.room === 'work') {
        later(n, 2_200, () => comes('priya', 'work'))
        later(n, 6_000, () => { comes('priya', 'work', { screen: true }); clock = setInterval(points, STEP) })
        later(n, 15_000, () => { const id = newId(), at = Date.now(); if (box.one('person', 'scout')) box.hear([{ id: newId(), of: 'message', item: id, was: null, now: { id, room: 'work', by: 'scout', at, words: vi() ? 'Trang này có 214 lượt xem trong tuần. Mười hai người bấm nút đặt lịch, chín người đặt xong.' : 'That page had 214 visits this week. Twelve pressed the button to book, and nine of them finished.', marks: {} }, by: 'scout', at }]) })
        later(n, 25_000, () => comes('hana', 'work', { hand: true })); later(n, 33_000, () => comes('hana', 'work'))
        return
      }
      const room = box.one('room', call.room), some = (room?.kind === 'direct' ? room.people : here.filter((one) => !box.one('person', one)?.agent)).filter((one) => one !== box.me && here.includes(one) && !inside.has(one)).slice(0, 2)
      some.forEach((who, i) => later(n, 2_400 + i * 2_600, () => comes(who, call.room)))
    },
    plays: {
      level(who: string, now: number) {
        const all = [...inside].filter(([, one]) => one.room === inside.get(who)?.room && one.mic).map(([one]) => one), at = all.indexOf(who)
        let left = now % ROUND
        for (const [turn, ms] of TURNS) { if (left < ms) return turn % all.length === at && left > 260 ? babble(now, seedOf(who)) : 0; left -= ms }
        return 0
      },
      points(run: (tab: string, at: Point) => void) { hears.add(run); return () => { hears.delete(run) } },
    },
  }
}
