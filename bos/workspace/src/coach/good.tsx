// origin: siso build. What good looks like: the lists we look with, ready ones to begin with, and the page where the lines of one are written. A line two people read in two ways says so here.
import { useMemo, useState, type ReactNode } from 'react'
import { ArrowDown, ArrowRight, ArrowUp, Hand, MessageCircle, Mic, Phone, Plus, ShoppingBag, Trash2 } from 'lucide-react'
import { Button, Field, Input, SegmentedControl, Switch, useToast } from '@siso-blocks/bos/ui'
import { useHouse } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { newId, type Rubric, type RubricLine } from '../base/model.ts'
import { NotHere, Nothing } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { Head } from '../base/parts.tsx'
import { go, to } from '../base/words.ts'
import { keepLines } from './acts.ts'
import { leadsHere } from './may.ts'
import { FITS_ALL, readyName, readyOne } from './ready.ts'
import { unclearIn } from './score.ts'
import { useCoach } from './use-coach.ts'
import { fitSays, put, useT } from './words.ts'

export function Good({ nav }: { nav: ReactNode }) {
  const { box, beat } = useCoach(), t = useT(), { lang } = useHouse(), lead = leadsHere(box, box.me), all = useMemo(() => [...box.all('rubric')].sort((a, z) => Number(!!a.off) - Number(!!z.off) || a.at - z.at), [box, beat]), had = new Set(all.map((one) => one.fit)), ready = FITS_ALL.filter((fit) => !had.has(fit))
  const make = (rubric: Rubric) => { box.put('rubric', rubric); go('coach', 'good', rubric.id) }
  return <div className="ws-sheet co-page"><Head title={t.title}>{nav}{lead ? <Do icon={<Plus aria-hidden="true" />} label={t.makeOwn} onClick={() => make({ ...readyOne('talk', lang, box.me, Date.now()), name: t.makeOwn })} /> : null}</Head>
    {all.length ? <ul className="co-rows co-goods">{all.map((one) => { const unclear = unclearIn(box, one).length; return <li key={one.id} data-off={one.off || undefined}><a href={to('coach', 'good', one.id)}><Fit fit={one.fit} /><span><b>{one.name}</b><small>{one.name === fitSays(one.fit, lang) ? '' : `${fitSays(one.fit, lang)}, `}{put(t.lines, { n: one.lines.length })}</small></span>{one.off ? <small>{t.off}</small> : unclear ? <em data-warn="">{unclear === 1 ? t.unclearOne : put(t.unclearN, { n: unclear })}</em> : null}<ArrowRight aria-hidden="true" /></a></li> })}</ul> : <Nothing scene="reading-room" title={t.noGood} line={lead ? t.noGoodLine : t.cannot} under />}
    {lead && ready.length ? <section><h3>{t.addReady}</h3><ul className="co-rows co-goods">{ready.map((fit) => <li key={fit}><Fit fit={fit} /><span><b>{readyName(fit, lang)}</b><small>{readyOne(fit, lang, '', 0, fit).lines.slice(0, 2).map((one) => one.words).join('. ')}…</small></span><Button variant="secondary" size="sm" onClick={() => make(readyOne(fit, lang, box.me, Date.now()))}>{t.use}</Button></li>)}</ul></section> : null}
  </div>
}
const SIGN = { talk: MessageCircle, call: Phone, sale: ShoppingBag, show: Mic, guest: Hand }
const Fit = ({ fit }: { fit: Rubric['fit'] }) => { const Sign = SIGN[fit]; return <span className="co-kindof" aria-hidden="true"><Sign /></span> }

