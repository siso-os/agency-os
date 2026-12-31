// uihub: agency-chat-stickers
import { useRemoval, useStuck } from './use-stuck.ts'
export { useBig } from './use-stuck.ts'
import type { Message } from '../base/model.ts'
import { GiveHere } from './thanks.tsx'
import { Picture } from './art.tsx'
import { useLayoutEffect, useRef } from 'react'
import { lift } from './peel.ts'
import { position } from './place.ts'
import { placement, readPlacement } from './rules.ts'
import { Morning } from './morning.tsx'

export function Stuck({message}:{message:Message}) {
  const {people,team,art} = useStuck(message)
  return <>
    {/^(good morning|chào buổi sáng)$/iu.test(message.words.trim()) && <Morning id={message.id}/>}
    {team?.length===1 && <GiveHere person={team[0]!} message={message}/>}
    {Object.entries(message.marks).map(([key,who])=>{
      const pos = readPlacement(key)
      if (!pos || !who.length) return null
      const item = art(pos.id)
      if (!item) return null
      if (!pos.angle) return !message.edited && who.includes(message.by) && <span key={key} className="st-big"><Picture id={pos.id}/></span>
      const label = who.map(id=>people.get(id)?.name).join(', ')+': '+item.label
      return <Placed key={key} mark={key} message={message} pos={pos} who={who} label={label} src={item.src}/>
    })}
  </>
}
function Placed({message,mark,pos,who,label,src}:{message:Message,mark:string,pos:NonNullable<ReturnType<typeof readPlacement>>,who:string[],label:string,src:string}) {
  const {me,t,change,remove} = useRemoval(message,mark)
  const ref = useRef<HTMLElement>(null), dragged = useRef<()=>boolean>(()=>false)
  useLayoutEffect(()=>position(ref.current!,pos.x,pos.y),[pos.x,pos.y])
  const style = {rotate:pos.angle+'deg','--st-silhouette':'url("'+src+'")'}
  const content = <Picture id={pos.id}/>
  if (!who.includes(me)) return <span ref={node=>{ref.current=node}} className="st-stuck" style={style} title={label} role="img" aria-label={label}>{content}</span>

  return <button type="button" data-press="none" ref={node=>{ref.current=node}} className="st-stuck" style={style} aria-label={t.remove+' · '+label} title={t.remove+' · '+label}
    onContextMenu={e=>e.preventDefault()}
    onPointerDown={e=>{
      if (!e.isPrimary || e.button!==0) return
      dragged.current = lift(e.currentTarget,e.nativeEvent,(row,x,y,angle)=>{
        if (row.id!=='m-'+message.id) return remove()
        const r=row.getBoundingClientRect()
        change(false,placement(pos.id,(x-r.left)/r.width,(y-r.top)/r.height,angle))
      },remove)
    }}
    onClick={e=>{if(!e.detail || !dragged.current()) remove()}}>{content}</button>
}
