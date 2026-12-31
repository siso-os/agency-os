// origin: siso build. The cut paper sits at the free edge, away from the active line.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { words } from '../base/words.ts'
import type { Spot } from '../base/model.ts'
import { mugAnimal } from './lamp.ts'
import { useArt } from '../stickers/api.ts'

const useFiveWords = words(
  { back:'High five back', with:'High five with' },
  { back:'Đập tay lại', with:'Đập tay với' },
)

type Signal = NonNullable<Spot['five']>
export default function Greeting({five,name,mine,other,answer}:{five:Signal;name:string;mine:string;other:string;answer:()=>void}) {
  const t = useFiveWords(), [hit,setHit] = useState(false), [gone,setGone] = useState(false), [leaving,setLeaving] = useState(false)
  const art = useArt(), visitor = mugAnimal({id:other}), host = mugAnimal({id:mine})
  const ref = useRef<HTMLDivElement>(null)
  useEffect(()=>{
    const end = five.hit ? five.hit+1220 : five.at+20_000
    setLeaving(false)
    const lower = !five.hit && window.setTimeout(()=>setLeaving(true),Math.max(0,Math.min(19700,end-Date.now()-300)))
    const timer = window.setTimeout(()=>setGone(true), Math.min(20_000,Math.max(0,end-Date.now())))
    const meet = five.hit && window.setTimeout(()=>setHit(true),Math.max(0,Math.min(220,five.hit-Date.now())))
    return ()=>{clearTimeout(timer);if(lower) clearTimeout(lower);if(meet) clearTimeout(meet)}
  },[five.at,five.hit])
  useLayoutEffect(()=>{
    const avoid = () => {
      const field = document.activeElement, node = ref.current
      if (!node || !field || node.contains(field)) return
      const box = field.getBoundingClientRect()
      node.style.top = field.matches('textarea,input,[contenteditable=true]') && box.top<window.innerHeight/2 ? '65%' : '16%'
    }
    avoid()
    document.addEventListener('focusin',avoid)
    window.addEventListener('resize',avoid)
    return ()=>{ document.removeEventListener('focusin',avoid);window.removeEventListener('resize',avoid) }
  },[])
  if (gone) return null
  const pair = <>
    <span className="ws-five-star" aria-hidden="true"/>
    <img className="ws-five-local" src={art(host)?.src} data-flip={host==='hedgehog' || undefined} alt="" draggable={false}/>
    <img className="ws-five-guest" src={art(visitor)?.src} data-flip={visitor!=='hedgehog' || undefined} alt="" draggable={false}/>
    <b>{name}</b>
  </>
  return createPortal(<div ref={ref} className="ws-five" data-hit={hit || undefined} data-leaving={leaving || undefined}>
    {mine===five.from || hit ? <span role="status" aria-label={t.with+' '+name}>{pair}</span> :
      <button type="button" data-press="none" aria-label={t.back+' · '+name} onMouseDown={e=>e.preventDefault()} onClick={answer}>{pair}</button>}
  </div>, document.body)
}
