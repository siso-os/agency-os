// uihub: agency-chat-stickers
import { useTray } from './use-tray.ts'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { Picture } from './art.tsx'
import { lift } from './peel.ts'
import { placement } from './rules.ts'

export function Tray({ send }: {send:(label:string,key:string)=>void}) {
  const {t,art,sheet,setSheet,picked,setPicked,page,setPage,trigger,dragged,items,pages,attach,close} = useTray()
  return <>
    <button type="button" ref={trigger} data-press="none" className="st-open" title={t.open} aria-label={t.open} aria-expanded={!!sheet} onClick={() => {setPicked(undefined); setPage(0); setSheet(sheet ? null : 'animals')}}><Picture id="squirrel"/></button>
    {sheet && <section className="st-tray" aria-label={t.open} onKeyDown={e=>{
      if (e.key==='Escape') {e.stopPropagation(); close()}
      if (!e.key.startsWith('Arrow')) return
      const buttons = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('.st-peel')]
      const i = buttons.indexOf(e.target as HTMLButtonElement)
      if (i<0) return
      e.preventDefault()
      const columns = buttons.findIndex(b=>b.offsetTop!==buttons[0]!.offsetTop)
      const step = e.key==='ArrowLeft' ? -1 : e.key==='ArrowRight' ? 1 : (e.key==='ArrowDown'?1:-1)*Math.max(1,columns)
      buttons[(i+step+buttons.length)%buttons.length]?.focus()
    }}>
      <div className="st-tabs">{(['animals','team','clay'] as const).map(tab=><button key={tab} type="button" aria-pressed={tab===sheet} onClick={()=>{setPage(0);setSheet(tab)}}>{t[tab]}</button>)}
        <button type="button" onClick={close} aria-label={t.close}><X size={18}/></button>
      </div>
      <div className="st-grid">{items.slice(page*6,page*6+6).map((id,i)=>{
        const item = art(id)!
        return <button data-press="none" className="st-peel" type="button" key={id} title={item.label} style={{rotate: [-7,5,-4,6,-5,8][i]+'deg'}}
          aria-description={t.attach} aria-keyshortcuts="Space"
          onKeyDown={e=>{ if(e.key===' ') {e.preventDefault(); setPicked(id)} }}
          onContextMenu={e=>e.preventDefault()}
          onPointerDown={e=>{
            if (!e.isPrimary || e.button!==0) return
            dragged.current = lift(e.currentTarget,e.nativeEvent,(row,x,y,angle)=>attach(id,row,x,y,angle))
          }}
          onClick={e=>{if (!e.detail || !dragged.current()) { send(item.label,placement(id,.5,.5,0)); close() }}}
          ><Picture id={id}/></button>
      })}</div>
      <div className="st-tip"><span role="status">{picked ? t.attach : t.tip}</span>{pages>1 && <>
        <button type="button" aria-label={t[sheet]+' '+(page||pages)} onClick={()=>setPage((page+pages-1)%pages)}><ChevronLeft size={18}/></button>
        <span aria-live="polite">{page+1}/{pages}</span>
        <button type="button" aria-label={t[sheet]+' '+((page+1)%pages+1)} onClick={()=>setPage((page+1)%pages)}><ChevronRight size={18}/></button>
      </>}</div>
    </section>}
  </>
}
