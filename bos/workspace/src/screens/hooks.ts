// origin: siso build. A sentence and the screen it becomes, while somebody writes. The screen stands in a copy of the box, so nothing is
// kept until they say so. It goes both ways: what is moved or taken off with the hand is moved or taken out of the sentence too.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from 'react'
import { useBox, useHouse, type Box } from '../base/box.ts'
import { newId, type Screen } from '../base/model.ts'
import { trial } from '../hands/trial.ts'
import { GAP } from '../numbers/use-board.ts'
import { byHand, keepScreen, layOut, nameOf } from './make.ts'
import { readScreen, type Bit, type Fresh, type Told } from './read.ts'
import { partsOf, saysScreen } from './say.ts'

const same = (a: unknown, z: unknown) => JSON.stringify(a) === JSON.stringify(z)
const WAIT = 650, CALM = 90
export interface Saying { text: string; on: Box; id: string; told: Told; /** The words still being written. */ open?: Bit
  say: (text: string) => void; /** Writes it out by itself, a few letters at a time. */ tell: (text: string) => void; add: (words: string) => void
  /** Takes a part off, words and all. */ off: (part: string) => void; /** The parts were moved: so are their words. */ moved: () => void; bitOf: (part: string) => Bit | undefined; keep: () => Screen | undefined }

export function useSaying(screen?: Screen): Saying {
  const box = useBox(), { lang } = useHouse()
  const [made] = useState(() => { const { on } = trial(box, box.me), says = screen ? saysScreen(box, screen, lang).join(', ') : ''; return { on, id: screen?.id ?? newId(), text: screen ? `${screen.name}: ${says}` : '' } })
  const { on, id } = made, still = useRef(!!screen && byHand(box, id)), fresh = useRef<Fresh>(new Map()), [text, setText] = useState(made.text), [settled, setSettled] = useState(true), timers = useRef<{ lay?: number; wait?: number; tell?: number }>({})
  const read = useCallback((words: string) => { const some = new Map(fresh.current), told = readScreen(on, words, some); return { told, some } }, [on])
  /** The last words make a new table only when they are finished: "equ" is not one. */
  const openIn = (words: string, told: Told) => { const last = told.bits.at(-1); return last && !last.name && last.to >= words.trimEnd().length && !/[,;.\n]\s*$/.test(words) ? last : undefined }
  const lay = useCallback((words: string, whole: boolean) => {
    const { told, some } = read(words), last = whole ? undefined : openIn(words, told), had = [...fresh.current.values()]
    if (last?.fresh && !had.includes(last.fresh)) delete last.what
    const uses = new Set(told.bits.flatMap((one) => (one.what && one.fresh ? [one.fresh] : [])))
    fresh.current = new Map([...some].filter(([, one]) => uses.has(one)))
    on.together(() => {
      layOut(on, id, told, { name: nameOf(told) || screen?.name || '', who: told.who ?? screen?.who, ...(screen && told.name === screen.name ? { icon: screen.icon } : {}) }, still.current)
      for (const one of had) if (!uses.has(one)) on.drop('table', one.id)
    })
  }, [on, id, read, screen])
  const stop = () => { clearTimeout(timers.current.lay); clearTimeout(timers.current.wait); clearInterval(timers.current.tell); timers.current = {} }
  useEffect(() => stop, [])
  const put = useCallback((words: string) => {
    clearTimeout(timers.current.lay); clearTimeout(timers.current.wait); setText(words); setSettled(false)
    timers.current.lay = window.setTimeout(() => lay(words, false), CALM); timers.current.wait = window.setTimeout(() => { lay(words, true); setSettled(true) }, WAIT)
  }, [lay])
  const say = useCallback((words: string) => { clearInterval(timers.current.tell); if (!words.trim()) still.current = false; put(words) }, [put])
  const now = useCallback((words: string) => { stop(); setText(words); lay(words, true); setSettled(true) }, [lay])
  const tell = useCallback((words: string) => {
    clearInterval(timers.current.tell); still.current = false; if (matchMedia('(prefers-reduced-motion: reduce)').matches) { now(words); return }
    let n = 0, laid = 0; const step = Math.max(1, Math.round(words.length / 90))
    timers.current.tell = window.setInterval(() => {
      n += step; if (n >= words.length) { now(words); return }
      setText(words.slice(0, n)); setSettled(false); const ends = Math.max(words.lastIndexOf(',', n - 1), words.lastIndexOf(':', n - 1)); if (ends > laid) { laid = ends; lay(words.slice(0, ends), true) }
    }, 26)
  }, [now, lay])
  const told = useMemo(() => read(text).told, [read, text]), open = settled ? undefined : openIn(text, told)
  useSyncExternalStore(on.subscribe, () => on.all('part'))
  const bitOf = useCallback((part: string) => { const what = on.one('part', part)?.what; return what && told.bits.find((one) => one.what && same(one.what, what)) }, [on, told])
  return { text, on, id, told, open, say, tell, bitOf,
    add: (words) => { const bare = text.trimEnd().replace(/[,;]$/, ''); now(!bare ? words : /:$/.test(bare) ? `${bare} ${words}` : `${bare}, ${words}`) },
    off(part) {
      const bit = bitOf(part), n = bit ? told.bits.indexOf(bit) : -1, after = told.bits[n + 1], before = told.bits[n - 1]; if (!bit) { on.drop('part', part); return }
      now(after ? text.slice(0, bit.from) + text.slice(after.from) : before && !before.name ? text.slice(0, before.to) + text.slice(bit.to) : text.slice(0, bit.from).trimEnd() + text.slice(bit.to))
    },
    moved() {
      still.current = true
      const order = new Map(partsOf(on.all('part'), id).map((one, n) => [bitOf(one.id), n])), bits = told.bits.filter((one) => !one.name), moves = bits.filter((one) => one.what && one.what.is !== 'press'), sorted = [...moves].sort((a, z) => (order.get(a) ?? 0) - (order.get(z) ?? 0))
      if (bits.length && sorted.some((one, n) => one !== moves[n])) setText(text.slice(0, bits[0]!.from) + bits.map((one) => (moves.includes(one) ? sorted.shift()! : one).words).join(', '))
    },
    keep() { now(text); if (!partsOf(on.all('part'), id).length) return undefined; keepScreen(box, on, id); return box.one('screen', id) } }
}

