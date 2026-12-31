// origin: siso build. A tap submits immediately. Hold or press an arrow to choose a delivery.
import { useEffect, useRef, useState } from 'react'
import { Mail, SendHorizontal } from 'lucide-react'
import { words } from '../base/words.ts'
import './note.css'

export const useDelivery = words(
  { fold: 'Fold it', public: 'Everyone here can open it', hold: 'Hold or press ↑ for send options' },
  { fold: 'Gấp thư', public: 'Mọi người ở đây đều có thể mở thư', hold: 'Nhấn giữ hoặc nhấn ↑ để chọn cách gửi' },
)
export function SendChoice({label, ready, canFold, direct, send}: {direct:boolean; label:string; ready:boolean; canFold:boolean; send:(fold?:boolean)=>void}) {
  const t = useDelivery(), timer = useRef<number>(0), menu = useRef<HTMLDivElement>(null), button = useRef<HTMLButtonElement>(null)
  const [visible,setVisible] = useState(false)
  const down = useRef(0), held = useRef(false)
  const stop = () => window.clearTimeout(timer.current)
  useEffect(() => stop, [])
  function show() {
    stop()
    held.current = true
    if (!menu.current) return
    const edge = button.current!.getBoundingClientRect(), panel = menu.current!
    panel.style.right = Math.max(8, window.innerWidth - edge.right) + 'px'
    panel.style.bottom = window.innerHeight - edge.top + 8 + 'px'
    if (!panel.matches(':popover-open')) panel.showPopover()
    panel.querySelector('button')?.focus({preventScroll:true})
  }
  function pick(fold: boolean) { held.current=false; menu.current!.hidePopover(); send(fold) }
  return <>
    <button ref={button} type="submit" disabled={!ready} data-press="none" aria-label={label} title={canFold ? t.hold : label}
      aria-description={canFold ? t.hold : undefined} aria-expanded={canFold ? visible : undefined}
      onPointerDown={e=>{held.current=false; down.current=e.timeStamp; if(canFold && e.button===0) { e.currentTarget.setPointerCapture(e.pointerId); timer.current=window.setTimeout(show,360) }}}
      onPointerUp={e=>{stop(); if(canFold && e.timeStamp-down.current>=350 && !held.current) show()}} onPointerCancel={stop} onLostPointerCapture={stop}
      onClick={e=>{if(held.current || menu.current?.matches(':popover-open')) {e.preventDefault();if(canFold) show();held.current=false}}}
      onContextMenu={e=>{if(canFold) { e.preventDefault(); show() }}}
      onKeyDown={e=>{held.current=false;if(canFold && ['ArrowUp','ArrowDown','ContextMenu'].includes(e.key)){e.preventDefault();show()}}}>
      <SendHorizontal aria-hidden="true"/>
    </button>
    {canFold && <div popover="auto" ref={menu} className="ws-letter-choice" role="group" onToggle={e=>setVisible(e.newState==="open")} aria-label={label}>
      <button type="button" onClick={()=>pick(false)}><SendHorizontal aria-hidden="true"/>{label}</button>
      <button type="button" onClick={()=>pick(true)}><Mail aria-hidden="true"/><span>{t.fold}{!direct && <small>{t.public}</small>}</span></button>
    </div>}
  </>
}
