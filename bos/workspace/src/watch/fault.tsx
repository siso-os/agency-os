// origin: siso build. One line for each thing that is wrong: what it is in plain words, how far up the ladder it got, whose it is now, and one button. The
// way up is drawn as it is climbed: each thing that was tried, and at the end of it the face of whoever has it.
import { ArrowUpRight, Check, CircleHelp, Play, RefreshCw } from 'lucide-react'
import { Who } from '../agents/face.tsx'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import { clock, daysTo, to, when, words } from '../base/words.ts'
import { DID, type Tried } from './ladder.ts'
import type { Wrong } from './names.ts'
import { remedyForAlarm } from './remedies.ts'
import './fault.css'

const useT = words(
  { since: 'since {when}', times: '{n} times, last {when}', self: 'Tries by itself', next: 'next try {when}', now: 'at it now', first: 'Nothing tried yet', has: '{who} has it', you: 'You have it', waits: 'Waits for {who}', waitsYou: 'Waits for you', on: '{who} is on it', nobody: 'Nobody has it yet', take: 'I take it', again: 'Try it now', look: 'Look', worked: 'it answered', no: 'no answer', night: 'Rings at night', last: 'Last time:', by_again: 'running it again helped', by_look: 'a second look cleared it', by_agent: '{who} mended it', by_person: '{who} mended it' },
  { since: 'từ {when}', times: '{n} lần, lần cuối {when}', self: 'Đang tự thử', next: 'lần tới {when}', now: 'đang thử', first: 'Chưa thử gì', has: '{who} đang phụ trách', you: 'Bạn đang phụ trách', waits: 'Đang chờ {who}', waitsYou: 'Đang chờ bạn', on: '{who} đang xử lý', nobody: 'Chưa ai nhận', take: 'Để tôi lo', again: 'Thử ngay', look: 'Xem', worked: 'có trả lời', no: 'không trả lời', night: 'Reo cả ban đêm', last: 'Lần trước:', by_again: 'chạy lại là được', by_look: 'xem lại thì đã ổn', by_agent: '{who} đã sửa', by_person: '{who} đã sửa' },
)
const fill = (says: string, what: Record<string, string | number>) => says.replace(/\{(\w+)\}/g, (_, key: string) => String(what[key] ?? '')), hour = (at: number) => (daysTo(at) ? `${when(at)} ${clock(at)}` : clock(at)), low = (at: number) => hour(at).replace(/^\p{Lu}/u, (one) => one.toLowerCase())
/** The same thing done several times is one rung with a number. */
function rungs(tried: readonly Tried[]): (Tried & { n: number })[] {
  const out: (Tried & { n: number })[] = []
  for (const one of tried) { if (one.does === 'agent' || one.does === 'person') continue; const last = out.at(-1); if (last?.does === one.does) out[out.length - 1] = { ...one, n: last.n + 1 }; else out.push({ ...one, n: 1 }) }
  return out
}
export function Climb({ one }: { one: Pick<Wrong, 'tried' | 'has' | 'before' | 'seen'> }) {
  const t = useT(), box = useBox(), people = usePeople(), vi = useHouse().lang === 'vi' ? 1 : 0, tried = one.tried ?? [], steps = rungs(tried), last = tried.at(-1), who = people.get(one.has?.who ?? ''), name = called(who), given = tried.findLast((each) => each.does === 'agent'), goes = !!last && last.ended === undefined
  const by = one.before?.by, helper = called(people.get(one.before?.who ?? ''))
  return <div className="ws-climb">
    <ol>
      {steps.map((each, n) => <li key={each.at} data-goes={(goes && n === steps.length - 1) || undefined}><i aria-hidden="true" /><span>{DID[each.does][vi]}{each.does === 'ask' && each.ended !== undefined ? `, ${each.came === 'did' ? t.worked : t.no}` : ''}<time>{each.n > 1 ? fill(t.times, { n: each.n, when: low(each.at) }) : low(each.at)}</time></span></li>)}
      <li data-end={one.has?.kind ?? 'none'}>{who ? <Who person={who} size={30} /> : <i aria-hidden="true">{one.has ? <RefreshCw /> : <CircleHelp />}</i>}<span>{who && one.has?.kind === 'agent' ? given?.job && box.one('job', given.job) ? <a href={to('agents', given.job)}>{fill(t.on, { who: name })}</a> : fill(t.on, { who: name }) : who ? <b>{who.id === box.me ? (one.seen ? t.you : t.waitsYou) : fill(one.seen ? t.has : t.waits, { who: name })}</b> : !one.has ? t.nobody : steps.length ? <>{t.self}<time>{goes ? t.now : last!.next > Date.now() ? fill(t.next, { when: low(last!.next) }) : t.now}</time></> : t.first}</span></li>
    </ol>
    {by === 'again' || by === 'look' || ((by === 'agent' || by === 'person') && helper) ? <p>{t.last} {fill(t[`by_${by as 'again'}`], { who: helper })}</p> : null}
  </div>
}
export function Fault({ one, first, busy, onSeen, onAgain }: { one: Wrong; /** The one button that is filled. */ first: boolean; busy: boolean; onSeen: () => void; onAgain?: () => void }) {
  const t = useT(), vi = useHouse().lang === 'vi' ? 1 : 0, href = one.page === 'settings/runs' || one.page === 'problems' ? undefined : to(...one.page.split('/'))
  const remedy = remedyForAlarm(one.kind)
  return <li className="ws-broken" data-level={one.level}>
    <div><h3>{one.name[vi]}</h3><p>{one.line[vi]}, {fill(t.since, { when: low(one.since) })}{one.level === 'now' && !one.seen ? <em>{t.night}</em> : null}</p><p><small>{remedy.nextStep[vi]}</small></p></div>
    <Climb one={one} />
    <nav>{!one.seen ? <button type="button" className="ws-do" data-quiet={first ? undefined : ''} disabled={busy} aria-label={`${t.take}: ${one.name[vi]}`} onClick={onSeen}><Check aria-hidden="true" /><span>{t.take}</span></button> : one.job && onAgain ? <button type="button" className="ws-do" data-quiet={first ? undefined : ''} disabled={busy} onClick={onAgain}><Play aria-hidden="true" /><span>{t.again}</span></button> : href ? <a className="ws-quiet" href={href}><span>{t.look}</span><ArrowUpRight aria-hidden="true" /></a> : null}</nav>
  </li>
}
