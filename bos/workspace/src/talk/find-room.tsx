// uihub: chat-find
import { BarContext } from '../base/bar.ts'
import { useContext, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'
import { ChatDialog } from '@siso-blocks/bos'
import { DateBox, SearchSelect, CommandPalette } from '@siso-blocks/bos/ui'
import { ArrowLeft, ChevronDown, ChevronUp, X } from 'lucide-react'
import { words } from '../base/words.ts'
import type { Room } from '../base/model.ts'
import { Who } from '../agents/face.tsx'
import type { Filter } from './find-room.ts'
import { useHits } from './find-room-hits.tsx'
import './find-room.css'

const useT = words(
  { find:'Find in this conversation', photos:'Photos', files:'Files', links:'Links', person:'Anyone', day:'Any day', everywhere:'Everywhere', results:'Results', none:'No messages found', hint:'Try another word, person or day.', prev:'Previous result', next:'Next result', close:'Return to conversation' },
  { find:'Tìm trong cuộc trò chuyện', photos:'Ảnh', files:'Tệp', links:'Liên kết', person:'Mọi người', day:'Mọi ngày', everywhere:'Mọi nơi', results:'Kết quả', none:'Không tìm thấy tin nhắn', hint:'Thử từ, người hoặc ngày khác.', prev:'Kết quả trước', next:'Kết quả sau', close:'Quay lại cuộc trò chuyện' },
)
export type Place = {id:string; text:string; photo?:string}
export function FindRoom({room,pane,select,close}:{room:Room; pane:RefObject<HTMLDivElement|null>; select:(to?:Place)=>void; close:()=>void}) {
  const everywhere = useContext(BarContext)?.everywhere
  const t = useT()
  const [filter,set] = useState<Filter>({text:'',person:'',day:'',kind:''})
  const [chosen,choose] = useState(''), back = useRef<HTMLButtonElement>(null)
  const {hits,items,groups,authors} = useHits(room,filter,t.photos,t.files), photos = filter.kind==='photos'
  const index = items.findIndex(i=>i.id===chosen), hit = hits[index]?.message
  const here = useRef(location.href)
  useLayoutEffect(()=>{
    const feed = pane.current!, top = feed.scrollTop
    history.pushState({...history.state,chatFind:'list'},'')
    const pop = () => {
      if (location.href!==here.current) return
      if (history.state?.chatFind==='list') choose('')
      else if (!history.state?.chatFind) close()
    }
    window.addEventListener('popstate',pop)
    return ()=>{
      window.removeEventListener('popstate',pop)
      feed.scrollTop=top
      requestAnimationFrame(()=>{ if (feed.isConnected) feed.scrollTop=top })
    }
  },[])
  const id = hit?.id
  useLayoutEffect(()=>{
    if (!id) { select(undefined); return }
    select({id,text:filter.text.trim(),photo:photos ? hits[index]?.file?.id : undefined})
    back.current?.focus({preventScroll:true})
  },[id,chosen])
  const leave = () => history.go(history.state?.chatFind==='hit' ? -2 : -1)
  const move = (by:number)=>{ const item=items[index+by]; if (item) choose(item.id) }
  useEffect(()=>{
    if (!id) return
    const key = (e:KeyboardEvent)=>{
      if (e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLInputElement) return
      if (e.key==='Escape') history.back()
      else if (e.key==='ArrowUp' || e.key==='ArrowDown') move(e.key==='ArrowUp'?-1:1)
      else return
      e.preventDefault(); e.stopPropagation()
    }
    window.addEventListener('keydown',key,true)
    return ()=>window.removeEventListener('keydown',key,true)
  })
  return <>
    <ChatDialog open={!hit} first="input" className="ws-room-find" aria-label={t.find} onCancel={e=>{e.preventDefault();leave()}}>
      <CommandPalette autoFocus given sheet items={items} groups={groups} query={filter.text} label={t.find} placeholder={t.find}
        onQueryChange={text=>set({...filter,text})} onClose={leave} emptyTitle={t.none} emptyHint={t.hint}
        onSelect={item=>{history.pushState({...history.state,chatFind:'hit'},'');choose(item.id)}}
        notice={<div className="ws-room-filters">
          <SearchSelect hideLabel label={t.person} placeholder={t.person} value={filter.person || null}
            options={authors.map(([by,person])=>({value:by,label:person?.name ?? by,mark:<Who person={person} size={28}/>}))}
            onValueChange={person=>set({...filter,person:person ?? ''})}/>
          <DateBox title={t.day} aria-label={t.day} placeholder={t.day} value={filter.day} lean="last" onValueChange={day=>set({...filter,day})}/>
          <div>{(['photos','files','links'] as const).map(k=><button key={k} type="button" aria-pressed={filter.kind===k} onClick={()=>set({...filter,kind:filter.kind===k?'':k})}>{t[k]}</button>)}
          {everywhere && <button type="button" onClick={()=>{
            window.addEventListener('popstate',()=>requestAnimationFrame(everywhere),{once:true})
            leave()
          }}>{t.everywhere}</button>}
          <span role="status">{items.length}</span></div>
        </div>}/>
    </ChatDialog>
    {hit && <div className="ws-hit-nav">
      <button ref={back} onClick={()=>history.back()}><ArrowLeft/>{t.results}</button>
      <span role="status">{index+1} / {items.length}</span>
      <button aria-label={t.prev} disabled={!index} onClick={()=>move(-1)}><ChevronUp/></button>
      <button aria-label={t.next} disabled={index===items.length-1} onClick={()=>move(1)}><ChevronDown/></button>
      <button aria-label={t.close} onClick={leave}><X/></button>
    </div>}
  </>
}