export function GoodPage({ id }: { id?: string }) {
  const { box } = useCoach(), one = id ? box.one('rubric', id) : undefined, t = useT(), lead = leadsHere(box, box.me)
  return <Opened open={!!id} onClose={() => go('coach', 'good')} title={one?.name ?? t.gone} description={one ? put(t.version, { n: one.version }) : undefined} aside={one && lead ? <Button variant="ghost" size="sm" onClick={() => box.patch('rubric', one.id, { off: one.off ? undefined : true })}>{one.off ? t.turnOn : t.turnOff}</Button> : undefined}>
    {!id ? null : one ? lead ? <Lines key={`${one.id} ${one.version}`} one={one} /> : <><p className="co-soft">{t.cannot}</p><ol className="co-read">{one.lines.map((line) => <li key={line.id}>{line.words}</li>)}</ol></> : <NotHere bare title={t.gone} line={t.goneLine} onBack={() => go('coach', 'good')} backLabel={t.title} />}
  </Opened>
}
function Lines({ one }: { one: Rubric }) {
  const { box } = useCoach(), t = useT(), { toast } = useToast(), [name, setName] = useState(one.name), [lines, setLines] = useState<RubricLine[]>(one.lines), unclear = new Map(unclearIn(box, one).map((each) => [each.line.id, each]))
  const set = (id: string, part: Partial<RubricLine>) => setLines((all) => all.map((each) => (each.id === id ? { ...each, ...part } : each))), move = (n: number, by: number) => setLines((all) => { const next = [...all], [out] = next.splice(n, 1); next.splice(n + by, 0, out!); return next })
  const sound = !!name.trim() && lines.length > 0 && lines.length <= 12 && lines.every((each) => each.words.trim() && each.miss.trim()), fresh = name !== one.name || JSON.stringify(lines) !== JSON.stringify(one.lines)
  return <form className="co-edit" onSubmit={(event) => { event.preventDefault(); if (!sound) return; keepLines(box, one, name.trim(), lines.map((each) => ({ ...each, words: each.words.trim(), miss: each.miss.trim() }))); toast({ type: 'success', title: t.saved }) }}>
    <Field label={t.name}>{(props) => <Input {...props} value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />}</Field>
    <ol>{lines.map((line, n) => { const twice = unclear.get(line.id); return <li key={line.id}>
      <i className="co-n">{n + 1}</i>
      <div>
        <Field label={t.lineIs}>{(props) => <Input {...props} value={line.words} maxLength={140} onChange={(event) => set(line.id, { words: event.target.value })} />}</Field>
        {twice ? <p className="co-unclear">{put(t.twoWays, { n: twice.differs, ofTimes: twice.of })}</p> : null}
        <Field label={t.lineMiss}>{(props) => <Input {...props} value={line.miss} maxLength={220} onChange={(event) => set(line.id, { miss: event.target.value })} />}</Field>
        <div className="co-worth"><SegmentedControl label={t.worth} value={String(line.worth)} onValueChange={(value) => set(line.id, { worth: Number(value) })} options={[{ value: '1', label: t.worth1 }, { value: '2', label: t.worth2 }, { value: '3', label: t.worth3 }]} />
          <Switch checked={!!line.fails} label={t.fails} onCheckedChange={(on) => set(line.id, { fails: on ? true : undefined })} />
          <span><button type="button" className="co-press" aria-label={t.up} disabled={!n} onClick={() => move(n, -1)}><ArrowUp aria-hidden="true" /></button><button type="button" className="co-press" aria-label={t.down} disabled={n === lines.length - 1} onClick={() => move(n, 1)}><ArrowDown aria-hidden="true" /></button><button type="button" className="co-press" aria-label={t.takeOut} disabled={lines.length < 2} onClick={() => setLines((all) => all.filter((each) => each.id !== line.id))}><Trash2 aria-hidden="true" /></button></span></div>
      </div></li> })}</ol>
    {lines.length < 12 ? <button type="button" className="ws-quiet" onClick={() => setLines((all) => [...all, { id: newId(), words: '', worth: 2, miss: '' }])}><Plus aria-hidden="true" />{t.addLine}</button> : null}
    <footer className="ds-foot co-edit-foot" data-stick=""><Button type="submit" disabled={!sound || !fresh}>{t.save}</Button><small>{sound ? t.versionNote : t.wrongLines}</small></footer>
    {one.before?.length ? <details className="co-before"><summary>{t.before}</summary>{[...one.before].reverse().map((each) => <section key={each.version}><h3>{put(t.version, { n: each.version })}</h3><ol className="co-read">{each.lines.map((line) => <li key={line.id}>{line.words}</li>)}</ol></section>)}</details> : null}
  </form>
}
