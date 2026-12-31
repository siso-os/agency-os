// origin: siso build. Pages a customer was asked to say yes to on their own page, from before papers were letters. One that still waits
// becomes a letter as they open it, and is signed like every other; one they said yes to stays as it was, and can be kept as a file. Pure.
import type { Box } from '../base/box.ts'
import type { Letter, Paper, Thread } from '../base/model.ts'
import { zoneOf } from '../calendar/times.ts'
import { moment, send } from './letters.ts'
import { pageAs } from './papers.ts'
import type { Sheet } from './sheet.ts'

export function asLetter(box: Box, thread: Thread, id: string, now: number): Letter | undefined {
  const one = thread.papers?.[id]
  if (!one || one.yes) return undefined
  return box.together(() => {
    const { handle, name } = thread.who, made = send(box, { of: 'doc', id, who: name, ...(handle?.includes('@') ? { email: handle } : {}), ...(thread.row ? { row: thread.row } : {}), thread: thread.id, sign: true, by: one.by }, now, pageAs(box, one.title, one.body))
    if (typeof made === 'string') return undefined
    const { [id]: _, ...rest } = thread.papers!
    box.patch('thread', thread.id, { papers: rest })
    return made
  })
}
/** With what was kept of their yes under it, and what was not. */
export function agreedPage(box: Box, { title, body, yes }: Paper): Sheet {
  const page = pageAs(box, title, body), when = yes ? moment(yes.at, page.lang, zoneOf(box)) : ''
  const words = !yes ? '' : page.lang === 'vi' ? `${yes.name} đã đồng ý trên trang riêng của mình lúc ${when}. Khi đó chưa lưu địa chỉ thiết bị và mã SHA-256.` : `${yes.name} agreed to this on their own page on ${when}. The address of their device and a SHA-256 were not kept then.`
  return words ? { ...page, blocks: [...page.blocks, { is: 'rule' }, { is: 'words', bits: [{ text: words }] }] } : page
}
