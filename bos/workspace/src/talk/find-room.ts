// origin: siso build. Only search messages visible in this conversation.
import type { Kept, Message, Room } from '../base/model.ts'
import { fold } from '../base/fold.ts'
import { seesRoom } from './room-read.ts'
import { folded } from './note.ts'

export type Filter = { text:string; person:string; day:string; kind:''|'photos'|'files'|'links' }
export function localDay(at:number) {
  const day = new Date(at)
  return [day.getFullYear(),String(day.getMonth()+1).padStart(2,'0'),String(day.getDate()).padStart(2,'0')].join('-')
}
export function findRoom(room:Room, me:string, messages:readonly Message[], file:(id:string)=>Kept|undefined, filter:Filter) {
  if (!seesRoom(room,me)) return []
  const ask = fold(filter.text.trim())
  return messages.flatMap(message=>{
    if (message.room!==room.id || message.talked || folded(message)) return []
    if (filter.person && message.by!==filter.person || filter.day && localDay(message.at)!==filter.day) return []
    if (filter.kind==='links' && !/https?:\/\/\S+/i.test(message.words)) return []
    const files = (message.files ?? []).map(file).filter((f):f is Kept=>!!f && !f.bin)
    const media = files.filter(f=>f.type.startsWith('image/'))
    const candidates = filter.kind==='photos' ? media : filter.kind==='files' ? files.filter(f=>!media.includes(f)) : files
    if ((filter.kind==='files'||filter.kind==='photos') && !candidates.length) return []
    const words = fold(message.words).includes(ask)
    const matched = candidates.filter(f=>words || fold(f.name).includes(ask))
    if (!words && !matched.length) return []
    return (filter.kind==='photos' ? matched : [matched[0]]).map(f=>({message,file:f,words}))
  }).sort((a,b)=>b.message.at-a.message.at)
}
