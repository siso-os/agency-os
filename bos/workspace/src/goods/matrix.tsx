import { useState, type KeyboardEvent } from 'react'
import { Button, SearchInput, SearchSelect, Select, useToast } from '@siso-blocks/bos/ui'
import { ConfirmDialog } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { Bar } from '../base/page-bar.tsx'
import { to, words } from '../base/words.ts'
import { shopTables, textIn, type Thing } from './list.ts'
import { cellsOf, layOn, type Edit } from './many.ts'
import { useManyT } from './many-words.ts'
import { cellKey, editMatrix, gridFields, matching, matrix, supplierOf, type Filter, type Skip } from './matrix.ts'
import { useOfferT } from './offer-words.ts'
import { decide, permitsSource, ranked, scores, type Origin } from './offers.ts'
import { BatchUndo } from './review.tsx'
import { useSpecT } from './spec-words.ts'
import { useMayChange, useThings } from './use.ts'
import { useT } from './words.ts'
import './many.css'
import './matrix.css'

const useGridT = words({
  accept:'Accept matching', reject:'Refuse selected', column:'Fill column', conflict:'Sources disagree', occupied:'Already filled', invalid:'Check the value or access', replace:'Replace this value', all:'All on page', keys:'Enter moves down. Ctrl + Enter accepts a suggestion. Ctrl + Backspace refuses it. Paste a block into any empty cell.', previous:'Previous',next:'Next', progress:'Facts filled',open:'With suggestions', done:'Changed', clear:'Clear filters', supplier:'Supplier', missing:'Missing fact', required:'Missing required facts',
},{
  accept:'Nhận khi trùng khớp', reject:'Từ chối mục đã chọn', column:'Điền cột', conflict:'Các nguồn khác nhau', occupied:'Đã có dữ liệu', invalid:'Kiểm tra giá trị hoặc quyền', replace:'Thay giá trị này', all:'Cả trang', keys:'Enter để xuống dòng. Ctrl + Enter để nhận. Ctrl + Backspace để từ chối. Dán nhiều ô vào một ô trống.', previous:'Trước',next:'Sau', progress:'Thông số đã điền',open:'Có gợi ý', done:'Đã đổi',clear:'Xoá bộ lọc',supplier:'Nhà cung cấp',missing:'Thông số thiếu',required:'Thiếu thông số bắt buộc',
})

