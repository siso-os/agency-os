// origin: siso build, on a partner's rules (ways.ts). How things are done here: what you still have to read, a page for each thing, by team; and for whoever writes them,
// the changes that wait. The address says where one is: ways, ways/change/<doc>, ways/see/<change>.
import { Suspense, useState } from 'react'
import { Compass, Plus } from 'lucide-react'
import { Button, SkeletonText } from '@siso-blocks/bos/ui'
import { Drawer } from '@siso-blocks/bos/desk'
import { useAll, useBox, useMe } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { late } from '../base/late.ts'
import { Top } from '../base/list.tsx'
import { Marked } from '../base/marked.tsx'
import { Head } from '../base/parts.tsx'
import { Who } from '../agents/face.tsx'
import { fill } from '../profit/say.ts'
import { useTourActions } from '../tour/ask.ts'
import { Add } from './add.tsx'
import { useLearn } from './learn-say.ts'
import { CourseRow } from './learn-row.tsx'
import { DraftRow, GuideRow, Mark, Row, Stand } from './rows.tsx'
import { useT } from './say.ts'
import { See } from './see.tsx'
import { useMayAdd, useWaysRedirect } from './use.ts'
import { useAsk } from './ask-say.ts'
import { forThem, isAnswer, isDraft, mayWrite, readingOf, waysOf } from './ways.ts'
import '../base/frame.css'
import '../buying/buying.css'
import './ways.css'

const Change = late(() => import('./change.tsx')), Learn = late(() => import('./learn.tsx'))
export default function Ways({ path: [what, id, at] }: { path: string[] }) {
  useWaysRedirect(what)
  if (what === 'change' && id) return <Suspense fallback={<div className="ws-sheet"><SkeletonText lines={6} /></div>}><Change key={id} id={id} /></Suspense>
  if (what === 'course' && id) return <Suspense fallback={<div className="ws-sheet"><SkeletonText lines={6} /></div>}><Learn key={id} id={id} at={at} /></Suspense>
  if (what === 'see' && id) return <See key={id} id={id} />
  return <All />
}
function All() {
  const tour = useTourActions()
  const box = useBox(), t = useT(), w = useAsk(), l = useLearn(), me = useMe(), may = useMayAdd(), docs = useAll('doc'), amends = useAll('amend'), people = new Map(useAll('person').map((one) => [one.id, one])), [adds, setAdds] = useState(false)
  const every = waysOf(docs), answers = every.filter((one) => isAnswer(one) && !isDraft(one)).sort((a, z) => a.order - z.order), courses = every.filter((one) => one.course && (!isDraft(one) || one.only!.includes(me.id))).sort((a, z) => a.order - z.order), out = every.filter((one) => !isDraft(one) && !isAnswer(one) && !one.course).sort((a, z) => a.order - z.order), drafts = every.filter((one) => isDraft(one) && !one.course && one.only!.includes(me.id)), mine = out.filter((one) => forThem(one, me)), read = mine.filter((one) => readingOf(one, me.id) === 'read').length
  const asked = amends.filter((one) => { const doc = one.state === 'open' && one.by !== me.id ? box.one('doc', one.doc) : undefined; return doc && mayWrite(box, me, doc) }), own = amends.filter((one) => one.by === me.id && one.state !== 'back').sort((a, z) => z.at - a.at).slice(0, 5)
  const teams = [...new Set(out.map((one) => one.way ?? ''))].sort((a, z) => Number(!!a) - Number(!!z) || Number(z === me.team) - Number(a === me.team) || a.localeCompare(z)), add = may ? <Do icon={<Plus aria-hidden="true" />} label={t.add} onClick={() => setAdds(true)} /> : null
  return (
    <div className="ws-sheet ws-work wy-page">
      <Head title={t.title}>{every.length ? add : null}</Head>
      {every.length ? <div className="wy-all">
        {mine.length ? <Top figure={fill(t.of, { n: read, m: mine.length })} says={read === mine.length ? t.allRead : t.youRead} /> : null}
        {asked.length ? <section><h2>{t.waiting}</h2><ul className="wy-rows">{asked.map((one) => <Row key={one.id} href={['ways', 'see', one.id]} mark={<Who person={people.get(one.by)} size={40} />} top={box.one('doc', one.doc)?.title || t.untitled} under={[people.get(one.by)?.name, one.note].filter(Boolean).join(': ')} />)}</ul></section> : null}
        {drafts.length ? <section><h2>{t.drafts}</h2><ul className="wy-rows">{drafts.map((one) => <DraftRow key={one.id} doc={one} />)}</ul></section> : null}
        {courses.length ? <section><h2>{l.all}</h2><ul className="wy-rows">{courses.map((one) => <CourseRow key={one.id} doc={one} />)}</ul></section> : null}
        {teams.map((team) => <section key={team || '*'}><h2>{team || t.everybody}</h2><ul className="wy-rows">{out.filter((one) => (one.way ?? '') === team).map((one) => <GuideRow key={one.id} doc={one} />)}</ul></section>)}
        {answers.length ? <section><h2>{w.all}</h2><ul className="wy-rows">{answers.map((one) => <Row key={one.id} href={['docs', one.id]} mark={<Mark doc={one} />} top={one.title || t.untitled} under={one.asked?.[0]} />)}</ul></section> : null}
        {own.length ? <section><h2>{t.mine}</h2><ul className="wy-rows">{own.map((one) => <Row key={one.id} href={one.state === 'draft' ? ['ways', 'change', one.doc] : ['ways', 'see', one.id]} mark={<Who person={me} size={40} />} top={one.title || t.untitled} under={one.state === 'no' ? one.said?.why : one.note} end={<Stand is={one.state} />} />)}</ul></section> : null}
      </div> : <div className="ws-nothing" data-under=""><Marked id="ways" icon={null} size={76} /><h2>{t.none}</h2><p>{may ? t.noneLine : `${t.noneLine} ${t.noneOther}`}</p>{may ? <div><Button size="sm" onClick={() => setAdds(true)}>{t.add}</Button></div> : null}</div>}
      {tour.map(action => <p key={action.label} className="wy-round" data-alone={!every.length || undefined}><button type="button" className="ws-quiet" onClick={action.run}><Compass aria-hidden="true" />{action.label}</button></p>)}
      <Drawer open={adds} onClose={() => setAdds(false)} title={t.add} closeLabel={t.close}>{adds ? <Add onDone={() => setAdds(false)} /> : null}</Drawer>
    </div>
  )
}
