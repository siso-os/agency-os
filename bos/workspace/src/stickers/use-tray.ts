// origin: siso build. Sheet selection, keyboard pickup and placement.
import { useEffect, useRef, useState } from 'react'
import { useBox, usePeople } from '../base/box.ts'
import { animals, clay, useArt, useLabels } from './art.tsx'
import { ownPlacement, placement } from './rules.ts'

export function useTray() {
  const box = useBox(), people = usePeople(), t = useLabels(), art = useArt()
  const [sheet,setSheet] = useState<'animals'|'team'|'clay'|null>(null), [page,setPage] = useState(0)
  const [picked,setPicked] = useState<string>()
  const dragged = useRef<()=>boolean>(()=>false), trigger = useRef<HTMLButtonElement>(null)
  const close = () => { setPicked(undefined); setSheet(null); trigger.current?.focus({preventScroll:true}) }
  const team = [...people.values()].filter(p=>!p.left && !p.agent)
  const items = sheet === 'team' ? ['face','peek','done'].flatMap(pose=>team.map(p=>pose+':'+p.id)) : sheet === 'clay' ? clay : animals
  const pages = Math.ceil(items.length/6)
  function attach(id:string, row:HTMLElement, x:number, y:number, angle:number) {
    const msg = box.one('message',row.id.slice(2))
    if (!msg) return
    const r = row.getBoundingClientRect()
    const key = placement(id,(x-r.left)/r.width,(y-r.top)/r.height,angle)
    box.patch('message',msg.id,{marks:ownPlacement(msg.marks,box.me,undefined,key)})
  }
  useEffect(()=>{
    if (!picked) return
    const room = trigger.current!.closest('.ws-room')!
    const rows = [...room.querySelectorAll<HTMLElement>('.ws-msg')]
    const last = rows.at(-1)
    if (!last) { setPicked(undefined); return }
    last.focus()
    function key(e:KeyboardEvent) {
      const i = rows.indexOf(document.activeElement as HTMLElement)
      if (e.key==='Escape' || e.key==='Tab' || i<0) {
        setPicked(undefined)
        if (e.key==='Escape') trigger.current?.focus()
        return
      }
      if (e.key==='ArrowUp' || e.key==='ArrowDown') {
        e.preventDefault()
        rows[i+(e.key==='ArrowDown'?1:-1)]?.focus()
      } else if (e.key==='Enter') {
        e.preventDefault()
        const row=rows[i]!, r=row.getBoundingClientRect()
        attach(picked!,row,r.right-44,r.bottom-24,-7)
        setPicked(undefined)
        trigger.current?.focus()
      }
    }
    document.addEventListener('keydown',key)
    return ()=>document.removeEventListener('keydown',key)
  },[picked])
  return { t,art,sheet,setSheet,picked,setPicked,page,setPage,trigger,dragged,items,pages,attach,close }
}
