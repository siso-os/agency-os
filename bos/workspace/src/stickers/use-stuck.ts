// origin: siso build. Resolve references using the current room, including replies from other seats.
import { useBox, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Message } from '../base/model.ts'
import { useArt, useLabels } from './art.tsx'
import { ownPlacement, readPlacement } from './rules.ts'
import { useToast } from '@siso-blocks/bos/ui'

export function useStuck(message:Message) {
  const people = usePeople(), art = useArt()
  const thanks = /^(?:thank you|cảm ơn) @(?:\[person:([^\]]+)\]|([^@.!?]+))$/iu.exec(message.words.trim())
  const team = thanks && [...people.values()].filter(p=>!p.left && !p.agent && (thanks[1] ? p.id===thanks[1] : [p.name,called(p)].some(n=>n.toLowerCase()===thanks[2]?.toLowerCase())))
  return { people,team,art }
}
export function useBig(message:Message) {
  const art = useArt()
  return !message.edited && Object.entries(message.marks).some(([key,who])=>{
    const pos = readPlacement(key)
    return pos?.angle===0 && who.includes(message.by) && art(pos.id)
  })
}

export function useRemoval(message:Message,mark:string) {
  const box = useBox(), t = useLabels(), {toast} = useToast()
  function change(add:boolean,next?:string) {
    const current = box.one('message',message.id)
    if (!current) return
    const marks = ownPlacement(current.marks,box.me,add ? undefined : mark,add ? mark : next)
    box.patch('message',message.id,{marks})
  }
  function remove() {
    change(false)
    toast({type:'success',title:t.removed,action:{label:t.undo,onClick:()=>change(true)}})
  }
  return {me:box.me,t,change,remove}
}
