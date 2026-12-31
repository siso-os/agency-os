// origin: siso build. Two leaves fold over the words. The letter remains readable in print and by voice.
import { useRef, useState, type ReactNode } from 'react'
import { useArt } from '../stickers/api.ts'
import { useBox, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Message } from '../base/model.ts'
import { words } from '../base/words.ts'
import { opened } from './note.ts'
import './note.css'

const useT = words(
  { open: 'Unfold note', to: 'For', from: 'From' },
  { open: 'Mở thư', to: 'Gửi', from: 'Từ' },
)
export function Note({message, children}:{message:Message; children:ReactNode}) {
  const fox = useArt()('fox'), box = useBox(), people = usePeople(), t = useT(), room = box.one('room',message.room)
  const to = /@\[person:([^\]]+)\]/.exec(message.words)?.[1] ?? (room?.kind==='direct' ? room.people.find(id=>id!==message.by) : undefined)
  const name = to && called(people.get(to))
  const [open,setOpen] = useState(()=>opened(box.me,message.id))
  const [fresh] = useState(()=> !open && Date.now()-message.at < 1200)
  const letter = useRef<HTMLDivElement>(null)
  function unfold() {
    opened(box.me,message.id,true)
    setOpen(true)
    if (!letter.current?.querySelector('.ws-letter-ink :focus')) letter.current?.focus({preventScroll:true})
  }
  return <div className="ws-letter" ref={letter} tabIndex={-1} data-open={open || undefined} data-arriving={fresh ? message.by===box.me ? 'sent' : 'received' : undefined}>
    <div className="ws-letter-ink" onFocus={()=>{if(!open) unfold()}}>{children}</div>
    <button type="button" className="ws-letter-cover" data-press="none" onClick={unfold} disabled={open} aria-hidden={open} aria-label={t.open}>
      <span aria-hidden="true"><i>{name ? t.to : t.from}</i><strong>{name || called(people.get(message.by))}</strong></span>
      <span aria-hidden="true"><img src={fox?.src} alt=""/></span>
    </button>
  </div>
}
