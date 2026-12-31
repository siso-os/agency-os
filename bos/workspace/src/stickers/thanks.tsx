// uihub: agency-chat-stickers
import { useState } from 'react'
import { useBox, useHouse } from '../base/box.ts'
import { words } from '../base/words.ts'
import { thank } from '../wins/api.ts'
import type { Message, Person } from '../base/model.ts'

const useT = words(
  {offer:'Say thanks on the wall',why:'What did they do?',post:'Put on the wall',cancel:'Cancel'},
  {offer:'Gửi lời cảm ơn lên tường',why:'Họ đã làm gì?',post:'Treo lên tường',cancel:'Huỷ'},
)
export function GiveHere({person,message}:{person:Person,message:Message}) {
  const t = useT(), box = useBox(), {lang} = useHouse(), [writing,setWriting] = useState(false)
  if (person.access==='guest' || message.carries || message.by!==box.me || person.id===box.me || box.still) return null
  return writing ? <form className="st-note" onSubmit={event=>{
    event.preventDefault()
    const text=String(new FormData(event.currentTarget).get('reason')??'').trim()
    if (!text || box.one('message',message.id)?.carries) return
    box.together(()=>{
      const card=thank(box,{to:[person.id],words:text,mark:'heart'},{lang})
      box.patch('message',message.id,{carries:{of:'thanks',id:card.id}})
    })
  }}>
    <label>{person.name} · {t.why}<textarea autoFocus name="reason" required maxLength={320} rows={2}/></label>
    <button type="submit">{t.post}</button><button type="button" onClick={()=>setWriting(false)}>{t.cancel}</button>
  </form> : <button className="st-thanks" type="button" onClick={()=>setWriting(true)}>{t.offer}</button>
}
