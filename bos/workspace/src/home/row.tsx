// origin: siso build. One question in one row, the same on the first page, on My day and behind the bell: whose it is, what it is, what it comes to, how long it
// waits, and its answer. Where there is little room all but the answer stands in two lines.
import { useNow } from '@siso-blocks/bos'
import { goingOf, useAnswering } from '../answering.ts'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import { called, namesThem } from '../base/called.ts'
import { usePhone } from '../base/turn.ts'
import { byWhen, daysLate } from '../base/by-when.ts'
import { lastOf } from '../base/need.ts'
import { words } from '../base/words.ts'
import type { Need } from '../needs.ts'
import { AskFace } from '../yes/face.tsx'
import { askKeys, useAnswer, type Answers } from './answer.ts'
import { lineOf, mayPress, type Line } from './heaps.ts'
import { Says } from './says.tsx'
import { long } from './sentence.ts'
import './first.css'

const useT = words({ today: 'today', late: '{time} late' }, { today: 'hôm nay', late: 'trễ {time}' })
/** How long it waits, or how late it is, in words: a colour alone says neither. */
function Time({ one, now, t }: { one: Need; now: number; t: ReturnType<typeof useT> }) {
  const { lang, me } = useHouse(), last = one.rank === 'answer' ? lastOf(one, now, me) : undefined, late = one.rank === 'late', since = late && one.until !== undefined ? one.until : one.at
  if (one.task && one.rank === 'rest') return <time>{t.today}</time>
  if (last !== undefined) return <time dateTime={new Date(last).toISOString()} data-late={daysLate(last, now) > 0 || undefined} data-today="">{byWhen(last, now, lang)}</time>
  return since > 0 && now - since > 60_000 ? <time data-late={late || undefined}>{late ? t.late.replace('{time}', long(now - since, lang)) : long(now - since, lang)}</time> : null
}
/** One question: what it is, what it comes to, how long it waits, and its answer. `face`: whose it is, where no heap says so. `bare`: only the way to it. */
export function AskRow({ line: { one, words: title, line, sum }, face, now, onSay, bare, fresh, narrow, over }: { line: Line; face?: boolean; /** In a small place on a wide screen, as behind the bell. */ narrow?: boolean; now: number; onSay: Answers; bare?: boolean; /** The word for what came since they last looked. */ fresh?: string; /** It is answered and gone, and only its place is left (./still.ts). */ over?: boolean }) {
  const t = useT(), box = useBox(), { lang } = useHouse(), by = usePeople().get(one.by ?? ''), who = face && by && !by.agent && by.id !== box.me ? by : undefined, said = goingOf(box).get(one.id), can = !said && !over && mayPress(box, one), thing = one.of === 'words' || one.of === 'posts', tight = usePhone() || narrow, time = <Time one={one} now={now} t={t} />
  return <div className="ws-needrow" data-row={one.id} data-rank={one.rank} data-said={said} data-over={over || undefined} data-can={can ? (one.no ? 'both' : 'yes') : undefined}>
    {can && !bare ? <span className="ws-needrow-under" aria-hidden="true"><b>{one.yes!.label}</b>{one.no ? <b>{one.no.label}</b> : null}</span> : null}
    <div className="ws-needrow-in">
      <a href={one.href}>{face || thing ? <AskFace id={one.id} href={one.href} by={one.by} warns={one.rank === 'loss'} size={36} /> : null}<span><b>{fresh ? <i className="ws-bell-new">{fresh}</i> : null}{who && !namesThem(title, who, lang) ? `${called(who, lang)}: ` : ''}{title}</b>{tight ? <small>{sum ? <strong>{sum}</strong> : null}{line ? <span>{line}</span> : null}{time}</small> : line ? <small>{line}</small> : null}</span></a>
      {tight ? null : <>{sum ? <strong>{sum}</strong> : null}{time}</>}
      {bare || one.choices?.length ? null : <Says one={one} narrow={tight} over={over} onSay={(say) => onSay(one, say)} />}
    </div>
    {!over && one.choices?.length ? <div className="ws-need-choices" role="group" aria-label={title}>
      {one.choices.map(option => <a key={option.href} href={option.href}>{option.label}</a>)}
    </div> : null}
  </div>
}
/** One row of it by itself, whose it is with it. `bare`: only the way to it, where there is no room for buttons. */
export function NeedRow({ one, bare, over }: { one: Need; bare?: boolean; /** Answered and gone, only its place is left. */ over?: boolean }) {
  const box = useBox(), now = useNow(60_000), onSay = useAnswer(); useAnswering()
  return <li className="ws-needrow-alone" onKeyDown={askKeys}><AskRow line={lineOf(box, one)} face now={now} onSay={onSay} bare={bare} over={over} /></li>
}