export default function FactGrid() {
  const t=useT(), m=useManyT(), s=useSpecT(), o=useOfferT(), g=useGridT(), box=useBox(), house=useHouse(), me=useMe(), may=useMayChange(), {toast}=useToast()
  const all=useThings(), offers=useAll('factOffer'), tables=shopTables(box)
  const [id,select]=useState(''), [filter,change]=useState<Filter>({}), [page,turn]=useState(0), [checked,tick]=useState<string[]>([]), [skips,show]=useState<Skip[]>([]), [batch,remember]=useState(''), [reject,ask]=useState<string[]>()
  const table=tables.find(t=>t.id===id) ?? tables[0], mine=all.filter(one=>one.table.id===table?.id)
  if (!table || me.agent || me.access === 'guest') return null
  const view=matrix(mine,table,offers,filter,page), {rows,fields}=view, selected=rows.filter(r=>checked.includes(r.id)), targets=selected.length ? selected : rows
  const available=new Set(mine.flatMap(one=>gridFields(table,one).map(f=>f.id)))
  const allowed=permitsSource(box,me,'supplier')
  const choiceOpts = (labels: string[], all: string) => [{ value: '', label: all }, ...[...new Set(labels.filter(Boolean))].sort().map(v => ({ value: v, label: v }))]
  const reset=(patch:Filter) => {change(patch);turn(0);tick([]);show([])}
  const set=(patch:Filter)=>reset({...filter,...patch})
  const result=(applied:number, skipped:Skip[], receipt?:string) => {
    show(skipped)
    if (receipt && applied) remember(receipt)
    if (applied) toast({type:'success',title:g.done+' · '+applied,...(!receipt ? {action:{label:s.undo,onClick:()=>{box.undo()}}}:{})})
  }
  const edit=(edits:Edit[],replace?:Skip) => {
    const done=editMatrix(box,edits,house.currency,replace)
    if (replace && done.applied) show(skips.filter(e=>e!==replace))
    else result(done.applied,done.skipped)
  }
  const accept=(some:Thing[],columns=fields) => {const done=matching(box,some,columns);result(done.applied,done.skipped,done.batch)}
  const decisions=(one:Thing,field:string)=>ranked(view.cells.get(cellKey(one.id,field)) ?? [])
  const single=(id:string) => {
    const done=decide(box,[id],'accepted')
    result(done.applied.length,done.skipped.map(a=>({row:a.row,field:a.field,why:'occupied',current:String(box.one('row',a.row)?.values[a.field] ?? ''),proposed:String(a.value)})),done.batch)
  }
  const refusal=()=>{ if (reject) { const done=decide(box,reject,'refused'); toast({type:'success',title:o.refused+' · '+done.applied.length}); ask(undefined);tick([]) } }
  const keys=(e:KeyboardEvent<HTMLInputElement>,y:number,x:number,top?:string)=>{
    const input=e.currentTarget
    if (e.key==='Escape') { input.value=input.defaultValue;input.blur();return }
    if (e.ctrlKey && top && ['Enter','Backspace'].includes(e.key)) {
      e.preventDefault()
      if (input.value!==input.defaultValue) return
      if (e.key==='Enter') single(top); else ask([top])
      return
    }
    if (!['Enter','ArrowDown','ArrowUp'].includes(e.key)) return
    e.preventDefault()
    const next=input.closest('table')?.querySelector<HTMLInputElement>('[data-cell="'+(y+(e.key==='ArrowUp' || e.shiftKey ? -1 : 1))+'-'+x+'"]')
    if (next) next.focus(); else input.blur()
  }
  const submissions=new Map<string,typeof offers>()
  for(const offer of offers)if(offer.submitted) {
    const key=offer.submitted.batch,group=submissions.get(key) ?? []
    group.push(offer);submissions.set(key,group)
  }
  const pending=selected.flatMap(one=>fields.flatMap(f=>may(table,one.row,f.id) ? decisions(one,f.id).map(a=>a.id) : []))
  return <div className="ws-sheet gd-page gx">
    <Bar title={o.review} say={t.more} back={{at:['goods','many'],label:m.title}} />
    <div className="gf-bar">
      <SearchInput label={t.find} placeholder={t.search} value={filter.search ?? ''} onValueChange={search=>set({search})} />
      {tables.length>1 && <Select aria-label={m.table} value={table.id} onChange={e=>{select(e.target.value);reset({})}}>{tables.map(t=><option key={t.id} value={t.id}>{t.name}</option>)}</Select>}
      <SearchSelect label={t.group} hideLabel placeholder={m.group} options={choiceOpts(mine.map(one => one.group), m.group)} value={filter.group || null} onValueChange={v => set({ group: v ?? '' })} />
      <SearchSelect label={t.brand} hideLabel placeholder={t.brand} options={choiceOpts(mine.map(one => one.brand), t.brand)} value={filter.brand || null} onValueChange={v => set({ brand: v ?? '' })} />
      {allowed && mine.some(supplierOf) && <SearchSelect label={g.supplier} hideLabel placeholder={g.supplier} options={choiceOpts(mine.map(supplierOf), g.supplier)} value={filter.supplier || null} onValueChange={v => set({ supplier: v ?? '' })} />}
      <SearchSelect label={g.missing} hideLabel placeholder={g.missing} options={[{ value: '', label: g.missing }, ...table.fields.filter(f => available.has(f.id)).map(f => ({ value: f.id, label: f.name }))]} value={filter.gap || null} onValueChange={v => set({ gap: v ?? '' })} />
      <Select aria-label={o.source} value={filter.source ?? ''} onChange={e=>set({source:e.target.value as Origin || undefined})}><option value="">{o.source}</option>{(Object.keys(scores) as Origin[]).filter(k=>permitsSource(box,me,k)).map(k=><option key={k} value={k}>{o[k]}</option>)}</Select>
      <label><input type="checkbox" checked={!!filter.required} onChange={e=>set({required:e.target.checked})} /> {g.required}</label>
      <label><input type="checkbox" checked={!!filter.pending} onChange={e=>set({pending:e.target.checked})} /> {m.guessed}</label>
      <Button variant="ghost" size="sm" onClick={()=>reset({})}>{g.clear}</Button>
    </div>
    {!!submissions.size && <details><summary>{o.external} · {o.history}</summary>
      {[...submissions].reverse().map(([id,list])=><div key={id} className="gf-bar">
        <span>{o.batch} {id} · {list[0]!.ref}</span>
        <span>{g.open} {list.filter(a=>!a.decision).length} · {o.accepted} {list.filter(a=>a.decision?.state==='accepted' && !a.undo).length} · {o.refused} {list.filter(a=>a.decision?.state==='refused').length}</span>
        <BatchUndo batch={id} submitted />
      </div>)}
    </details>}
    <div className="gf-bar gx-act">
      <span>{g.progress} · {view.filled}/{view.total}</span><progress value={view.filled} max={view.total || 1} aria-label={g.progress} />
      <span>{g.open} · {view.pending}/{view.count}</span>
      <Button size="sm" disabled={!view.pending} onClick={()=>accept(targets)}>{g.accept} · {targets.length}</Button>
      <Button size="sm" variant="outline" disabled={!pending.length} onClick={()=>ask(pending)}>{g.reject}</Button>
      {batch && <BatchUndo batch={batch} />}
      {view.pages>1 && <><Button variant="ghost" size="sm" disabled={!view.index} onClick={()=>{turn(view.index-1);tick([])}}>{g.previous}</Button>{view.index+1}/{view.pages}<Button variant="ghost" size="sm" disabled={view.index+1===view.pages} onClick={()=>{turn(view.index+1);tick([])}}>{g.next}</Button></>}
    </div>
    {!!skips.length && <details open className="gx-skips"><summary>{s.skipped} · {skips.length}</summary>{skips.map((skip,i)=><div className="gf-bar" key={i}>
      <b translate="no" className="notranslate">{mine.find(one=>one.id===skip.row)?.code} · {table.fields.find(f=>f.id===skip.field)?.name}</b>{g[skip.why]} · {skip.current} → {skip.proposed}
      {skip.manual && skip.why==='occupied' && <Button size="sm" variant="outline" onClick={()=>edit([{id:skip.row,field:skip.field,typed:skip.proposed}],skip)}>{g.replace}</Button>}
    </div>)}</details>}
    <small className="gd-quiet gx-keys">{g.keys}</small>
    {rows.length ? <div className="gm-frame"><table className="gm-table">
      <thead><tr><th><label><input type="checkbox" checked={selected.length===rows.length} onChange={e=>tick(e.target.checked ? rows.map(r=>r.id) : [])} /> {g.all}</label></th>
        {fields.map(f=><th key={f.id} data-wide="wide"><span>{f.name} {f.fact?.unit}{targets.some(one=>decisions(one,f.id).length>0) && <Button size="sm" variant="ghost" onClick={()=>accept(targets,[f])}>{g.column}</Button>}</span></th>)}
      </tr></thead>
      <tbody>{rows.map((one,y)=>{
        const ids=new Set(gridFields(table,one).map(f=>f.id)), kind=textIn(table,one.row,table.sell?.specs?.kind)
        return <tr key={one.id} data-on={checked.includes(one.id) || undefined}>
          <td><div className="gm-who"><label className="gm-tick"><input type="checkbox" aria-label={one.name} checked={checked.includes(one.id)} onChange={e=>tick(e.target.checked?[...checked,one.id]:checked.filter(id=>id!==one.id))} /></label><div><a href={to('goods',one.id)}>{one.name}</a><small translate="no" className="notranslate">{[one.code,one.brand,one.group,kind].filter(Boolean).join(' · ')}</small></div></div></td>
          {fields.map((f,x)=>{
            const live=textIn(table,one.row,f.id), choices=decisions(one,f.id), allowed=may(table,one.row,f.id), label=one.code+' '+f.name
            return <td key={f.id} data-wide="wide">{ids.has(f.id) && <div className="gm-cell">
              <small className="gx-name">{f.name} {f.fact?.unit}</small>
              <input key={live} className="gm-box" data-cell={y+'-'+x} aria-label={label} readOnly={!allowed} defaultValue={live} placeholder={view.need.get(one.id)?.has(f.id) ? s.need : '—'}
                onFocus={e=>e.target.select()} onKeyDown={e=>keys(e,y,x,choices[0]?.id)}
                onBlur={e=>{ const typed=e.target.value.trim(); e.target.value=live; if(allowed && typed && typed!==live) edit([{id:one.id,field:f.id,typed}]) }}
                onPaste={e=>{if(!allowed)return; const raw=e.clipboardData.getData('text');if(!/[\t\n]/.test(raw))return;e.preventDefault();edit(layOn(cellsOf(raw),rows.map(r=>r.id),fields.map(c=>c.id),y,x).edits)}} />
              {choices.map(a=><div key={a.id} className="gx-choice">
                <span title={a.ref}>{f.options?.find(opt=>opt.id===a.value)?.label ?? a.value} · {o[a.source]} {a.confidence}%</span>
                {allowed && <><button aria-label={o.accept+' '+label} disabled={!!live} onClick={()=>single(a.id)}>✓</button><button aria-label={o.refuse+' '+label} onClick={()=>ask([a.id])}>×</button></>}
              </div>)}
            </div>}</td>
          })}
        </tr>
      })}</tbody>
    </table></div> : <p>{m.none}</p>}
    <ConfirmDialog open={!!reject} onOpenChange={open=>{if(!open)ask(undefined)}} title={m.rejectTitle} description={o.warning} confirmLabel={o.refuse} cancelLabel={m.cancel} onConfirm={refusal} />
  </div>
}
