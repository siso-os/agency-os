// origin: siso build. Keep one anchor on the wire. Only the nudge depends on local line breaks.
import {clearOfWords} from './rules.ts'
export function position(node:HTMLElement, x:number, y:number) {
  const row = node.closest<HTMLElement>('.ws-msg')!
  const layout = ():void=>{
    const rect = row.getBoundingClientRect()
    const left = x*rect.width/100, top = y*rect.height/100
    const range = document.createRange()
    const lines = [...row.querySelectorAll('header,p,pre,blockquote,li,.ws-marks button,.ws-answers')].flatMap(el=>{
      range.selectNodeContents(el)
      return [...range.getClientRects()].map(r=>({left:r.left-rect.left,top:r.top-rect.top,right:r.right-rect.left,bottom:r.bottom-rect.top}))
    })
    const free = clearOfWords(left,top,rect.width,rect.height,lines)
    if (!free && !row.hasAttribute('data-st-space')) {
      row.setAttribute('data-st-space','')
      return layout()
    }
    const at = free ?? {x:rect.width-44,y:Math.max(40,top)}
    node.style.setProperty('--st-dx',(left-at.x)+'px')
    node.style.setProperty('--st-dy',(top-at.y)+'px')
    node.style.setProperty('--st-x',at.x+'px')
    node.style.setProperty('--st-y',at.y+'px')
  }
  layout()
  const observer = new ResizeObserver(layout)
  observer.observe(row)
  return ()=>{observer.disconnect(); if(row.querySelectorAll('.st-stuck').length<=1) row.removeAttribute('data-st-space')}
}
