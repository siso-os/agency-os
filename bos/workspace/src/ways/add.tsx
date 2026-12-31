// origin: a partner's loader, given a page. Ready guides to take, a page that is there already, or an empty one: each is a draft first, and nobody else sees it.
import { Plus } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import { PickList, Pop } from '../base/pop.tsx'
import { go } from '../base/words.ts'
import { makeDoc, shown } from '../docs/pages.ts'
import { answersLeft, putOut, takeAnswers, takeReady } from './acts.ts'
import { useAsk } from './ask-say.ts'
import { IN_APP } from './ready-app.ts'
import { GUIDES, readyIn } from './ready.ts'
import { fill } from '../profit/say.ts'
import { makeCourse } from './learn.ts'
import { useLearn } from './learn-say.ts'
import { useT } from './say.ts'
import { mayWrite, takes } from './ways.ts'

export function Add({ onDone }: { onDone: () => void }) {
  const box = useBox(), t = useT(), w = useAsk(), l = useLearn(), { toast } = useToast(), lang = useHouse().lang ?? 'en', docs = useAll('doc'), me = box.one('person', box.me); useAll('amend')
  const pages = shown(docs).filter((one) => one.way === undefined && one.title && mayWrite(box, me, one))
  const inApp = IN_APP.map((one) => ({ ...readyIn(one, lang), icon: one.icon })), left = answersLeft(box, inApp).length
  return (
    <div className="wy-add">
      {left ? <section><h3>{w.all}</h3><div className="wa-all"><p>{fill(w.allLine, { n: left })}</p><Button size="sm" onClick={() => { toast({ type: 'success', title: fill(w.added, { n: takeAnswers(box, inApp, w.all) }) }); onDone() }}>{w.take}</Button></div></section> : null}
      <section><h3>{l.make}</h3><div className="wa-all"><p>{l.makeLine}</p><Button size="sm" variant="secondary" onClick={() => { const doc = makeCourse(box, ''); onDone(); go('ways', 'course', doc.id, 'set') }}>{l.make}</Button></div></section>
      <section><h3>{t.ready}</h3><p>{t.readyLine}</p><ul>{GUIDES.map((one) => { const ready = readyIn(one, lang), { is } = takes(box, ready), can = is === 'new' || is === 'anew' || is === 'amend'; return <li key={one.id}><Glyph icon={one.icon} size={18} tile /><span><b>{ready.title}</b>{t[`t_${is}`] ? <small>{t[`t_${is}`]}</small> : null}</span>{can ? <Button size="sm" variant="secondary" onClick={() => { if (takeReady(box, ready, one.icon, t.newer) === 'amend') toast({ type: 'success', title: t.became }) }}>{t.take}</Button> : null}</li> })}</ul></section>
      <section><h3>{t.own}</h3><div className="wy-own">
        <Button variant="secondary" onClick={() => { const doc = makeDoc(box, { way: '', only: [box.me] }); onDone(); go('docs', doc.id) }}><Plus aria-hidden="true" />{t.ownLine}</Button>
        {pages.length ? <Pop label={t.have_} trigger={<Button variant="secondary">{t.have_}</Button>}>{(close) => <PickList label={t.have_} placeholder={t.find} items={pages.map((one) => ({ id: one.id, label: one.title, mark: <Glyph icon={one.icon} size={16} /> }))} onPick={(id) => { const doc = box.one('doc', id); if (doc) { putOut(box, doc, '', t.asks); toast({ type: 'success', title: t.kept }) } close(); onDone() }} />}</Pop> : null}
      </div></section>
    </div>
  )
}
