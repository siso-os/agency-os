// origin: siso build. Hiring: who waits for a word, the jobs that are open, and everybody who applied. The address says where one is: hiring, hiring/set, hiring/new,
// hiring/<job>, hiring/<job>/job, hiring/<job>/add, hiring/who/<somebody>.
import { useState } from 'react'
import { Check, Copy, ExternalLink, Plus, Trash2, UserPlus } from 'lucide-react'
import { Face } from '@siso-blocks/bos'
import { MoreMenu } from '@siso-blocks/bos/desk'
import { Button, Field, Input, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { Do, DoLink } from '../base/do.tsx'
import { Fill } from '../base/fill.tsx'
import { isOwner } from '../base/line.ts'
import { PageTabs, Top, type Part } from '../base/list.tsx'
import { fill } from '../base/money-say.ts'
import { Nothing } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { Head } from '../base/parts.tsx'
import { exact, TypedText } from '../base/type-over.tsx'
import { go, to } from '../base/words.ts'
import { useCopied } from '../doors/use-window.ts'
import { dayKey } from '../fields/values.ts'
import { useSending } from '../send/use-sending.ts'
import { newOpening } from './acts.ts'
import { AddWho, Applied } from './hopeful.tsx'
import type { Hopeful, Opening } from './kinds.ts'
import { hiringNow, isGoing, JOBS, keepsFor, looksAfter, mayHire, openNow, paySays, say, WORK_SAID } from './jobs.ts'
import { About, Way } from './opening.tsx'
import { useHireT } from './words.ts'
import './hiring.css'

export default function Hiring({ path }: { path: string[] }) {
  const t = useHireT(), box = useBox(), { lang } = useHouse(), me = useMe(), { toast } = useToast(), openings = useAll('opening'), hopefuls = useAll('hopeful'), people = useAll('person'), live = !!box.source.rules, now = Date.now(), { now: sending } = useSending(), mails = !!sending?.ways.find((one) => one.id === 'email')?.joined && sending.rules.on.email === true
  const key = path.join('/'), opens = path[0] && path[0] !== 'set' ? path : undefined, [kept, setKept] = useState({ key, path: opens }); void people
  if (opens && kept.key !== key) setKept({ key, path: opens })
  const [first, second] = kept.path ?? [], who = first === 'who' ? box.one('hopeful', second) : undefined, opening = box.one('opening', who ? who.opening : first), may = mayHire(box, me), mine = looksAfter(me, opening)
  const mineToo = openings.filter((one) => looksAfter(me, one)), { going, fresh, late, waits, days } = hiringNow(mineToo, hopefuls, now), open = openNow(box, dayKey(now))
  const parts: Part[] = [{ id: 'new', sum: fresh, shown: exact(fresh), says: fill(t.fresh, { n: '' }).trim(), tone: 'action' }, { id: 'going', sum: going.length - fresh, shown: exact(going.length - fresh), says: fill(t.going, { n: '' }).trim(), tone: 'ok' }]
  const running = openings.filter((one) => !one.shut).sort((a, z) => Number(z.on) - Number(a.on) || z.at - a.at), over = openings.filter((one) => one.shut).sort((a, z) => z.shut! - a.shut!), add = opening && mine && !opening.shut ? <Do icon={<UserPlus aria-hidden="true" />} label={t.addWho} onClick={() => go('hiring', opening.id, 'add')} /> : null
  const drop = () => { box.drop('opening', opening!.id); go('hiring'); toast({ type: 'success', title: t.dropped, action: { label: t.back, onClick: () => { box.undo() } } }) }, own = opening ? hopefuls.filter((one) => one.opening === opening.id) : [], tab = second === 'job' || !mine ? 'job' : 'people'
  return (
    <div className="ws-sheet ws-work hr">
      <Head title={t.title}>
        {live && open.length ? <DoLink data-quiet="" icon={<ExternalLink aria-hidden="true" />} label={t.see} href={`${JOBS}/`} target="_blank" rel="noreferrer" /> : null}
        {may ? <Do icon={<Plus aria-hidden="true" />} label={t.add} onClick={() => go('hiring', 'new')} /> : null}
      </Head>
      {openings.length && isOwner(me) ? <PageTabs label={t.title} at={path[0] === 'set' ? 'set' : 'jobs'} all={[{ id: 'jobs', label: t.jobs, href: to('hiring') }, { id: 'set', label: t.set, href: to('hiring', 'set') }]} /> : null}
      {path[0] === 'set' ? <Settings live={live} /> : !openings.length ? <Nothing card="birds-name-cards" under scene="team-table" title={t.empty} line={t.emptyLine}>{may ? <Button onClick={() => go('hiring', 'new')}>{t.begin}</Button> : null}</Nothing> : <div className="hr-page">
        {mineToo.length ? <Top figure={exact(waits)} says={waits ? fill(t.waits, { n: waits }).replace(/^\S+ /, '') : t.nobody} parts={going.length ? parts : []} line={[open.length ? fill(t.openN, { n: open.length }) : t.noneOpen, late ? fill(t.late, { n: late }) : '', days === undefined ? '' : fill(t.took, { n: days })].filter(Boolean).join(' · ')} /> : null}
        <Rows all={running} hopefuls={hopefuls} lang={lang} />
        {over.length ? <details className="hr-done"><summary>{t.over} <small>{exact(over.length)}</small></summary><Rows all={over} hopefuls={hopefuls} lang={lang} /></details> : null}
      </div>}
      <Opened open={!!opens} wide={!!who || tab === 'people'} onClose={() => (who ? go('hiring', who.opening) : second === 'add' ? go('hiring', first!) : go('hiring'))} title={first === 'new' ? t.add : who ? who.name : opening?.title ?? t.title} description={who && opening ? opening.title : undefined}
        aside={!who && opening && second !== 'add' ? <>{tab === 'people' ? add : null}{mine && !own.length ? <MoreMenu label={opening.title} items={[{ id: 'drop', label: t.drop, icon: <Trash2 />, onSelect: drop }]} /> : null}</> : null}>
        {first === 'new' ? <Fresh /> : who && opening ? <Applied key={who.id} one={who} opening={opening} mails={mails} /> : !opening ? <Nothing under scene="evening-close" title={t.gone} line={t.goneLine} /> : second === 'add' && mine ? <AddWho opening={opening} onDone={(id) => go('hiring', 'who', id)} /> : <>
          {mine ? <PageTabs label={opening.title} at={tab} all={[{ id: 'people', label: own.some(isGoing) ? `${t.people} ${exact(own.filter(isGoing).length)}` : t.people, href: to('hiring', opening.id) }, { id: 'job', label: t.about, href: to('hiring', opening.id, 'job') }]} /> : null}
          {tab === 'people' ? <Way opening={opening} all={own} /> : <About key={opening.id} opening={opening} live={live} />}
        </>}
      </Opened>
    </div>
  )
}

function Rows({ all, hopefuls, lang }: { all: Opening[]; hopefuls: Hopeful[]; lang: 'en' | 'vi' }) {
  const t = useHireT(), box = useBox(), { currency } = useHouse()
  return <ul className="hr-rows">{all.map((one) => {
    const own = hopefuls.filter((each) => each.opening === one.id), going = own.filter(isGoing), fresh = going.filter((each) => each.step === one.steps[0]?.id).length, took = own.filter((each) => each.end?.is === 'yes').length, lead = box.one('person', one.lead)
    return <li key={one.id}><a href={to('hiring', one.id)}><span><b>{one.title}</b><small>{[say(WORK_SAID[one.work], lang), one.where, paySays(one.pay, currency, lang), lead?.name].filter(Boolean).join(' · ')}</small></span>
      <span className="hr-counts">{going.length ? <i aria-hidden="true">{going.slice(0, 4).map((each) => <Face key={each.id} name={each.name} size={28} />)}</i> : null}{fresh ? <em>{fill(t.newN, { n: fresh })}</em> : null}{going.length - fresh ? <small>{fill(t.wayN, { n: going.length - fresh })}</small> : null}{took ? <small>{fill(t.tookN, { n: took })}</small> : null}{own.length ? null : <small>{t.none}</small>}</span><small data-on={one.on || undefined}>{one.shut ? t.closed : one.on ? t.onWeb : t.notYet}</small></a></li>
  })}</ul>
}
function Fresh() {
  const t = useHireT(), box = useBox(), { lang } = useHouse(), [title, setTitle] = useState('')
  return <form className="hr-new" onSubmit={(event) => { event.preventDefault(); if (title.trim()) go('hiring', newOpening(box, title, lang).id, 'job') }}><Field label={t.what}>{(control) => <Input {...control} autoFocus value={title} maxLength={120} placeholder={t.whatHint} onChange={(event) => setTitle(event.target.value)} />}</Field><Button type="submit" disabled={!title.trim()}>{t.make}</Button></form>
}
function Settings({ live }: { live: boolean }) {
  const t = useHireT(), box = useBox(), house = useHouse(), { lang, hiring } = house, me = useMe(), address = `${typeof location === 'undefined' ? '' : location.origin}${JOBS}/`, [did, copy] = useCopied(address), put = (part: NonNullable<typeof hiring>) => box.patch('house', 'house', { hiring: { ...hiring, ...part } })
  return (
    <div className="hr-set" inert={!isOwner(me)}>
      <div className="hr-row"><span><b>{t.page}</b><small>{live ? address : t.needs}</small></span>{live ? <Button size="sm" variant="outline" onClick={() => void copy()}>{did ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}{did ? t.copied : t.copy}</Button> : null}</div>
      <div className="hr-row"><span><b>{t.head}</b><TypedText cell bare wide label={t.head} holder={t.headHint} value={hiring?.line?.[lang] ?? ''} onSave={(words) => put({ line: { ...hiring?.line, [lang]: words.slice(0, 160) } })} /></span></div>
      <div className="hr-row"><span><b>{t.keep}</b><small>{t.keepLine}</small></span><Fill label={t.keep} said={fill(t.months, { n: keepsFor(house) })} items={[1, 3, 6, 12, 24].map((n) => ({ id: String(n), label: fill(t.months, { n }) }))} chosen={[String(keepsFor(house))]} onPick={(id) => put({ keep: Number(id) })} /></div>
      <div className="hr-row"><span><b>{t.noAgent}</b><small>{t.noAgentLine}</small></span></div>
    </div>
  )
}