/** How small something `wide` has to be drawn to fit where it is; nothing until that is known. */
export function useScale(at: RefObject<HTMLElement | null>, wide: number): number {
  const [scale, setScale] = useState(0)
  useLayoutEffect(() => {
    if (!at.current) return
    const watch = new ResizeObserver(([one]) => { setScale(one!.contentRect.width / wide) })
    watch.observe(at.current); return () => { watch.disconnect() }
  }, [at, wide])
  return scale
}
/** The height left for the parts under what stands above them, px. */
export function useRoom(parts: RefObject<HTMLElement | null>): number {
  const [room, setRoom] = useState(0)
  useLayoutEffect(() => {
    const at = parts.current, page = at?.closest<HTMLElement>('.ws-scr'); if (!at || !page) return
    const read = () => { setRoom(Math.round(page.clientHeight - (at.getBoundingClientRect().top - page.getBoundingClientRect().top + page.scrollTop) - 22)) }, watch = new ResizeObserver(read)
    watch.observe(page); for (const one of page.children) if (one !== at) watch.observe(one); read(); return () => { watch.disconnect() }
  }, [parts])
  return room
}
/** Few bands fill the room; many stand as high as they must and the page scrolls. */
export const highIn = (room: number, /** On a wall nobody scrolls. */ fits = false) => (rows: number) => Math.round(Math.max(fits ? 132 : 206, Math.min(rows === 1 ? 340 : 440, rows ? (room + GAP) / rows - GAP : 206)))
