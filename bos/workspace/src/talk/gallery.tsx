// uihub: chat-photo-group
import { useLayoutEffect, useRef, useState } from 'react'
import { ChatDialog } from '@siso-blocks/bos'
import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import { useBox, useOne } from '../base/box.ts'
import { words } from '../base/words.ts'
import { useKept } from '../files/use-kept.ts'
import { previewOf, retainPreview } from './photo-store.ts'
import './photos.css'

const useT = words(
  { photos:'Photos', next:'Next photo', previous:'Previous photo', close:'Close' },
  { photos:'Ảnh', next:'Ảnh tiếp theo', previous:'Ảnh trước', close:'Đóng' },
)
function Photo({id,large=false}:{id:string; large?:boolean}) {
  const box = useBox(), file = useOne('file',id)
  const direct = file?.url || box.source.fileAt?.(id), kept = useKept(file,!direct)
  const [loaded,setLoaded] = useState(false), [failed,setFailed] = useState(false)
  const local = !loaded && previewOf(box,id)
  useLayoutEffect(() => loaded ? undefined : retainPreview(box,id),[box,id,loaded])
  if (!file || file.bin) return null
  if (failed && !local) return <span>{file.name}</span>
  return <>
    {local && <span className="ws-local-photo" style={{backgroundImage:'url('+local+')'}}/>}
    {!failed && (direct || kept) && <img src={direct || kept!} alt={file.name} loading={large || local ? 'eager' : 'lazy'}
      style={{opacity:loaded ? 1 : 0}} onLoad={()=>setLoaded(true)} onError={()=>setFailed(true)}/>}
  </>
}

/** Native horizontal paging keeps pinch zoom and the phone's edge gesture. */
function Gallery({ids,first,close}:{ids:string[]; first:number; close:()=>void}) {
  const t = useT(), track = useRef<HTMLDivElement>(null), [index,set] = useState(first)
  const go = (n:number) => {
    const pane = track.current!
    pane.scrollLeft = pane.clientWidth * Math.min(ids.length-1,Math.max(0,n))
  }
  useLayoutEffect(() => { go(first) }, [first])
  return <ChatDialog className="ws-chat-viewer" aria-label={t.photos} onCancel={close} onKeyDown={e=>{
    e.stopPropagation()
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { e.preventDefault(); go(index+(e.key === 'ArrowRight' ? 1 : -1)) }
  }}>
    <div ref={track} className="ws-chat-viewer-track" onScroll={e=>set(Math.round(e.currentTarget.scrollLeft/e.currentTarget.clientWidth))}>
      {ids.map(id => <div key={id}><Photo id={id} large/></div>)}
    </div>
    <button type="button" aria-label={t.close} onClick={close}><X/></button>
    <div className="ws-chat-viewer-controls">
      {ids.length>1 && <button type="button" aria-label={t.previous} disabled={!index} onClick={()=>go(index-1)}><ChevronLeft/></button>}
      <span role="status">{index+1} / {ids.length}</span>
      {ids.length>1 && <button type="button" aria-label={t.next} disabled={index===ids.length-1} onClick={()=>go(index+1)}><ChevronRight/></button>}
    </div>
  </ChatDialog>
}

export function Pictures({ids}:{ids:string[]}) {
  const [at,open] = useState<number>()
  return <>
    <div className="ws-said-pictures" data-n={Math.min(4,ids.length)}>
      {ids.map((id,i)=><button type="button" key={id} data-photo={id} onClick={()=>open(i)} aria-haspopup="dialog"><Photo id={id}/></button>)}
    </div>
    {at !== undefined && <Gallery ids={ids} first={at} close={()=>open(undefined)}/>}
  </>
}
