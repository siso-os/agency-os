// origin: siso build. Safety: somebody comes when called, and nothing private gets out. care, care/case/<id>, care/private, care/set.
import { ArrowRight, CircleHelp, Eye, PencilLine, Send } from 'lucide-react'
import { useState } from 'react'
import { Button, Field, Textarea } from '@siso-blocks/bos/ui'
import { Drawer } from '@siso-blocks/bos/desk'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Incident } from '../base/model.ts'
import { Head } from '../base/parts.tsx'
import { PickList, Pop } from '../base/pop.tsx'
import { go, to, when } from '../base/words.ts'
import { works } from '../base/line.ts'
import { stateOf, writeDown } from './acts.ts'
import { CasePage } from './case.tsx'
import { HelpButton } from './help.tsx'
import { careOn } from './last.ts'
import { Private } from './private.tsx'
import { SetUp } from './set.tsx'
import { useHelp } from './use-help.ts'
import { forLong, put, useT } from './words.ts'
import './care.css'

export default function Care({ path: [tab, id] }: { path: string[] }) {
  const t = useT(), here = tab === 'private' || tab === 'set' ? tab : 'now', [writes, setWrites] = useState(false)
  const nav = <nav className="ws-two" aria-label={t.title}>{(['now', 'private', 'set'] as const).map((one) => <a key={one} href={to('care', one === 'now' ? undefined : one)} aria-current={here === one ? 'page' : undefined}>{t[one]}</a>)}</nav>
  return <>
    <div className="ws-sheet ca-page"><Head title={t.title}>{nav}</Head>{here === 'private' ? <Private /> : here === 'set' ? <SetUp /> : <Now onWrite={() => setWrites(true)} />}</div>
    <CasePage id={tab === 'case' ? id : undefined} />
    <Record open={writes} onClose={() => setWrites(false)} />
  </>
}

function Now({ onWrite }: { onWrite: () => void }) {
  const t = useT(), house = useHouse(), me = useMe(), all = useAll('incident'), { now } = useHelp(), on = careOn(house)
  const own = all.find((one) => one.who === me.id && one.how === 'button' && !one.closed && !one.drill), open = all.filter((one) => !one.closed && one.id !== own?.id).sort((a, z) => a.at - z.at), shut = all.filter((one) => one.closed).sort((a, z) => z.at - a.at), last = shut.find((one) => !one.drill)
  return (
    <div className="ca-cols">
      <div className="ca-main">
        <header className="ca-top"><h2 data-open={open.some((one) => !one.drill) || undefined}>{open.length ? <><b>{open.length}</b><span>{t.open}</span></> : t.calm}</h2><p>{open.length ? put(t.first, { time: forLong(now - open[0]!.at, house.lang) }) : last ? put(t.last, { when: when(last.at) }) : t.never}</p></header>
        {open.length ? <section><h3>{t.cases}</h3><ul className="ca-rows">{open.map((one) => <Line key={one.id} one={one} now={now} />)}</ul></section> : null}
        {shut.length ? <section><h3>{t.before}</h3><ul className="ca-rows">{shut.slice(0, 12).map((one) => <Line key={one.id} one={one} now={now} />)}</ul></section> : null}
        {works(me) ? <Button variant="outline" onClick={onWrite}><PencilLine aria-hidden="true" />{t.record}</Button> : null}
      </div>
      <aside className="ca-side">
        <HelpButton wide />
        <section><h3>{t.self}</h3><ul className="ca-notes">{on ? <><li><Send aria-hidden="true" />{t.selfOut}</li><li><Eye aria-hidden="true" />{t.selfIn}</li></> : <li><CircleHelp aria-hidden="true" />{t.selfOff}</li>}</ul></section>
        <section><h3>{t.unknown}</h3><ul className="ca-notes"><li><CircleHelp aria-hidden="true" />{t.unknownLine}</li></ul></section>
      </aside>
    </div>
  )
}
function Line({ one, now }: { one: Incident; now: number }) {
  const t = useT(), { lang } = useHouse(), people = usePeople(), { is, step } = stateOf(one), who = people.get(one.who), by = called(people.get(step?.by ?? ''))
  const what = one.how === 'signs' ? t.inTalk : one.how === 'button' ? t.pressed : one.steps[0]?.words || t.wrote
  return <li><a href={to('care', 'case', one.id)}><Who person={who} size={40} /><span><b>{who?.name}{one.drill ? <em>{t.isDrill}</em> : null}</b><small>{is === 'closed' ? step?.words : what}</small></span>
    <span className="ca-when"><b data-late={is === 'calling' && !one.drill ? '' : undefined}>{is === 'closed' ? when(one.at) : is === 'calling' ? t.nobodyYet : put(is === 'coming' ? t.coming : is === 'there' ? t.isThere : t.seen, { name: by })}</b>{is === 'closed' ? null : <small>{forLong(now - one.at, lang)}</small>}</span><ArrowRight aria-hidden="true" /></a></li>
}

function Record({ open, onClose }: { open: boolean; onClose: () => void }) { const t = useT(); return <Drawer open={open} onClose={onClose} title={t.record} description={t.recordLine} closeLabel={t.close}>{open ? <Write onDone={onClose} /> : null}</Drawer> }
function Write({ onDone }: { onDone: () => void }) {
  const box = useBox(), t = useT(), people = usePeople(), [who, setWho] = useState(box.me), [words, setWords] = useState('')
  return <form className="ca-form" onSubmit={(event) => { event.preventDefault(); if (!words.trim()) return; const one = writeDown(box, who, words.trim()); onDone(); go('care', 'case', one.id) }}>
    <div><h3>{t.recordWho}</h3><Pop label={t.recordWho} trigger={<button type="button" className="ca-who"><Who person={people.get(who)} size={28} />{people.get(who)?.name}</button>}>{(close) => <PickList label={t.recordWho} chosen={[who]} items={[...people.values()].filter(works).map((one) => ({ id: one.id, label: one.name, line: one.role, mark: <Who person={one} size={26} /> }))} onPick={(id) => { setWho(id); close() }} />}</Pop></div>
    <Field label={t.recordWhat}>{(props) => <Textarea {...props} rows={5} autoFocus value={words} onChange={(event) => setWords(event.target.value)} />}</Field>
    <footer className="ds-foot" data-stick=""><Button type="submit" disabled={!words.trim()}>{t.save}</Button></footer>
  </form>
}
