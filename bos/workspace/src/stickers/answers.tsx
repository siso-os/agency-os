// uihub: agency-chat-stickers
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { SmilePlus } from 'lucide-react'
import { stamp, stamps } from './art.tsx'
import { clamp } from './rules.ts'

export { stamps as MARKS } from './art.tsx'

export function dip(e: React.AnimationEvent<HTMLElement>) {
  if (e.animationName==='st-slap' || e.animationName==='st-impact') {
    e.currentTarget.animate([{transform:'translateY(0)'},{transform:'translateY(2px)'},{transform:'translateY(0)'}],220)
  }
}

type Mark = keyof typeof stamps
const keys = Object.keys(stamps) as Mark[]
type Labels = Record<Mark|'react',string>

export function Stack({name,who}:{name:Mark,who:string[]}) {
  return <span className="st-stack" aria-hidden="true">{who.slice(-3).map(id=><img key={id} src={stamp(name)} alt=""/>)}</span>
}

export function Answers({labels,mark}:{labels:Labels,mark:(key:Mark)=>void}) {
  const trigger = useRef<HTMLButtonElement>(null), bar = useRef<HTMLDivElement>(null)
  const [at,setAt] = useState<{left:number,top:number}|null>(null)
  const latest = useRef(mark)
  latest.current = mark
  function show(x:number,y:number) {
    const width = 10 + keys.length * 48
    setAt({left:clamp(x-width/2,6,innerWidth-width-6),top:y<90?y+36:y-82})
  }
  useEffect(()=>{
    const row = trigger.current!.closest<HTMLElement>('.ws-msg')!
    let timer = 0, held = false, x = 0, y = 0
    function start(e:TouchEvent) {
      cancel()
      if (e.touches.length!==1 || (e.target as Element).closest('button,a,input,video,audio')) return
      x = e.touches[0]!.clientX
      y = e.touches[0]!.clientY
      timer = window.setTimeout(()=>{held=true; show(x,y)},360)
    }
    function cancel() {
      clearTimeout(timer)
      held = false
      setAt(null)
    }
    function move(e:TouchEvent) {
      const touch = e.touches[0]!
      if (!held) {
        if (Math.hypot(x-touch.clientX,y-touch.clientY)>9) clearTimeout(timer)
        return
      }
      if (e.cancelable) e.preventDefault()
      const over = document.elementFromPoint(touch.clientX,touch.clientY)?.closest('button')
      bar.current?.querySelectorAll('button').forEach(b=>b.toggleAttribute('data-over',b===over))
    }
    function end(e:TouchEvent) {
      clearTimeout(timer)
      if (!held) return
      held=false
      e.preventDefault()
      const pick = bar.current?.querySelector<HTMLElement>('[data-over]')?.dataset.mark as Mark|undefined
      if (pick) { latest.current(pick); setAt(null) }
    }
    function menu(e:Event) { if (held) e.preventDefault() }
    row.addEventListener('touchstart',start)
    row.addEventListener('touchmove',move,{passive:false})
    row.addEventListener('touchend',end)
    row.addEventListener('touchcancel',cancel)
    row.addEventListener('contextmenu',menu)
    return ()=>{
      clearTimeout(timer)
      row.removeEventListener('touchstart',start)
      row.removeEventListener('touchmove',move)
      row.removeEventListener('touchend',end)
      row.removeEventListener('touchcancel',cancel)
      row.removeEventListener('contextmenu',menu)
    }
  },[])
  useEffect(()=>{
    if (!at) return
    const close = (e:Event)=>{if (!bar.current?.contains(e.target as Node)) setAt(null)}
    const esc = (e:KeyboardEvent)=>{if (e.key==='Escape') { setAt(null);trigger.current?.focus() }}
    document.addEventListener('pointerdown',close)
    document.addEventListener('scroll',close,true)
    document.addEventListener('keydown',esc)
    return ()=>{
      document.removeEventListener('pointerdown',close)
      document.removeEventListener('scroll',close,true)
      document.removeEventListener('keydown',esc)
    }
  },[at])
  const choices = keys.map(key=><button type="button" data-press="none" key={key} data-mark={key} aria-label={labels[key]} title={labels[key]} onClick={()=>{mark(key);setAt(null)}}><img draggable={false} src={stamp(key)} alt=""/></button>)
  return <>
    <button type="button" ref={trigger} aria-label={labels.react} aria-expanded={!!at} onClick={e=>{
      const r=e.currentTarget.getBoundingClientRect()
      show(r.left,r.top)
      requestAnimationFrame(()=>bar.current?.querySelector('button')?.focus())
    }}><SmilePlus aria-hidden="true"/></button>
    <span className="st-desk">{choices}</span>
    {at && createPortal(<div ref={bar} className="st-bar" role="group" aria-label={labels.react} style={at}>{choices}</div>,document.body)}
  </>
}
