// origin: siso build. What people said about a page, a row or a piece made to order: threads with an answer line, settled when done.
import { useEffect, useRef, useState } from 'react'
import { ArrowUpRight, Check, Ellipsis, Pencil, Trash2, X } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, useToast } from '@siso-blocks/bos/ui'
import { Who } from '../agents/api.ts'
import { through } from '../apps/names.ts'
import { useBox, useHouse, useOne } from '../base/box.ts'
import type { Remark } from '../base/model.ts'
import { when, words } from '../base/words.ts'
import { Mention } from './mention.tsx'
import { remarkOn, rewrite } from './remark.ts'
import { Say } from './say.tsx'
import { useThreads } from './use-remarks.ts'

const useT = words(
  { remarks: 'Comments', shut: 'Close', say: 'Say something', reply: 'Answer', settle: 'Settled', settled: 'settled', reopen: 'Open again', none: 'No comments yet. Mark some words on the page and press the comment button, or write here.', missing: 'That sentence changed. The original quote is above.', jump: 'Go to quoted sentence', more: 'More', change: 'Change', bin: 'Delete', gone: 'Comment deleted', back: 'Undo', edited: 'changed' },
  { remarks: 'Bình luận', shut: 'Đóng', say: 'Viết bình luận', reply: 'Trả lời', settle: 'Đã xong', settled: 'đã xong', reopen: 'Mở lại', none: 'Chưa có bình luận. Bôi đen vài chữ rồi nhấn nút bình luận, hoặc viết ở đây.', missing: 'Câu này đã thay đổi. Trích dẫn gốc ở trên.', jump: 'Đến câu được trích dẫn', more: 'Thêm', change: 'Sửa', bin: 'Xoá', gone: 'Đã xoá bình luận', back: 'Hoàn tác', edited: 'đã sửa' },
)
export type Quoted = Remark & { quoteBlock?: string }

export function Remarks({ on, remarks, quote, onQuote, onClose, quoteBlock, onJump }: { quoteBlock?: string; onJump?: (remark: Quoted) => boolean; on: Remark['on']; remarks: Remark[]; quote: string; onQuote: (quote: string) => void; onClose?: () => void }) {
  const box = useBox(), t = useT(), { threads, done, old, setOld } = useThreads(remarks)
  return (
    <aside className="ws-remarks" aria-label={t.remarks}>
      <header><h2>{t.remarks}</h2>{done ? <button type="button" className="ws-quiet" aria-pressed={old} onClick={() => setOld(!old)}><Check aria-hidden="true" />{done} {t.settled}</button> : null}{onClose ? <button type="button" aria-label={t.shut} onClick={onClose}><X aria-hidden="true" /></button> : null}</header>
      {box.still ? null : <div className="ws-remarks-new">
        {quote ? <q>{quote}<button type="button" aria-label={t.shut} onClick={() => onQuote('')}><X aria-hidden="true" /></button></q> : null}
        <Say key={quote} on={on} label={t.say} focus={!!quote} onSay={(words) => { remarkOn(box, on, words, quote ? { quote, quoteBlock } as Partial<Quoted> : {}); onQuote('') }} />
      </div>}
      {threads.length ? <ol>{threads.map(({ head, answers }) => <li key={head.id} data-done={head.done || undefined}>
        <Said remark={head} stays={answers.length > 0} onJump={onJump} />{answers.map((one) => <Said key={one.id} remark={one} />)}
        <div className="ws-answer"><Say on={on} under={head.id} label={t.reply} onSay={(words) => remarkOn(box, on, words, { under: head.id })} /></div></li>)}</ol> : <p className="ws-none">{t.none}</p>}
    </aside>
  )
}

/** One comment. Whoever wrote it may change it, or take it away while nobody has answered it. */
function Said({ remark, stays, onJump }: { remark: Quoted; stays?: boolean; onJump?: (remark: Quoted) => boolean }) {
  const box = useBox(), t = useT(), { toast } = useToast(), { lang } = useHouse(), by = useOne('person', remark.by), [missing, setMissing] = useState(false), [changing, setChanging] = useState(false), head = !remark.under
  // The menu hands the caret to the words, and the words hand it back to the menu.
  const own = useRef<HTMLDivElement>(null), was = useRef(false)
  useEffect(() => { if (was.current && !changing) own.current?.querySelector<HTMLElement>('[aria-haspopup=menu]')?.focus(); was.current = changing }, [changing])
  const bin = () => { box.drop('remark', remark.id); toast({ type: 'success', title: t.gone, action: { label: t.back, onClick: () => { box.put('remark', remark) } } }) }
  return <div ref={own} className="ws-said" data-panel={remark.id}><Who person={by} size={26} /><div>
    {box.still ? null : <span className="ws-said-do">
      {remark.by === box.me ? <DropdownMenu><DropdownMenuTrigger aria-label={t.more} hidden={changing}><Ellipsis aria-hidden="true" /></DropdownMenuTrigger><DropdownMenuContent align="end" className="ws-menu" finalFocus={() => own.current?.querySelector('textarea') ?? true}>
        <DropdownMenuItem onClick={() => setChanging(true)}><Pencil />{t.change}</DropdownMenuItem>{stays ? null : <DropdownMenuItem variant="destructive" onClick={bin}><Trash2 />{t.bin}</DropdownMenuItem>}
      </DropdownMenuContent></DropdownMenu> : null}
      {head && !changing ? <button type="button" aria-pressed={!!remark.done} aria-label={remark.done ? t.reopen : t.settle} title={remark.done ? t.reopen : t.settle} onClick={() => box.patch('remark', remark.id, { done: !remark.done })}><Check aria-hidden="true" /></button> : null}
    </span>}
    <b>{by?.name}</b><time>{remark.app ? `${through(remark.app, lang)}, ` : ''}{when(remark.at)}</time>
    {remark.quote ? onJump ? <>
      <button type="button" className="ws-quote-jump" title={t.jump} onClick={() => setMissing(!onJump(remark))}><q>{remark.quote}</q><ArrowUpRight size={16} aria-hidden="true" /></button>
      {missing ? <small role="status">{t.missing}</small> : null}
    </> : <q>{remark.quote}</q> : null}
    {changing ? <Say on={remark.on} edit={remark} label={t.change} focus onSay={(words) => rewrite(box, remark, words)} onStop={() => setChanging(false)} /> : <p>{remark.words.split(/(@\[\w+:[^\]]+\])/g).map((part, index) => { const match = /^@\[(\w+):([^\]]+)\]$/.exec(part); return match ? <Mention key={index} of={match[1]!} id={match[2]!} /> : part })}{remark.edited ? <small title={when(remark.edited)}> ({t.edited})</small> : null}</p>}
  </div></div>
}
