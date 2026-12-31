// origin: siso build. What the page about your phone asks for: the business's icon as it will stand there, a code that signs a phone
// in, and the moment one came in by it.
import { useEffect, useState } from 'react'
import { drawIcon, iconStamp } from '@siso-blocks/bos'
import { iconOf } from '../base/app.ts'
import { useBox, useHouse } from '../base/box.ts'
import type { Phone, Session } from '../base/model.ts'

/** The icon as a picture, drawn again when the business changes how it looks. */
export function useIcon(): string | null {
  const house = iconOf(useHouse()), [drawn, setDrawn] = useState<string | null>(null), stamp = iconStamp(house)
  // The stamp says all of the house that the icon is made of.
  useEffect(() => { let off = false; void drawIcon(house, 180).then((at) => { if (!off) setDrawn(at.toDataURL()) }); return () => { off = true } }, [stamp])
  return drawn
}
/** The code a phone's camera reads. With a server it signs you in there, once, so it is made only when asked for; without one it is
 *  the address of this page. `came` is the phone that used it. */
export function useWay() {
  const { source, me } = useBox(), [way, setWay] = useState<{ link: string; until?: number } | null>(() => (source.invite ? null : { link: `${location.origin}${location.pathname}#/home` })), [came, setCame] = useState<Session | null>(null), [wrong, setWrong] = useState(false)
  const make = async () => {
    setWrong(false); setCame(null)
    try { const { link, until } = await source.invite!(me); setWay({ link: `${link}/phone`, until }) } catch { setWrong(true) }
  }
  useEffect(() => {
    if (!way?.until || came || !source.sessions) return
    let had: Set<string> | null = null, off = false
    const look = () => source.sessions!.list().then((all) => { if (off) return; if (!had) had = new Set(all.map((one) => one.id)); const one = all.find((each) => !had!.has(each.id)); if (one) setCame(one) }, () => {})
    void look()
    const timer = setInterval(() => { if (!document.hidden) void look() }, 2_500)
    return () => { off = true; clearInterval(timer) }
  }, [way, came, source])
  return { way, came, wrong, make: source.invite ? make : undefined }
}
/** Your phones that are told what waits, and one of them forgotten. */
export function usePhones(here: Phone | null) {
  const { source } = useBox(), [list, setList] = useState<Phone[]>([]), [n, setN] = useState(0)
  useEffect(() => { let off = false; void source.phones?.list().then((all) => { if (!off) setList(all) }, () => {}); return () => { off = true } }, [source, here, n])
  return { list: list.filter((one) => one.id !== here?.id), drop: (id: string) => { void source.phones?.leave(id).then(() => setN((now) => now + 1), () => {}) } }
}
/** One after another, and then it rests. `again` begins anew, `at` goes to one of them now. */
export function useSteps(lasts: readonly number[]) {
  const [now, setNow] = useState({ step: 0, run: 0 }), still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches
  useEffect(() => { const wait = lasts[now.step]; if (wait === undefined || still) return; const timer = setTimeout(() => setNow((one) => ({ ...one, step: one.step + 1 })), wait); return () => clearTimeout(timer) }, [now, lasts, still])
  return { step: now.step, again: () => setNow((one) => ({ step: 0, run: one.run + 1 })), at: (step: number) => setNow((one) => ({ ...one, step })) }
}
