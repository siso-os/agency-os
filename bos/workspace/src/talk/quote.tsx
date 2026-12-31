// uihub: chat-quote
import { X } from 'lucide-react'
import { useBox, useOne, usePeople } from '../base/box.ts'
import { nameOf } from '../base/links.ts'
import { go, words } from '../base/words.ts'
import { namesOut } from './draft.ts'
import { folded } from './note.ts'
import './quote.css'

const useT = words(
  {cancel:'Cancel reply',gone:'Message unavailable',note:'Folded note',file:'Attachment',jump:'Go to original'},
  {cancel:'Huỷ trả lời',gone:'Tin nhắn không còn',note:'Thư đã gấp',file:'Tệp đính kèm',jump:'Đến tin nhắn gốc'},
)
export function Quote({id,room,cancel}:{id:string;room:string;cancel?:()=>void}) {
  const box = useBox(), t = useT(), original = useOne('message',id), people = usePeople()
  const m = original?.room===room ? original : undefined
  const text = !m ? t.gone : folded(m) ? t.note : namesOut(m.words,nameOf(box)).words || t.file
  return <aside className="ws-quote">
    <button type="button" disabled={!m} title={t.jump} onClick={e=>{
      const node=e.currentTarget.closest('.ws-room')?.querySelector<HTMLElement>('#m-'+CSS.escape(id))
      if (!node) { if (m) go('talk',room,...(m.under ? [m.under] : []),'at',id); return }
      node.focus({preventScroll:true})
      node.scrollIntoView({block:'center'})
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) node.animate([{background:'var(--sys-action-tint)'},{background:'transparent'}],{duration:1200})
    }}><b>{m && people.get(m.by)?.name}</b><span>{text}</span></button>
    {cancel && <button type="button" aria-label={t.cancel} onClick={cancel}><X/></button>}
  </aside>
}
