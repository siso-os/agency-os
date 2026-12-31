// origin: siso build. Whiteboards. Every board as a picture of what is on it; one opened fills the sheet.
import { useRef, useState } from 'react'
import { Copy, Ellipsis, PencilLine, Plus, Star, Trash2, Undo2 } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { DoLink } from '../base/do.tsx'
import type { Board } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { EditName, Faces, Ground, Head } from '../base/parts.tsx'
import { go, to, when, words } from '../base/words.ts'
import { BoardPage } from './board.tsx'
import { binBoard, copyBoard, fetchBoard, handsOf, live, makeBoard } from './making.ts'
import { Mini } from './mini.tsx'
import { READY, drawReady } from './ready.ts'
import './boards.css'

const useT = words(
  { title: 'Whiteboards', make: 'New board', ready: 'Start from one of these', empty: 'Empty board', none: 'Untitled', star: 'Star', rename: 'Rename', copy: 'Copy', copyOf: 'Copy of', bin: 'Throw away', more: 'More', thrown: 'Thrown away', nothing: 'Nothing is thrown away.', back: 'Put back', gone: 'This board is not here any more.', name: 'The name of this board' },
  { title: 'Bảng trắng', make: 'Bảng mới', ready: 'Bắt đầu từ một bảng có sẵn', empty: 'Bảng trống', none: 'Chưa đặt tên', star: 'Đánh dấu sao', rename: 'Đổi tên', copy: 'Sao chép', copyOf: 'Bản sao của', bin: 'Bỏ vào thùng rác', more: 'Thêm', thrown: 'Thùng rác', nothing: 'Thùng rác trống.', back: 'Khôi phục', gone: 'Bảng này không còn nữa.', name: 'Tên bảng' },
)
export default function Boards({ path: [id] }: { path: string[] }) {
  const t = useT(), all = useAll('board')
  if (!id) return <Every all={all} />
  if (id === 'new') return <div className="ws-sheet"><Head title={t.make} /><Ready /></div>
  if (id === 'bin') return <Bin all={all} />
  const board = all.find((one) => one.id === id)
  return board ? <BoardPage key={id} board={board} /> : <NotHere title={t.gone} back={['boards']} backLabel={t.title} />
}
function Every({ all }: { all: Board[] }) {
  const t = useT(), boards = live(all)
  return (
    <div className="ws-sheet">
      <Head title={t.title}>{all.some((one) => one.bin) ? <a className="ws-quiet" href={to('boards', 'bin')}><Trash2 aria-hidden="true" />{t.thrown}</a> : null}{boards.length ? <DoLink icon={<Plus aria-hidden="true" />} label={t.make} href={to('boards', 'new')} /> : null}</Head>
      {boards.length ? <ul className="ws-sketches">{boards.map((one) => <Card key={one.id} board={one} />)}</ul> : <Ready />}
      {boards.length && boards.length < 3 ? <section className="ws-block"><h2>{t.ready}</h2><Ready /></section> : null}
    </div>
  )
}
/** The cover somebody picked for it, or else what is drawn on it. */
const Look = ({ board }: { board: Board }) => (board.cover ? <Ground cover={board.cover} className="ws-sketch" /> : <Mini drawn={board.drawn} pictures={board.pictures} />)
function Card({ board }: { board: Board }) {
  const t = useT(), box = useBox(), [naming, setNaming] = useState(false), name = useRef<HTMLSpanElement>(null), title = board.title || t.none
  return (
    <li className="ws-sketch-card">
      <a href={to('boards', board.id)} aria-label={title} draggable={false}><Look board={board} /></a>
      <div>
        <span ref={name} onBlur={() => setNaming(false)}>{naming ? <EditName value={board.title} label={t.name} placeholder={t.none} onChange={(next) => box.patch('board', board.id, { title: next })} /> : <a className="ws-reach" href={to('boards', board.id)} tabIndex={-1}><b>{title}</b></a>}</span>
        <small>{when(board.at)}</small>
        <Faces ids={handsOf(board)} size={24} most={3} />
        <button type="button" className="ws-tool" aria-label={`${t.star}: ${title}`} aria-pressed={!!board.star} onClick={() => box.patch('board', board.id, { star: !board.star })}><Star aria-hidden="true" /></button>
        <DropdownMenu><DropdownMenuTrigger className="ws-tool" aria-label={`${t.more}: ${title}`}><Ellipsis aria-hidden="true" /></DropdownMenuTrigger><DropdownMenuContent align="end" className="ws-menu" finalFocus={() => name.current?.querySelector('textarea') ?? true}>
          <DropdownMenuItem onClick={() => setNaming(true)}><PencilLine />{t.rename}</DropdownMenuItem>
          <DropdownMenuItem onClick={() => copyBoard(box, board, `${t.copyOf} ${title}`)}><Copy />{t.copy}</DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onClick={() => binBoard(box, board.id)}><Trash2 />{t.bin}</DropdownMenuItem>
        </DropdownMenuContent></DropdownMenu>
      </div>
    </li>
  )
}
/** Boards somebody has already set out, each as the picture it opens as. */
function Ready() {
  const t = useT(), box = useBox(), { lang } = useHouse(), [drawn] = useState(() => READY.map((one) => drawReady(one, lang)))
  const begin = (part: Partial<Board>) => go('boards', makeBoard(box, part).id)
  return (
    <ul className="ws-sketches">
      <li className="ws-sketch-card"><button type="button" onClick={() => begin({})}><i><Plus aria-hidden="true" /></i><b>{t.empty}</b></button></li>
      {READY.map((one, n) => <li key={one.id} className="ws-sketch-card"><button type="button" onClick={() => begin({ title: one[lang], icon: one.icon, drawn: drawn[n]! })}><Mini drawn={drawn[n]!} /><b>{one[lang]}</b></button></li>)}
    </ul>
  )
}
function Bin({ all }: { all: Board[] }) {
  const t = useT(), box = useBox(), boards = all.filter((one) => one.bin).sort((a, z) => z.bin! - a.bin!)
  return (
    <div className="ws-sheet">
      <Head title={t.thrown} line={boards.length ? undefined : t.nothing}><a className="ws-quiet" href={to('boards')}>{t.title}</a></Head>
      <ul className="ws-sketches">{boards.map((one) => <li key={one.id} className="ws-sketch-card" data-thrown=""><a href={to('boards', one.id)} aria-label={one.title || t.none}><Look board={one} /></a><div><span><b>{one.title || t.none}</b></span><small>{when(one.bin!)}</small><button type="button" className="ws-tool" onClick={() => { fetchBoard(box, one.id); go('boards') }}><Undo2 aria-hidden="true" />{t.back}</button></div></li>)}</ul>
    </div>
  )
}
