// origin: siso build. A board inside a page: the picture of it as it is now, and the way to it.
import { ArrowUpRight, Palette } from 'lucide-react'
import { useOne } from '../base/box.ts'
import { to, words } from '../base/words.ts'
import { Mini } from './mini.tsx'

const useT = words({ gone: 'This board was thrown away', none: 'Untitled' }, { gone: 'Bảng này đã bị xoá', none: 'Chưa đặt tên' })
export function LiveBoard({ id }: { id: string }) {
  const board = useOne('board', id), t = useT()
  if (!board || board.bin) return <p className="ws-page-link" data-gone="">{t.gone}</p>
  const title = board.title || t.none
  return <a className="ws-live-board" href={to('boards', id)} draggable={false}><b><Palette aria-hidden="true" />{title}<ArrowUpRight aria-hidden="true" /></b><Mini drawn={board.drawn} pictures={board.pictures} label={title} /></a>
}
