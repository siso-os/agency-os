// origin: siso build. A little cork board for the shared kitchen. Loaded only on that wall.
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Camera, Pin as Pushpin, SmilePlus, StickyNote, Trash2 } from 'lucide-react'
import { Dialog, DialogContent, DialogTitle } from '@siso-blocks/bos/ui'
import { called } from '../base/called.ts'
import { usePicture } from '../files/index.ts'
import { animals, useArt } from '../stickers/api.ts'
import { age, type Pin } from './api.ts'
import { useBoard, useGrip } from './use-board.ts'
import { useT } from './words.ts'
import './cork.css'

type Board=ReturnType<typeof useBoard>
function Paper({item}:{item:Pin}) {
  const t=useT(), art=useArt(), photo=usePicture(item.kind==='photo'?item.body:undefined)
  if(item.kind==='note') return <span className="kb-words">{item.body}</span>
  const piece=item.kind==='sticker'?art(item.body):null
  return <img draggable={false} src={piece?.src??photo??undefined} alt={piece?.label??t.photo}/>
}
function Pinned({item,board,inspect,renew}:{item:Pin;board:Board;inspect:()=>void;renew:()=>void}) {
  const t=useT(), {point,lifted,events,holding}=useGrip(item,inspect,board.writable)
  const n=item.id.charCodeAt(item.id.length-1), worn=age(item,board.now), name=called(board.people.get(item.by))
  const style={left:point.x/10+'%',top:point.y/10+'%','--tilt':(n%2?-1:1)*(3+n%5)+'deg','--curl':3+worn*18+'%','--fade':1-worn*.22} as CSSProperties
  return <button type="button" className="kb-piece" {...events} data-press="none" style={style}
    data-kind={item.kind} data-tone={n%3} data-held={lifted||undefined} aria-pressed={holding}
    title={t.by+' '+name} aria-description={t.keys+' '+t.by+' '+name} onContextMenu={e=>e.preventDefault()}
    onClick={e=>{if(e.detail && (e.target as Element).closest('.kb-tack') && item.kind==='note' && board.writable && !e.currentTarget.hasAttribute('data-moved')) renew(); else events.onClick?.(e)}}>
    <Paper item={item}/><i className="kb-tack" title={item.kind==='note'?t.renew:undefined}/>
  </button>
}
export function KitchenBoard() {
  const t=useT(), board=useBoard(), art=useArt(), input=useRef<HTMLInputElement>(null)
  const [panel,setPanel]=useState(''), [line,setLine]=useState(''), [busy,setBusy]=useState(false), [status,tell]=useState('')
  const item=board.items.find(one=>one.id===panel)
  useEffect(()=>{if(!status)return;const timer=setTimeout(()=>tell(''),2800);return ()=>clearTimeout(timer)},[status])
  function close(){setPanel('');setLine('')}
  function renew(pin:Pin){board.renew(pin);tell(t.fresh);close()}
  async function photo(file?:File) {
    if(!file || busy) return
    tell('');setBusy(true)
    try { await board.photo(file) } catch {tell(t.failed)} finally {setBusy(false)}
  }
  return <section className="kb-frame" aria-label={t.board} onPointerDown={e=>e.stopPropagation()} onClick={e=>e.stopPropagation()}>
    <div className="kb-cork">
      {!board.items.length && <button type="button" className="kb-first" onClick={()=>setPanel('note')} disabled={!board.writable}>
        <img src={art('squirrel')?.src} alt=""/><span>{t.first}</span><i className="kb-tack"/></button>}
      <div className="kb-space">
        {board.items.map(pin=><Pinned key={pin.id} item={pin} board={board} inspect={()=>setPanel(pin.id)} renew={()=>renew(pin)}/>)}
      </div>
      {board.writable && <div className="kb-rail">
        <input type="file" accept="image/*" hidden ref={input} aria-label={t.photo} onChange={e=>{void photo(e.currentTarget.files?.[0]);e.currentTarget.value=''}}/>
        <button type="button" disabled={busy} onClick={()=>{tell('');input.current?.click()}}><Camera aria-hidden="true"/>{t.photo}</button>
        <button type="button" onClick={()=>{tell('');setPanel('note')}}><StickyNote aria-hidden="true"/>{t.note}</button>
        <button type="button" onClick={()=>{tell('');setPanel('sticker')}}><SmilePlus aria-hidden="true"/>{t.sticker}</button>
      </div>}
      {(busy||status) && <div role="status" className="kb-status" onClick={()=>tell('')}>{busy?t.loading:status}</div>}
    </div>
    <Dialog open={!!item || panel==='note'||panel==='sticker'} onOpenChange={open=>{if(!open)close()}}>
      <DialogContent className="kb-panel">
        <DialogTitle>{item?t.by+' '+called(board.people.get(item.by)):panel==='note'?t.write:t.sticker}</DialogTitle>
        {item?<><div className="kb-large" data-kind={item.kind}><Paper item={item}/></div>
          <div className="kb-actions">{item.kind==='note' && board.writable && <button type="button" onClick={()=>renew(item)}><Pushpin/>{t.renew}</button>}
          {board.allowed(item) && <button type="button" onClick={()=>{board.remove(item);close()}}><Trash2/>{t.remove}</button>}</div></>:
          panel==='note'?<form onSubmit={e=>{e.preventDefault();if(line.trim()){board.pin('note',line.trim());close()}}}>
            <textarea autoFocus aria-label={t.write} maxLength={96} placeholder={t.hint} rows={4} value={line} onChange={e=>setLine(e.target.value)}/>
            <div className="kb-actions"><small>{t.expiry}</small><button type="submit" disabled={!line.trim()}><Pushpin/>{t.pin}</button></div></form>:
          <div className="kb-stickers">{animals.map(id=><button key={id} type="button" onClick={()=>{board.pin('sticker',id);close()}}><img alt={art(id)?.label} src={art(id)?.src}/></button>)}</div>}
      </DialogContent>
    </Dialog>
  </section>
}
