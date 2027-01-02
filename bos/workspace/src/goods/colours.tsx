// origin: siso build. Products that may be short of colours: ticked where it is sure, each with the codes it would become, one press for all that are ticked,
// and the way back on the same page for as long as it can go back.
import { Chips } from '@siso-blocks/bos/desk'
import { Button, formatNumber } from '@siso-blocks/bos/ui'
import type { Short } from './colours.ts'
import { fill, useMissingColours } from './use-colours.ts'

export function MissingColours({every,onEdit}:{every:readonly Short[];onEdit:(id:string)=>void}) {
  const {w,shown,more,on,chosen,last,busy,keep,previews,undo,go,tick,tickAll,keeps,press}=useMissingColours(every)
  return <section className="gd-short" aria-label={w.title}>
    <header><h2>{w.title} ({formatNumber(every.length)})</h2>
      {shown.length>1 && <Button size="sm" variant="outline" onClick={()=>tickAll(!chosen.length)}>{chosen.length?w.clear:w.all}</Button>}</header>
    {last && <p className="gd-short-last"><span>{fill(w.last,{n:formatNumber(last.runs.length)})}</span><Button size="sm" variant="outline" onClick={()=>void undo(last.together)}>{w.undo}</Button></p>}
    {!every.length ? <p>{w.none}</p> : <>
      <p>{w.why}</p>
      <ul>{shown.map(s=>{const {one,found}=s, lines=previews.get(one.id)!; return <li key={one.id} data-on={on(s) || undefined}>
        <label><input type="checkbox" checked={on(s)} onChange={e=>tick(one.id,e.target.checked)}/>
          <span><b>{one.name}</b><small>{[one.code,found.colours.join(', ')].filter(Boolean).join(' · ')}{found.doubt && <em> · {w[found.doubt]}</em>}</small></span></label>
        {on(s) && <div className="gd-short-into">
          <span>{w.keeps}</span>
          <Chips label={w.keeps} value={String(keep[one.id] ?? 0)} onValueChange={v=>v && keeps(one.id,Number(v))} options={lines.map(([colour],n)=>({value:String(n),label:colour!}))}/>
          <ol>{lines.map(([colour,code,name],n)=><li key={colour}><span>{name}</span><code>{n===(keep[one.id] ?? 0)?one.code:code}</code></li>)}</ol>
          <Button size="sm" variant="ghost" onClick={()=>onEdit(one.id)}>{w.edit}</Button>
        </div>}
      </li>})}</ul>
      {more>0 && <p>{fill(w.more,{n:formatNumber(more)})}</p>}
      <footer><p>{chosen.length?w.new:w.pick}</p>
        <Button disabled={!chosen.length || busy} onClick={()=>void go()}>{press}</Button></footer>
    </>}
  </section>
}
