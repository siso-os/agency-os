// origin: siso build. How work goes, written down once: the ways there are, those to start from, and one of them as a list of steps typed straight on the page.
import { useState, type ReactNode } from 'react'
import { ArrowDown, ArrowLeft, ArrowUp, ChevronRight, Ellipsis, Plus, Trash2, UserRound, X } from 'lucide-react'
import { Button, formatNumber, Select, Switch } from '@siso-blocks/bos/ui'
import { lineIn, stepsOf } from '../checks/ready.ts'
import { useAll, useBox, useHouse, useMe, useOne } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import { newId, type Flow, type FlowStep } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { EditName, Faces, Head, PickIcon } from '../base/parts.tsx'
import { PickList, Pop, type Pickable } from '../base/pop.tsx'
import { count, go, to } from '../base/words.ts'
import { Who } from '../agents/face.tsx'
import { isOwner, works } from '../base/line.ts'
import { flowsOf, makeFlow, newStep } from './acts.ts'
import { BeginForm } from './flow.tsx'
import { READY, readyFlow } from './ready.ts'
import { approvalRole } from './validation.ts'
import { mayOpen, standOf } from './run.ts'
import { longSays, useT, whoSays } from './say.ts'

export function WayList({ whole }: { whole?: boolean }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), flows = flowsOf(box), cases = useAll('case'), had = new Set(flows.map((one) => one.name)), left = READY.filter((one) => !had.has(one[lang][0]))
  useAll('flow')
  return (
    <section className="fl-ways"><h2>{t.ways}</h2>
      {flows.length ? <ul className="fl-rows">{flows.map((one) => { const n = cases.filter((each) => each.flow === one.id && standOf(each).state === 'on').length; return <li key={one.id}><a href={to('flow', 'way', one.id)}><Glyph icon={one.icon} size={20} tile /><span><b>{one.name}</b><small>{one.line || one.steps.map((step) => step.words).join(', ')}</small></span><span className="fl-quiet">{n ? `${formatNumber(n)} ${t.open}` : count(one.steps.length, t.steps.split('|').reverse().join('|'))}</span><ChevronRight aria-hidden="true" /></a></li> })}</ul> : null}
      {whole || !flows.length ? <><p className="fl-quiet">{t.wayLine}</p><ul className="fl-rows fl-ready">{left.map((one) => <li key={one.id}><button type="button" onClick={() => go('flow', 'way', makeFlow(box, readyFlow(one, lang)).id)}><Glyph icon={one.icon} size={20} tile /><span><b>{one[lang][0]}</b><small>{one[lang][1]}</small></span><Plus aria-hidden="true" /></button></li>)}
        <li><button type="button" onClick={() => go('flow', 'way', makeFlow(box, { steps: [newStep()] }).id)}><Glyph icon="Pencil:neutral" size={20} tile /><span><b>{t.newWay}</b></span><Plus aria-hidden="true" /></button></li></ul></>
        : <a className="fl-more" href={to('flow', 'way')}><Plus aria-hidden="true" />{t.newWay}</a>}
    </section>
  )
}
const HOURS = [2, 4, 8, 24, 48, 72, 168, 336]
export function WayPage({ id }: { id: string }) {
  const box = useBox(), t = useT(), me = useMe(), one = useOne('flow', id)
  if (!one || one.bin) return <NotHere title={t.gone} back={['flow', 'way']} backLabel={t.ways} />
  const may = one.by === me.id || isOwner(me), set = (part: Partial<Flow>) => box.patch('flow', id, { ...part, at: Date.now() }), setStep = (step: string, part: Partial<FlowStep>) => set({ steps: one.steps.map((each) => (each.id === step ? { ...each, ...part } : each)) })
  const move = (n: number, by: number) => { const steps = [...one.steps], [step] = steps.splice(n, 1); steps.splice(n + by, 0, step!); if (steps[0]?.beside) steps[0] = { ...steps[0], beside: undefined }; set({ steps }) }
  return (
    <div className="ws-sheet fl-page" data-one="">
      <Head title={t.ways} />
      <header className="fl-head"><a data-up="" className="ws-quiet" href={to('flow', 'way')}><ArrowLeft aria-hidden="true" />{t.ways}</a>
        <div>{may ? <PickIcon icon={one.icon} label={t.icon} size={24} onPick={(icon) => set({ icon })} /> : <Glyph icon={one.icon} size={24} tile />}<h1><EditName value={one.name} label={t.name} placeholder={t.name} readOnly={!may} first={!one.name} onChange={(name) => set({ name })} /></h1>
          {mayOpen(box, one, me.id) ? <Pop label={t.tryIt} align="end" trigger={<button type="button" className="ws-do" title={t.tryIt}><Plus aria-hidden="true" /><span className="fl-word">{t.tryIt}</span></button>}>{(close) => <BeginForm flow={one} onDone={close} />}</Pop> : null}
          {may ? <Pop label={t.more} align="end" className="ws-menu" trigger={<button type="button" className="ws-tool" aria-label={t.more}><Ellipsis aria-hidden="true" /></button>}><button type="button" data-danger="" onClick={() => { set({ bin: Date.now() }); go('flow', 'way') }}><Trash2 aria-hidden="true" />{t.bin}</button></Pop> : null}</div>
        <p><EditName value={one.line ?? ''} label={t.line} placeholder={may ? t.line : ''} readOnly={!may} onChange={(line) => set({ line: line || undefined })} /></p>
        <p className="fl-quiet">{may ? t.running : t.keeps}</p></header>
      <ol className="fl-steps fl-edit">{one.steps.map((step, n) => <li key={step.id} data-beside={step.beside || undefined}><i aria-hidden="true">{n + 1}</i><div>
        <header><h2><EditName value={step.words} label={t.what} placeholder={t.what} readOnly={!may} onChange={(words) => setStep(step.id, { words })} /></h2>
          {may ? <Pop label={`${t.more}, ${step.words}`} align="end" className="ws-menu" trigger={<button type="button" className="ws-tool" aria-label={`${t.more}, ${step.words}`}><Ellipsis aria-hidden="true" /></button>}>{(close) => <>
            {n ? <button type="button" onClick={() => { move(n, -1); close() }}><ArrowUp aria-hidden="true" />{t.up}</button> : null}{n < one.steps.length - 1 ? <button type="button" onClick={() => { move(n, 1); close() }}><ArrowDown aria-hidden="true" />{t.down}</button> : null}
            <button type="button" data-danger="" onClick={() => { set({ steps: one.steps.filter((each) => each.id !== step.id) }); close() }}><Trash2 aria-hidden="true" />{t.drop}</button></>}</Pop> : null}</header>
        <p className="fl-set"><PickWho may={may} approval={step.yes} value={step.who} label={t.forWhom} onSet={(who) => setStep(step.id, { who })} /><PickHours may={may} value={step.hours} onSet={(hours) => setStep(step.id, { hours, ...(!hours && {late:undefined}) })} />
          {may ? <Switch label={t.isYes} checked={!!step.yes} onCheckedChange={(yes) => setStep(step.id, { yes: yes || undefined, ...(yes ? { fill: [], late:undefined, who:step.who.some(approvalRole) ? step.who.filter(approvalRole) : ['*owners'] } : {}) })} /> : step.yes ? <span>{t.isYes}</span> : null}{may && n ? <Switch label={t.beside} checked={!!step.beside} onCheckedChange={(beside) => setStep(step.id, { beside: beside || undefined })} /> : step.beside ? <span>{t.beside}</span> : null}</p>
        {may && step.hours ? <Late step={step} onSet={late=>setStep(step.id,{late})} /> : null}
        {may && !step.yes && <p className="fl-set"><Switch label={t.redo} checked={step.returnToLastDoer !== false} onCheckedChange={returnToLastDoer=>setStep(step.id,{returnToLastDoer})} /></p>}
        {step.yes ? null : <Fields step={step} may={may} onSet={(fill) => setStep(step.id, { fill })} />}
      </div></li>)}</ol>
      {may ? <Button variant="outline" onClick={() => set({ steps: [...one.steps, newStep()] })}><Plus aria-hidden="true" />{t.addStep}</Button> : null}
      <section className="fl-opens"><h2>{t.opens}</h2><PickWho may={may} value={one.opens} label={t.opens} plain onSet={(opens) => set({ opens })} /></section>
    </div>
  )
}
/** People by name, whoever has a role, and those that depend on the case. Nobody picked is everybody. */
function PickWho({ value, label, may, plain, approval, onSet }: { approval?: boolean; value: string[]; label: string; may: boolean; /** Only people and roles. */ plain?: boolean; onSet: (who: string[]) => void }) {
  const box = useBox(), t = useT(), people = useAll('person'), roles = useAll('role'), ids = value.filter((one) => !/^[*@]/.test(one)), inside: ReactNode = <>{ids.length ? <Faces ids={ids} size={22} /> : <UserRound aria-hidden="true" />}<span>{whoSays(box, t, value)}</span></>
  if (!may) return <span className="ws-pill">{inside}</span>
  const items: Pickable[] = [...(plain ? [] : ([['*opener', t.opener], ['*above', t.above], ['*owners', t.owners]] as const).map(([id, label]) => ({ id, label, mark: <Glyph icon="IdCard:neutral" size={16} tile /> }))), ...roles.map((one) => ({ id: `@${one.id}`, label: one.name, mark: <Glyph icon={one.icon} size={16} tile /> })), ...people.filter((one) => works(one) || (one.agent && !one.left && !plain)).map((one) => ({ id: one.id, label: one.name, line: one.role, mark: <Who person={one} size={26} /> }))]
  return <Pop label={label} trigger={<button type="button" className="ws-pill" aria-label={`${label}: ${whoSays(box, t, value)}`}>{inside}</button>}><PickList label={label} chosen={value} items={approval ? items.filter(item=>approvalRole(item.id)) : items} onPick={id => {
    const next = value.includes(id) ? value.filter(one=>one!==id) : [...value,id]
    if (!approval || next.length) onSet(next)
  }} /></Pop>
}
function PickHours({ value, may, onSet }: { value?: number; may: boolean; onSet: (hours: number | undefined) => void }) {
  const t = useT(), { lang } = useHouse(), says = value ? `${t.hours} ${longSays(value, lang)}` : t.noHours
  return may ? <Pop label={t.hours} trigger={<button type="button" className="ws-pill">{says}</button>}>{(close) => <PickList label={t.hours} find={false} chosen={[String(value ?? 0)]} items={[0, ...HOURS].map((one) => ({ id: String(one), label: one ? longSays(one, lang) : t.noHours }))} onPick={(id) => { onSet(Number(id) || undefined); close() }} />}</Pop> : value ? <span className="ws-pill">{says}</span> : null
}
/** What has to be filled in, a line each, written as a checklist writes it. */
function Fields({ step, may, onSet }: { step: FlowStep; may: boolean; onSet: (fill: FlowStep['fill']) => void }) {
  const t = useT(), { lang } = useHouse(), [adds, setAdds] = useState('')
  const update = (id: string, part: Partial<FlowStep['fill'][number]>) => onSet(step.fill.map(field=>field.id === id ? {...field,...part} : field))
  const read = (text: string, id: string) => stepsOf(text, () => id)[0]
  if (!may) return step.fill.length ? <ul className="fl-fields">{step.fill.map((one) => <li key={one.id}>{lineIn(one, lang)}</li>)}</ul> : null
  return <ul className="fl-fields">{step.fill.map((one) => <li key={one.id}><EditName value={lineIn(one, lang)} label={t.fields} placeholder={t.field} onChange={(text) => { const next = read(text, one.id); onSet(next ? step.fill.map((each) => (each.id === one.id ? {...next,personal:one.personal,format:next.ask===one.ask ? one.format : undefined} : each)) : step.fill.filter((each) => each.id !== one.id)) }} />
    <Pop label={t.personal} trigger={<button type="button" className="ws-pill" aria-label={`${t.personal} · ${one.words}`}>{one.personal ? t.personal : one.format==='money' ? t.moneyField : one.format==='date' ? t.dateField : t.normalField}</button>}>
      <div className="fl-field-options">
        <Switch label={t.personal} checked={!!one.personal} onCheckedChange={personal=>update(one.id,{personal,sendToAi:undefined})} />
        {one.ask === 'number' && <Switch label={t.moneyField} checked={one.format==='money'} onCheckedChange={yes=>update(one.id,{format:yes?'money':undefined})} />}
        {one.ask === 'words' && <Switch label={t.dateField} checked={one.format==='date'} onCheckedChange={yes=>update(one.id,{format:yes?'date':undefined})} />}
      </div>
    </Pop><button type="button" className="ws-quiet" aria-label={`${t.drop}: ${one.words}`} onClick={() => onSet(step.fill.filter((each) => each.id !== one.id))}><X aria-hidden="true" /></button></li>)}
    <li><form onSubmit={(event) => { event.preventDefault(); const next = read(adds, newId()); if (next) onSet([...step.fill, next]); setAdds('') }}><input value={adds} aria-label={t.addField} placeholder={step.fill.length ? t.addField : `${t.addField}: ${t.field}`} title={t.fieldHelp} onChange={(event) => setAdds(event.target.value)} onBlur={(event) => event.currentTarget.form?.requestSubmit()} /></form></li></ul>
}

