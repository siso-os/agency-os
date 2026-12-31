// uihub: workspace-chat-catch-up
import { lazy, Suspense, useState } from 'react'
import { CornerDownRight, Send } from 'lucide-react'
import { CatchUp } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { useBox, usePeople } from '../base/box.ts'
import { hrefOf, nameOf } from '../base/links.ts'
import type { Message } from '../base/model.ts'
import { when, words } from '../base/words.ts'
import { Picture, readPlacement } from '../stickers/api.ts'
import { useCatchUp } from './use-catch-up.ts'
import { namesOut } from './draft.ts'
import { Files } from './files.tsx'
import { folded } from './note.ts'
import { roomName } from './rooms.ts'
import './catch-up.css'

const Living = lazy(() => import('@siso-blocks/bos/cards').then(({Living}) => ({default:Living})))
const useT = words({
  title:'Catch up', left:'{n} left', read:'Mark read', skip:'Skip', undo:'Undo', answer:'Reply', close:'Close',
  done:"You're all caught up", marked:'Marked read', fresh:'New' , review:'Review skipped', all:'Show all', folded:'Folded note', call:'Call', send:'Send',
  waiting:'Waiting to sync', again:'Try again', thread:'Thread', unread:'unread', more:'Show more', later:'Kept unread', sent:'Reply sent · Marked read',
}, {
  title:'Xem tin chưa đọc', left:'Còn {n}', read:'Đánh dấu đã đọc', skip:'Bỏ qua', undo:'Hoàn tác', answer:'Trả lời', close:'Đóng',
  done:'Bạn đã xem hết', marked:'Đã đọc', fresh:'Mới', review:'Xem lại tin đã bỏ qua', all:'Xem tất cả', folded:'Thư gấp', call:'Cuộc gọi', send:'Gửi',
  waiting:'Đang chờ đồng bộ', again:'Thử lại', thread:'Đoạn trả lời', unread:'chưa đọc', more:'Xem thêm', later:'Giữ chưa đọc', sent:'Đã gửi trả lời · Đã đọc',
})

function Snippet({one}: {one: Message}) {
  const box = useBox(), t = useT(), person = usePeople().get(one.by), [long, expand] = useState(false)
  const stickers = Object.keys(one.marks).filter(k => one.marks[k]?.length).map(readPlacement)
  const line = folded(one) ? t.folded : one.talked ? t.call : namesOut(one.words,nameOf(box)).words || (one.carries ? nameOf(box)(one.carries.of,one.carries.id) : '')
  return <article>
    <Who person={person} size={36}/>
    <div><b>{person?.name}</b> <time>{when(one.at)}</time>
      <p>{long ? line : line.slice(0,400)}{!long && line.length > 400 && <button onClick={() => expand(true)}>… {t.more}</button>}</p>
      {!folded(one) && <>{stickers.map((s,i) => s && <Picture key={i} id={s.id}/>)}{one.files?.length ? <Files ids={one.files}/> : null}</>}
    </div>
  </article>
}

export default function CatchDialog({close}: {close: () => void}) {
  const t = useT()
  const { box, people, current, card, context, replying, waiting, failed, shown, show, write, reply, review, move, act,
    left, total, unread, status, undo } = useCatchUp(t)
  return <CatchUp labels={t} current={current} total={total} left={left}
    status={status} writing={replying} close={close} move={move}
    read={() => act(true)} skip={() => act(false)} answer={() => write(current)} undo={undo}>
    {card ? <>
      <h2 id="catch-conversation"><a href={hrefOf(box,{of:'room',id:card.room.id,at:card.messages[0]!.id})}>{roomName(card.room,box.me,people)}</a></h2>
      <small>{card.messages.length} {t.unread}</small>
      {card.parent && <p className="bos-catch-parent"><CornerDownRight/>{t.thread} · {folded(card.parent) ? t.folded : card.parent.words.slice(0,90)}</p>}
      {context.length > 0 && <>
        <div className="bos-catch-before">{context.map(one => <Snippet key={one.id} one={one}/>)}</div>
        <div className="bos-catch-new">{t.fresh}</div>
      </>}
      {(shown === current ? card.messages : card.messages.slice(0,5)).map(one => <Snippet key={one.id} one={one}/>)}
      {shown !== current && card.messages.length > 5 && <button onClick={() => show(current)}>{t.all} ({card.messages.length})</button>}
      {failed && <button onClick={() => act(true)}>{t.again}</button>}
      {replying && <form ref={node => { if (node) node.scrollIntoView({block:'nearest'}) }} onSubmit={e => {
        e.preventDefault()
        const text = String(new FormData(e.currentTarget).get('answer')).trim()
        reply(text)
      }}><input name="answer" autoFocus aria-label={t.answer} placeholder={t.answer} required/><button aria-label={t.send}><Send/></button></form>}
    </> : <div className="bos-catch-end">
      {unread ? <button onClick={review}>{t.review} ({unread})</button>
        : <>
          <div className="bos-catch-picture"><Suspense fallback={null}><Living name="win-calm"/></Suspense></div>
          <h2>{t.done}</h2>
          {waiting && <small>{t.waiting}</small>}
        </>}
    </div>}
  </CatchUp>
}
