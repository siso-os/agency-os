// uihub: chat-find
// What the words, the person, the day and the kind leave of one conversation, as rows for the window that shows them (./find-room.tsx).
import { getLocale, intlLocale, type CommandGroup } from '@siso-blocks/bos/ui'
import { useAll, useBox, usePeople } from '../base/box.ts'
import { when } from '../base/words.ts'
import type { Kept, Room } from '../base/model.ts'
import { Who } from '../agents/face.tsx'
import { useKept } from '../files/use-kept.ts'
import { findRoom, type Filter } from './find-room.ts'

function Thumb({file}:{file:Kept}) {
  const direct = useBox().source.fileAt?.(file.id), url = useKept(file,!direct)
  return <img alt="" loading="lazy" src={direct || url || undefined}/>
}
/** `photosWord`, `filesWord`: what a hit without a name is called. */
export function useHits(room:Room, filter:Filter, photosWord:string, filesWord:string) {
  const box = useBox(), all = useAll('message'), people = usePeople()
  useAll('file')
  const hits = findRoom(room,box.me,all,id=>box.one('file',id),filter)
  const photos = filter.kind==='photos', groups:Record<string,CommandGroup> = {}
  const month = new Intl.DateTimeFormat(intlLocale(getLocale()),{month:'long',year:'numeric'})
  const items = hits.map(({message:m,file,words})=>{
    const person = people.get(m.by), group = month.format(m.at)
    groups[group] = {look:photos ? 'pictures':'tall',count:(groups[group]?.count ?? 0)+1}
    return {id:m.id+'/'+(file?.id ?? ''),group,label:photos ? person?.name ?? photosWord : words && m.words || file?.name || filesWord,
      description:photos ? when(m.at) : [person?.name,when(m.at)].join(' · '),
      icon:photos && file ? <Thumb file={file}/> : <Who person={person} size={32}/>}
  })
  const authors = [...new Set(all.filter(m=>m.room===room.id).map(m=>m.by))].map(by=>[by,people.get(by)] as const)
  return {hits,items,groups,authors}
}
