// origin: siso build. Only a release writes the new place. The in-between positions travel over presence.
import { useEffect, useRef, useState } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useMe, usePeople } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { newId } from '../base/model.ts'
import { keepShot } from '../base/shots.tsx'
import { useLive, useSpots } from '../live/api.ts'
import { age, canRemove, freePlace, position, type Pin, type Point } from './api.ts'

export function useBoard() {
  const box=useBox(), me=useMe(), people=usePeople(), all=useAll('kitchenpin'), now=useNow(30_000)
  const items=all.filter(pin=>age(pin,now)<1)
  const writable=!box.still && !me.agent && !me.left && me.access!=='guest'
  function pin(kind:Pin['kind'],body:string) {
    if (!writable || !body.trim()) return
    const at=Date.now()
    box.put('kitchenpin',{id:newId(),by:box.me,kind,body,at,pushed:at,...freePlace(box.all('kitchenpin').filter(item=>age(item,at)<1))})
  }
  return {items,people,now,writable,pin,
    photo:async(file:File)=>pin('photo',await keepShot(box.source,file,300*1024)),
    renew:(item:Pin)=>box.patch('kitchenpin',item.id,{pushed:Date.now()}),
    remove:(item:Pin)=>box.drop('kitchenpin',item.id),
    allowed:(item:Pin)=>writable && canRemove(item,box.me,isOwner(me)),
  }
}
type Grip={x:number;y:number;left:number;top:number;w:number;h:number}
export function useGrip(pin:Pin,inspect:()=>void,enabled:boolean) {
  const live=useLive(), box=useBox(), visitors=useSpots(), prefix='cork/'+pin.id+'/'
  const grip=useRef<Grip|null>(null), next=useRef<Point|null>(null), skip=useRef(false)
  const [local,setLocal]=useState<Point|null>(null)
  const signal=visitors.find(s=>s.on?.startsWith(prefix))?.on?.slice(prefix.length)
  const [x,y]=signal?.split('/').map(Number) ?? []
  const remote=Number.isFinite(x) && Number.isFinite(y) ? position(x!,y!) : null
  useEffect(()=>()=>{if(live.mine.on?.startsWith(prefix)) live.say({on:undefined})},[live,prefix])
  function move(point:Point) {
    next.current=point
    setLocal(point)
    live.say({on:prefix+point.x+'/'+point.y})
  }
  function drop(save:boolean) {
    if(next.current && save) box.patch('kitchenpin',pin.id,next.current)
    if(live.mine.on?.startsWith(prefix)) live.say({on:undefined})
    grip.current=null
    next.current=null
    setLocal(null)
  }
  const events:React.ButtonHTMLAttributes<HTMLButtonElement>={
    onPointerDown(e) {
      skip.current=false;delete e.currentTarget.dataset.moved
      if(!enabled || e.button!==0 || !e.isPrimary) return
      const area=e.currentTarget.parentElement!.getBoundingClientRect()
      grip.current={x:pin.x,y:pin.y,left:e.clientX,top:e.clientY,w:area.width,h:area.height}
      e.stopPropagation()
      e.currentTarget.setPointerCapture(e.pointerId)
    },
    onPointerMove(e) {
      const g=grip.current
      if(!g) return
      const dx=e.clientX-g.left,dy=e.clientY-g.top
      if(!skip.current && Math.hypot(dx,dy)<4) return
      skip.current=true;e.currentTarget.dataset.moved='yes'
      move(position(g.x+dx*1000/g.w,g.y+dy*1000/g.h))
    },
    onPointerUp(){if(grip.current)drop(true)},
    onPointerCancel(){drop(false)},
    onLostPointerCapture(){if(grip.current)drop(false)},
    onClick(e){if(!skip.current || !e.detail) inspect();skip.current=false},
    onBlur(){if(local && !grip.current)drop(false)},
    onKeyDown(e) {
      if(!enabled) return
      const key=e.key
      if(key===' ' || (key==='Enter' && local)) {
        e.preventDefault()
        if(local) drop(true)
        else move(position(pin.x,pin.y))
      } else if(local && key==='Escape') {e.stopPropagation();e.preventDefault();drop(false)}
      else if(local && key.startsWith('Arrow')) {
        e.preventDefault();e.stopPropagation()
        const step=e.shiftKey?100:25
        move(position(local.x+(key==='ArrowRight'?step:key==='ArrowLeft'?-step:0),local.y+(key==='ArrowDown'?step:key==='ArrowUp'?-step:0)))
      }
    },
  }
  return {point:local??remote??pin,lifted:!!local || !!remote,events,holding:!!local}
}
