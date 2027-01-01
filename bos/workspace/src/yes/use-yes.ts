// origin: siso build. Saying yes from a list: the act, what came of it in one line, and the way back while it is still possible.
import { createElement } from 'react'
import { useToast } from '@siso-blocks/ui'
import { Moment } from '../base/art.tsx'
import { useBox } from '../base/box.ts'
import type { Deed } from '../base/model.ts'
import { go, words } from '../base/words.ts'
import { agree, agreeFast, ASYNC_DEED_THRESHOLD, takeBack } from '../hands/answer.ts'

const useT = words(
  { moved: 'Somebody has changed it since it was asked, so it cannot be done like this any more.', done: 'Done', back: 'Take it back', rest: 'Your yes is in', running: 'Processing in background' },
  { moved: 'Có người đã sửa từ lúc được hỏi, nên không làm như vậy được nữa.', done: 'Đã xong', back: 'Rút lại', rest: 'Đã duyệt', running: 'Đang thực hiện' },
)
const stamp = () => createElement(Moment, { name: 'approved', size: 28 })
/** Whether it went: not when somebody changed the thing in the meantime. */
export function useYes(): (deed: Deed, words?: string, seen?: true) => boolean {
  const box = useBox(), t = useT(), { toast } = useToast()
  return (deed, said, seen) => {
    if (deed.progress?.state === 'running') { toast({ type: 'info', title: `${t.running} ${deed.progress.done}/${deed.progress.total}` }); return false }
    if (deed.changes.length > ASYNC_DEED_THRESHOLD && !deed.undoes) {
      void agreeFast(box, deed, said, seen).then((how) => {
        if (how === 'read') go('yes', deed.id)
        else if (how === 'moved') toast({ title: t.moved })
        else if (how === 'running') toast({ type: 'info', title: `${t.running} 0/${deed.changes.length}` })
        else toast({ type: 'success', icon: stamp(), title: t.done })
      })
      return false
    }
    const how = agree(box, deed, said, seen), last = box.one('deed', deed.id)
    if (how === 'read') { go('yes', deed.id); return false }
    if (how === 'moved') toast({ title: t.moved })
    else if (last?.state === 'done') toast({ type: 'success', icon: stamp(), title: t.done, action: { label: t.back, onClick: () => { takeBack(box, last) } } })
    else toast({ type: 'success', icon: stamp(), title: t.rest })
    return how !== 'moved'
  }
}
