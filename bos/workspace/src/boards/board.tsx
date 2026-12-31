// origin: siso build. One board, over the whole sheet: a slim bar with its name and who drew on it, and under it nothing but the board.
import { Suspense } from 'react'
import { ArrowLeft, Copy, Ellipsis, Image as Picture, Link2, Lock, LockOpen, Star, Trash2, Undo2 } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, useToast } from '@siso-blocks/bos/ui'
import { late } from '../base/late.ts'
import { useBox, useMe } from '../base/box.ts'
import type { Board } from '../base/model.ts'
import { EditName, Faces, PickGround } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { go, to, words } from '../base/words.ts'
import { binBoard, copyBoard, fetchBoard, handsOf } from './making.ts'
import { Mini } from './mini.tsx'

const Draw = late(() => import('./draw.tsx'), 'large')
const useT = words(
  { all: 'Whiteboards', none: 'Untitled', name: 'The name of this board', star: 'Star', more: 'More', link: 'Copy the link', linked: 'Link copied', lock: 'Lock the board', unlock: 'Unlock', copy: 'Copy the board', copyOf: 'Copy of', bin: 'Throw away', back: 'Put it back', cover: 'Cover' },
  { all: 'Bảng trắng', none: 'Chưa đặt tên', name: 'Tên bảng', star: 'Đánh dấu sao', more: 'Thêm', link: 'Sao chép liên kết', linked: 'Đã sao chép', lock: 'Khoá bảng', unlock: 'Mở khoá', copy: 'Sao chép bảng', copyOf: 'Bản sao của', bin: 'Bỏ vào thùng rác', back: 'Khôi phục', cover: 'Ảnh bìa' },
)
export function BoardPage({ board }: { board: Board }) {
  const t = useT(), box = useBox(), { toast } = useToast(), guest = useMe().access === 'guest', off = !!box.still || !!board.locked || !!board.bin || guest, set = (part: Partial<Board>) => box.patch('board', board.id, part)
  return (
    <div className="ws-whiteboard">
      <header>
        <a data-up="" className="ws-tool" href={to('boards')} aria-label={t.all} title={t.all}><ArrowLeft aria-hidden="true" /></a>
        <h1><EditName value={board.title} label={t.name} placeholder={t.none} readOnly={off} onChange={(title) => set({ title })} /></h1>
        <Faces ids={handsOf(board)} size={26} most={4} />
        {board.bin ? <button type="button" className="ws-tool" onClick={() => fetchBoard(box, board.id)}><Undo2 aria-hidden="true" />{t.back}</button> : board.locked && !guest ? <button type="button" className="ws-tool" aria-label={t.unlock} onClick={() => set({ locked: undefined })}><Lock aria-hidden="true" /><span>{t.unlock}</span></button> : null}
        {off ? null : <Pop label={t.cover} align="end" className="ws-pop-grounds" trigger={<button type="button" className="ws-tool" aria-label={t.cover} title={t.cover}><Picture aria-hidden="true" /></button>}>{(close) => <PickGround value={board.cover} onPick={(cover) => { set({ cover }); close() }} />}</Pop>}
        <button type="button" className="ws-tool" aria-label={t.star} aria-pressed={!!board.star} onClick={() => set({ star: !board.star })}><Star aria-hidden="true" /></button>
        <DropdownMenu><DropdownMenuTrigger className="ws-tool" aria-label={t.more}><Ellipsis aria-hidden="true" /></DropdownMenuTrigger><DropdownMenuContent align="end" className="ws-menu">
          <DropdownMenuItem onClick={() => { void navigator.clipboard?.writeText(location.href).then(() => toast({ type: 'success', title: t.linked })) }}><Link2 />{t.link}</DropdownMenuItem>
          {guest ? null : <>
            <DropdownMenuItem onClick={() => set({ locked: board.locked ? undefined : true })}>{board.locked ? <LockOpen /> : <Lock />}{board.locked ? t.unlock : t.lock}</DropdownMenuItem>
            <DropdownMenuItem onClick={() => go('boards', copyBoard(box, board, `${t.copyOf} ${board.title || t.none}`).id)}><Copy />{t.copy}</DropdownMenuItem>
            {board.bin ? null : <DropdownMenuItem variant="destructive" onClick={() => { binBoard(box, board.id); go('boards') }}><Trash2 />{t.bin}</DropdownMenuItem>}</>}
        </DropdownMenuContent></DropdownMenu>
      </header>
      <Suspense fallback={<div className="ws-whiteboard-wait"><Mini drawn={board.drawn} pictures={board.pictures} /></div>}><Draw key={board.id} id={board.id} off={off} /></Suspense>
    </div>
  )
}