function Late({step,onSet}:{step:FlowStep;onSet:(rule:FlowStep['late'])=>void}) {
  const t=useT(), people=useAll('person').filter(works), rule=step.late
  const names={holder:t.current,'*above':t.above,'*owners':t.owners,'*opener':t.opener}
  return <Pop label={t.lateRule} trigger={<button type="button" className="ws-pill">{t.lateRule} · {rule ? names[rule.tell] : t.quiet}</button>}>
    <div className="fl-field-options fl-late">
      <Switch label={t.lateRule} checked={!!rule} onCheckedChange={on=>onSet(on ? {after:60,tell:'holder'} : undefined)} />
      {rule && <>
        <label>{t.delay}<input type="number" min="0" step="1" value={rule.after} onChange={e=>{const after=Number(e.target.value); if(Number.isSafeInteger(after) && after>=0) onSet({...rule,after})}} /></label>
        <label>{t.tellLate}<Select value={rule.tell} onChange={e=>onSet({...rule,tell:e.target.value as keyof typeof names})}>{Object.entries(names).map(([id,label])=><option key={id} value={id}>{label}</option>)}</Select></label>
        {!step.yes && <label>{t.replacement}<Select value={rule.takeover??''} onChange={e=>onSet({...rule,takeover:e.target.value || undefined})}><option value="">{t.noChange}</option>{people.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</Select></label>}
      </>}
    </div>
  </Pop>
}
