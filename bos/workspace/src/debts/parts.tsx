// origin: a partner's screen, taken over as code and set on the box. What the list, the drawer and the ages share: how late, what was promised, when
// somebody last reached them, and the two ways to do it now.
import { MessageCircle, Phone } from 'lucide-react'
import { useBox } from '../base/box.ts'
import type { Went } from '../base/model.ts'
import { to } from '../base/words.ts'
import { useHas } from '../modules.tsx'
import { dialOf, digits, numberOf } from '../base/phones.ts'
import { dayKey } from '../fields/values.ts'
import type { Debtor } from './owed.ts'
import { fill, lateSays, shortDay, useT, type T } from './say.ts'

/** The day they named while it is still to come, today, or the day they missed. */
export function WordSays({ one: { word } }: { one: Debtor }) { const t = useT(); return word ? <span className={word.is === 'missed' ? 'text-crit' : word.is === 'waits' ? undefined : 'text-warn'}>{fill(word.is === 'missed' ? t.missed : word.is === 'today' ? t.today : word.is === 'grace' ? t.grace : t.waits, { d: shortDay(word.on) })}</span> : null }
export const wentSays = (t: T, went: Went | undefined, how?: string) => (went ? t[went] : how === 'missed' ? t.silent : t.answered)
export function LastSays({ one: { last } }: { one: Debtor }) { const t = useT(); return last ? <span className="text-muted-foreground">{wentSays(t, last.owed?.went, last.how)} · {shortDay(dayKey(last.at))}</span> : null }
export function Late({ days, short, undated }: { days: number; short?: string; /** Nobody agreed a day for any of it. */ undated?: boolean }) { const t = useT(); return <span className="ws-owe-late">{days ? <b>{short ?? lateSays(t, days)}</b> : <span>{undated ? t.noDay : t.notDue}</span>}</span> }

/** Where to write to them: the talk we have with them, else WhatsApp on their number. */
export function useReach(one: Debtor): { ring?: string; write?: string; talk: boolean } {
  const box = useBox(), has = useHas(), number = one.phone && numberOf(box, one.phone), talk = has('inbox') && one.row ? box.all('thread').find((each) => each.row === one.row!.id) : undefined
  return { ...(one.phone ? { ring: `tel:${dialOf(one.phone)}` } : {}), ...(talk ? { write: to('inbox', talk.id) } : number && digits(number) ? { write: `https://wa.me/${digits(number)}` } : {}), talk: !!talk }
}
export function Reach({ one }: { one: Debtor }) {
  const t = useT(), { ring, write, talk } = useReach(one), call = fill(t.ring, { name: one.name }), chat = fill(t.write, { name: one.name })
  if (!ring && !write) return null
  return (
    <span className="ws-owe-reach">
      {ring ? <a href={ring} aria-label={call} title={call} data-reach="call"><Phone aria-hidden="true" /></a> : null}
      {write ? <a href={write} aria-label={chat} title={chat} data-reach="write" {...(talk ? {} : { target: '_blank', rel: 'noreferrer' })}><MessageCircle aria-hidden="true" /></a> : null}
    </span>
  )
}
