// origin: siso build. What to look at now, why each one is there, whose week is up, and what was looked at lately.
import { ListEnd } from '../base/work-ends.tsx'
import { useMemo, useState, type ReactNode } from 'react'
import { ArrowRight, Check, Eye, Play } from 'lucide-react'
import { Button, Field, Input } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { useHouse, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import { newId } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { PickList, Pop } from '../base/pop.tsx'
import { go, to, when } from '../base/words.ts'
import { startLook } from './acts.ts'
import { isDue, lineOfFocus } from './focus.ts'
import { begunBy, useTitle } from './look.tsx'
import { mayLook } from './may.ts'
import { Due } from './mine.tsx'
import { picksFor, teamOf } from './pick.ts'
import { allStanding, keyIn, keyOf, resultIn } from './score.ts'
import { useCoach } from './use-coach.ts'
import { isSays, put, useT, whySays } from './words.ts'

export function Pile({ nav }: { nav: ReactNode }) {
  const { box, now, beat } = useCoach(), t = useT(), { lang } = useHouse(), people = usePeople(), title = useTitle()
  const { picks, due, done, team, ready } = useMemo(() => ({ picks: picksFor(box, box.me, now), team: teamOf(box, box.me), due: box.all('focus').filter((one) => isDue(box, one, now) && mayLook(box, box.me, one.who)), done: allStanding(box).filter((one) => one.who !== box.me).slice(0, 6), ready: box.all('rubric').some((one) => !one.off) }), [box, now, beat])
  const scores = box.all('score'), first = picks[0], head = <Head title={t.title}>{nav}</Head>
  if (!ready) return <div className="ws-sheet co-page">{head}<Nothing scene="reading-room" title={t.noGood} line={t.noGoodLine}><Button onClick={() => go('coach', 'good')}>{t.toGood}</Button></Nothing></div>
  if (!team.length) return <div className="ws-sheet co-page">{head}<Nothing scene="team-table" title={t.noTeam} line={t.noTeamLine} /></div>
  return <div className="ws-sheet co-page">{head}
    {first ? <section className="co-now"><h2 className="co-figure"><b>{picks.length}</b><span>{t.toLook}</span></h2><p>{t.toLookLine}</p><div className="co-does"><Button size="lg" onClick={() => go('coach', first.key)}><Play aria-hidden="true" />{t.start}</Button><Live /></div></section> : <ListEnd small place="coaching" state={done.length ? 'done' : 'new'} line={done.length ? t.allLooked : t.nothingNow} action={<Live />} />}
    <div className="co-two" data-one={!first || undefined}>
      {first ? <section><ul className="co-rows">{picks.map((one) => { const it = one.agent && resultIn(box, one.agent), unsure = one.agent ? Object.values(one.agent.lines).filter((each) => each.unsure).length : 0, them = called(people.get(one.agent?.judge ?? '')) || '…'; return <li key={one.key}><a href={to('coach', one.key)}><Who person={people.get(one.who)} size={40} /><span><b>{title(one.on, one.who)}</b><small>{whySays(one.why, lang)}{it ? `. ${put(t.agentSaw, { who: them, n: it.right, of: it.of })}${unsure ? `, ${put(t.agentUnsure, { n: unsure })}` : ''}` : ''}</small></span>{begunBy(scores, one.key, box.me) ? <em>{t.notDone}</em> : null}<ArrowRight aria-hidden="true" /></a></li> })}</ul></section> : null}
      <div>
        {due.length ? <section><h3>{t.weekUp}</h3><ul className="co-rows">{due.map((one) => <li key={one.id}><Who person={people.get(one.who)} size={40} /><span><b><a href={to('coach', 'who', one.who)}>{people.get(one.who)?.name}</a></b><small>{lineOfFocus(box, one)?.words}</small></span><Due id={one.id} /></li>)}</ul></section> : null}
        {done.length ? <section><h3>{t.lastLooks}</h3><ul className="co-rows">{done.map((one) => <li key={one.id}><a href={to('coach', keyIn(one))}><Check className="co-tick" aria-hidden="true" /><span><b>{title(one.on, one.who)}</b><small>{isSays(t, resultIn(box, one).is)}, {when(one.done!)}</small></span><ArrowRight aria-hidden="true" /></a></li>)}</ul></section> : null}
      </div>
    </div>
  </div>
}
/** Something seen with one's own eyes, that nobody wrote down. */
function Live() {
  const { box } = useCoach(), t = useT(), [who, setWho] = useState<string>(), [name, setName] = useState(''), people = usePeople(), team = teamOf(box, box.me)
  const begin = () => { if (!who || !name.trim()) return; const on = { of: 'seen' as const, id: newId(), name: name.trim() }, one = startLook(box, on, who); if (!one) return; box.put('score', one); go('coach', keyOf(on, who)) }
  return <Pop align="end" label={t.seenLive} onOpen={() => { setWho(undefined); setName('') }} trigger={<Button size="lg" variant="secondary"><Eye aria-hidden="true" />{t.seenLive}</Button>}>
    {who ? <form className="co-live" onSubmit={(event) => { event.preventDefault(); begin() }}><p><Who person={people.get(who)} size={28} /><b>{people.get(who)?.name}</b></p><Field label={t.whatWasIt}>{(props) => <Input {...props} autoFocus value={name} maxLength={80} placeholder={t.whatHint} onChange={(event) => setName(event.target.value)} />}</Field><Button type="submit" disabled={!name.trim()}>{t.begin}</Button></form>
      : <><p className="co-pop">{t.seenLiveLine}</p><PickList label={t.whoWasIt} placeholder={t.whoWasIt} items={team.map((one) => ({ id: one.id, label: one.name, line: one.role, mark: <Who person={one} size={24} /> }))} onPick={setWho} /></>}
  </Pop>
}
