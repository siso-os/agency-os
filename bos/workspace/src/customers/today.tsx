// origin: siso build. Who needs somebody now: whoever waits for an answer, then whom to call, each with the reason in one line and the one thing to do. The
// order is the job, so it is not sorted. A short row of them stands on the page, the rest one tap away.
import { useMemo, useState } from 'react'
import { Button } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { FilterGroup, FilterMenu } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, usePeople, type Box } from '../base/box.ts'
import { Two } from '../base/list.tsx'
import { go } from '../base/words.ts'
import { reason } from '../calls/say.ts'
import { weighed } from '../calls/weighed.tsx'
import { everyDue, todayFor, type Due } from '../calls/who.ts'
import { isOwner, manages } from '../base/line.ts'
import { hasTeam, mineOf } from '../base/teams.ts'
import { dayAt, dayKey } from '../fields/values.ts'
import { fill, numbered } from '../till/said.ts'
import { owed } from '../inbox/owe.ts'
import { useT, wireWords } from './said.ts'
import type { Customer } from './use.ts'

const FEW = 5, TEAM = '*', answers = (one: Due) => one.why === 'waits'
export function needToday(box: Box, now: number, boss: boolean, lang: 'en' | 'vi') {
    const visible = box.all('thread').filter(thread => boss || !thread.whose || thread.whose === box.me)
    const waits = owed(box, now, visible).flatMap(({ thread, threads, since }) => {
      if (!thread || !since) return []
      const all = threads ?? [thread], labels = all.map(item => box.one('desk', item.desk)?.name ?? wireWords(item.wire, lang))
      return [{ id: thread.id, thread, name: thread.who.name, at: since, why: 'waits' as const, missed: 0, weight: 0, also: [], whose: thread.whose,
        inboxes: labels, sellers: [...new Set(all.flatMap(item => item.whose ?? []))], covered: [thread.id, ...(thread.row ? [thread.row] : []), ...all.flatMap(item => [item.id, ...(item.row ? [item.row] : [])])] }]
    })
    const waiting = new Set(waits.flatMap(wait => wait.covered))
    const ring = everyDue(box, now).filter(one => !answers(one) && !waiting.has(one.id) && (boss || !one.whose || one.whose === box.me))
    return [...waits, ...ring] as (Due & { inboxes?: string[]; sellers?: string[] })[]
}
export function Needs({ list, hidden }: { list: Customer[]; /** Somebody is being looked for: this waits, as it stands. */ hidden?: boolean }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), people = usePeople(), now = useNow(60_000), [whose, setWhose] = useState(''), [whole, setWhole] = useState(false)
  const rows = useAll('row'), keys = useAll('contactKey'), threads = useAll('thread'), turns = useAll('turn'), bills = useAll('bill'), calls = useAll('call'), orders = useAll('order'), visits = useAll('visit'), boss = isOwner(box.one('person', box.me)) || manages(box, box.me)
  const desks = useAll('desk')
  const due = useMemo(() => needToday(box, now, boss, lang), [box, rows, keys, threads, turns, bills, calls, orders, visits, desks, now, boss, lang])
  const team = mineOf(box, box.me), near = hasTeam(box, box.me)
  const assigned = (one: typeof due[number]) => one.sellers ?? (one.whose ? [one.whose] : [])
  const mine = due.filter(one => !whose || (whose === '-' ? !assigned(one).length : assigned(one).some(id => whose === TEAM ? team.has(id) : id === whose)))
  const shown = whole ? mine : mine.slice(0, FEW), sellers = [...new Set(due.flatMap(assigned))]
  const start = dayAt(dayKey(now)), rung = todayFor(box, box.me, boss, now).done.filter((one) => one.how === 'spoke').length, fresh = list.filter((one) => one.row.made >= start).length
  const did = [rung ? (rung === 1 ? t.call : fill(t.calls, { n: numbered(rung) })) : '', fresh ? (fresh === 1 ? t.newOne : fill(t.news, { n: numbered(fresh) })) : ''].filter(Boolean).join(' · ')
  // A name opens whose it is, the button does what is asked for. Who only wrote and is not a customer yet has no page but the talk.
  const open = (one: Due) => { const row = one.row?.id ?? (one.thread?.row && box.one('row', one.thread.row)?.id); return row ? go('customers', row) : one.thread ? go('inbox', one.thread.id) : undefined }
  return (
    <section aria-labelledby="ws-cust-needs" hidden={hidden}>
      <header className="ws-cust-over"><h2 id="ws-cust-needs">{t.needYou}{due.length ? <small>{numbered(due.length)}</small> : null}</h2><span className="ws-cust-tools">{due.some((one) => !answers(one)) ? <Button variant="outline" size="sm" onClick={() => go('calls')}>{t.cards}</Button> : null}{boss && sellers.length > 1 ? <FilterMenu count={Number(!!whose)} onClear={() => setWhose('')} label={whose === TEAM ? t.myTeam : whose ? people.get(whose)?.name ?? t.nobody : t.owner}><FilterGroup name={t.owner} value={whose} onValueChange={setWhose} options={[...(near ? [{ value: TEAM, label: t.myTeam }] : []), { value: '-', label: t.nobody }, ...sellers.map((value) => ({ value, label: people.get(value)?.name ?? value }))]} /></FilterMenu> : null}</span></header>
      {shown.length ? <ul className="ws-cust-rows">{shown.map((one) => <li key={`${one.why === 'waits' ? 'wait' : 'due'}:${one.id}`}>
        <button type="button" onClick={() => open(one)}><Two who={one.name} top={one.name} under={<>{weighed(reason(one, lang, now))}{one.inboxes && one.inboxes.length > 1 ? ' · ' + one.inboxes.join(' + ') : ''}</>} /></button>
        {boss && assigned(one).length ? <span className="ws-cust-soft ws-cust-wide-only">{assigned(one).map(id => people.get(id)?.name).join(', ')}</span> : null}
        <Button variant="outline" size="sm" onClick={() => (answers(one) && one.thread ? go('inbox', one.thread.id) : go('calls', one.id))}>{answers(one) ? t.answer : t.ring}</Button>
      </li>)}</ul> : <p className="ws-cust-soft">{t.dayNone}</p>}
      {mine.length > FEW ? <button type="button" className="ws-cust-all" onClick={() => setWhole(!whole)}>{whole ? t.fewer : fill(t.seeAll, { n: numbered(mine.length) })}</button> : null}
      {did ? <p className="ws-cust-soft ws-cust-did">{fill(t.did, { what: did })}</p> : null}
    </section>
  )
}
