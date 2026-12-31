// origin: siso build. Saying yes from a list: the act, what came of it in one line, and the way back while it is still possible.
import { createElement } from 'react'
import { useToast } from '@siso-blocks/ui'
import { Moment } from '../base/art.tsx'
import { useBox } from '../base/box.ts'
import type { Deed } from '../base/model.ts'
import { go, words } from '../base/words.ts'
import { agree, takeBack } from '../hands/answer.ts'

const useT = words(
  { moved: 'Somebody has changed it since it was asked, so it cannot be done like this any more.', done: 'Done', back: 'Take it back', rest: 'Your yes is in' },
  { moved: 'Có người đã sửa từ lúc được hỏi, nên không làm như vậy được nữa.', done: 'Đã xong', back: 'Rút lại', rest: 'Đã duyệt' },
)
const stamp = () => createElement(Moment, { name: 'approved', size: 28 })
/** Whether it went: not when somebody changed the thing in the meantime. */
export function useYes(): (deed: Deed, words?: string, seen?: true) => boolean {
  const box = useBox(), t = useT(), { toast } = useToast()
  return (deed, said, seen) => {
    const how = agree(box, deed, said, seen), last = box.one('deed', deed.id)
    if (how === 'read') { go('yes', deed.id); return false }
    if (how === 'moved') toast({ title: t.moved })
    else if (last?.state === 'done') toast({ type: 'success', icon: stamp(), title: t.done, action: { label: t.back, onClick: () => { takeBack(box, last) } } })
    else toast({ type: 'success', icon: stamp(), title: t.rest })
    return how !== 'moved'
  }
}
