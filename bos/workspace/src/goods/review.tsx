import { dayKey, dayWords } from '../fields/values.ts'
import { useState } from 'react'
import { Button, Input, SearchSelect, Select, useToast } from '@siso-blocks/bos/ui'
import { newId, type Field } from '../base/model.ts'
import { validReport } from './offer-guard.ts'
import { useAll, useBox, useMe } from '../base/box.ts'
import { textIn, type Thing } from './list.ts'
import { decide, offerFields, permitsSource, propose, ranked, scores, undoOffers, type Offer, type Origin } from './offers.ts'
import { useOfferT } from './offer-words.ts'
import { rowName } from '../base/links.ts'
import { cameFrom } from './night-facts.ts'
import { missing } from './specs.ts'
import { useMayChange } from './use.ts'
import './specs.css'

export function BatchUndo({ batch, submitted=false }: { batch:string; submitted?:boolean }) {
  const box = useBox(), me = useMe(), t = useOfferT(), { toast } = useToast()
  const active = useAll('factOffer').filter(o => (submitted ? o.submitted?.batch : o.decision?.batch) === batch && o.decision?.state === 'accepted' && !o.undo && (o.decision.by === me.id || me.access === 'owner'))
  if (!active.length) return null
  return <Button size="sm" variant="outline" onClick={() => {
    const result = undoOffers(box,batch,submitted)
    toast({type:'success',title:t.restored+' · '+result.restored,description:t.kept+' · '+result.kept})
  }}>{t.undo} · {active.length}</Button>
}
/** What a night filled in here, and where each came from. Only an owner has the record of a night, so nobody else sees a supplier's name through it. */
export function FilledAtNight({ one:{table,row} }: { one:Thing }) {
  const box = useBox(), t = useOfferT(), all = cameFrom(useAll('factNight'), row)
  if (!all.length) return null
  return <details className="gf-paste">
    <summary>{t.night} · {all.length}</summary>
    <ul>{all.map(({field,from,ref,at}) => <li key={field}>{table.fields.find(f => f.id === field)?.name}: <strong>{textIn(table,row,field)}</strong><br /><small>{from === 'supplier' ? `${t.supplier} · ${rowName(box,ref)}` : `${t.web} · ${ref}`} · {dayWords(dayKey(at))}</small></li>)}</ul>
  </details>
}
export function Review({ one }: { one:Thing }) {
  const box = useBox(), me = useMe(), t = useOfferT(), may = useMayChange(), {table,row} = one
  const [source,choose] = useState<Origin>('package'), [ref,cite] = useState(''), [value,type] = useState(''), [field,pick] = useState(''), [error,wrong] = useState(false)
  const offers = useAll('factOffer').filter(o => o.row === one.id), rivals = useAll('rival').filter(o => o.row === one.id && o.said?.same)
  const fields = [...offerFields(table,row),...table.fields.filter(f => f.id === table.sell?.code && f.type === 'text')].filter(f => may(table,row,f.id))
  const locked = offerFields(table,row).filter(f => !missing(row.values[f.id]) && !may(table,row,f.id))
  if (me.agent || (!fields.length && !offers.length && !locked.length)) return null
  const open = ranked(offers), past = offers.filter(o => o.decision).sort((a,b) => b.decision!.at-a.decision!.at)
  const selected = fields.find(f => f.id === field) ?? fields[0], sources = (Object.keys(scores) as Origin[]).filter(k => k !== 'external' && (k !== 'rival' || rivals.length) && permitsSource(box,me,k))
  const label = (o:Offer) => {
    const f = table.fields.find(f => f.id === o.field)
    return [f?.name, '→',f?.options?.find(p => p.id === o.value)?.label ?? o.value,f?.type === 'number' && f.fact?.unit].filter(v => v !== false && v != null).join(' ')
  }
  const submit = () => {
    if (!selected) return
    const ok = propose(box,[{row:row.id,field:selected.id,source,ref:ref.trim(),value}]).length > 0
    wrong(!ok)
    if (ok) type('')
  }
  return <details className="gf-paste gf-offers" open={!!open.length || undefined}>
    <summary>{t.title} · {open.length}</summary>
    {!!open.length && <small>{t.warning}</small>}
    {open.map(o => <section className="gf-fact-rule" key={o.id}>
      <strong>{label(o)}</strong><small>{t[o.source]} · {o.ref} · {o.confidence}%</small>
      <div className="gf-bar"><span>{t.now} · {textIn(table,row,o.field) || t.empty}</span>
        {may(table,row,o.field) && <>
          <Button size="sm" variant="outline" onClick={() => decide(box,[o.id],'refused')}>{t.refuse}</Button>
          <Button size="sm" disabled={!missing(row.values[o.field])} onClick={() => decide(box,[o.id],'accepted')}>{missing(row.values[o.field]) ? t.accept : t.filled}</Button>
        </>}
      </div>
    </section>)}
    {!!past.length && <details><summary>{t.history} · {past.length}</summary>{past.map(o => {
      const d = o.decision!
      return <section className="gf-fact-rule" key={o.id}>
        <strong>{label(o)} · {t[d.state]}</strong>
        <small>{t[o.source]} · {o.ref} · {box.one('person',d.by)?.name} · {dayWords(dayKey(d.at))}</small>
        {o.undo ? <span>{o.undo.kept ? t.kept : t.undone}</span> : d.state === 'accepted' && <BatchUndo batch={d.batch} />}
      </section>
    })}</details>}
    {!!locked.length && <Report one={one} fields={locked} />}
    {selected && <form className="gf-fact-rule" onSubmit={e => {e.preventDefault();submit()}}>
      <div className="gf-bar">
        <label>{t.source}<Select value={source} onChange={e => { choose(e.target.value as Origin);cite('') }}>{sources.map(k => <option key={k} value={k}>{t[k]}</option>)}</Select></label>
        {source === 'rival' ? <SearchSelect label={t.ref} hideLabel placeholder={t.ref} options={rivals.map(r => ({ value: r.id, label: r.shop }))} value={ref || null} onValueChange={v => cite(v ?? '')} /> : <Input placeholder={t.ref} aria-label={t.ref} value={ref} maxLength={1000} onChange={e => cite(e.target.value)} />}
        <SearchSelect label={t.field} options={fields.map(f => ({ value: f.id, label: f.fact?.unit ? `${f.name} ${f.fact.unit}` : f.name }))} value={selected.id} onValueChange={v => { if (v) { pick(v); type('') } }} />
        <Input placeholder={t.value} aria-label={t.value} value={value} onChange={e => type(e.target.value)} />
        <Button type="submit" variant="outline" disabled={!ref.trim() || !value.trim()}>{t.send}</Button>
      </div>
      <small>{t.receipt}</small>{error && <span role="alert">{t.invalid}</span>}
    </form>}
  </details>
}

function Report({ one, fields }: { one:Thing; fields:Field[] }) {
  const box = useBox(), t = useOfferT(), [id,pick] = useState(''), [reason,type] = useState(''), [status,say] = useState('')
  const field = fields.find(f => f.id === id) ?? fields[0]!
  const submit = () => {
    const report = { id:newId(),by:box.me,page:'#/goods/'+one.id+'/field:'+field.id,words:reason.trim() }
    if (!validReport(box,report)) { say(t.bad); return }
    box.quietly(() => box.put('snag',{...report,title:one.name+' · '+field.name,state:'new',how:'said',at:Date.now()}))
    type('');say(t.sent)
  }
  return <details><summary>{t.report}</summary><div className="gf-bar">
    <SearchSelect label={t.field} hideLabel options={fields.map(f => ({ value: f.id, label: f.name }))} value={field.id} onValueChange={v => { if (v) pick(v) }} />
    <Input placeholder={t.reason} aria-label={t.reason} maxLength={300} value={reason} onChange={e => type(e.target.value)} />
    <Button size="sm" onClick={submit}>{t.report}</Button><span role="status">{status}</span>
  </div></details>
}
