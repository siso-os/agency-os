// origin: siso build. One page: a cover that runs up under the notches, an icon standing on its edge, the name, the writing, what is
// inside it, and what people said about it beside it.
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Archive, ArrowUpRight, BadgeCheck, Check, ChevronsLeftRight, ClipboardCopy, Copy, CornerDownRight, Download, Ellipsis, History, Image as Picture, Link2, List, Lock, LockOpen, MessageSquare, MoveVertical, PanelLeft, Pencil, Printer, Search, SmilePlus, Star, Trash2, Undo2, X } from 'lucide-react'
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, SkeletonText, useToast } from '@siso-blocks/bos/ui'
import { isOwnDrawing } from '../base/cover.ts'
import { late } from '../base/late.ts'
import { Mention } from './mention.tsx'
import { illuminate } from './light.ts'
import type { Passage } from './passages.ts'
import { useReadable } from './use-readable.ts'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useMe, usePeople } from '../base/box.ts'
import { WhoDid } from '../agents/who-did.tsx'
import { newId, type Doc, type Remark } from '../base/model.ts'
import { Glyph } from '../base/glyph.tsx'
import { NotHere } from '../base/nothing.tsx'
import { EditName, Faces, Ground, PickGround, PickIcon } from '../base/parts.tsx'
import type { SafeSaveStatus } from '../base/safe-save.ts'
import { SaveState } from '../base/save-state.tsx'
import { Pop } from '../base/pop.tsx'
import { count, go, keyed, to, usePath, when, words } from '../base/words.ts'
import { through } from '../apps/names.ts'
import { Begin } from './begin.tsx'
import type { PageEditor } from './blocks.tsx'
import { DocCard } from './card.tsx'
import { Find } from './find.tsx'
import { Due, Keep } from './keep.tsx'
import { nameOf } from '../base/links.ts'
import { fileName, pageMarkdown } from './md.ts'
import type { Block } from './write.ts'
import { Read } from './read.tsx'
import { askToRead, binDoc, copyDoc, fetchDoc, shelveDoc, shown, trail, under, unshelveDoc } from './pages.ts'
import { Shared } from './shared.tsx'
import { useOpened } from './use-sheet.ts'
import { linesOf, mentionsOf, textOf } from './write.ts'
import { Beside } from '../ways/beside.tsx'
import { mayWrite } from '../ways/ways.ts'
import { useInView } from './use-editor.ts'
import { useListen } from '@siso-blocks/bos'

const Editor = late(() => import('./editor.tsx'))
const useT = words(
  { only: 'Nobody else sees this', must: 'Everyone should read this', unmust: 'Nobody has to read this', asks: 'asks you to read', gone: 'This page is not here', goneLine: 'This page was removed or access changed. Choose All pages.', missingQuote: 'That sentence changed. The original quote is above.', jumpQuote: 'Go to quoted sentence', all: 'All pages', untitled: 'Untitled', name: 'The name of this page', icon: 'Icon and colour', addIcon: 'Add icon', addCover: 'Add cover', cover: 'Change cover', move: 'Move it', moveDone: 'Done', star: 'Star', starred: 'Starred', remarks: 'Comments', more: 'More', wide: 'Full width', narrow: 'Reading width', lock: 'Lock the page', unlock: 'Unlock the page', copy: 'Copy the page', copyOf: 'Copy of', link: 'Copy the link', linked: 'Link copied', bin: 'Throw away', edited: 'edited', locked: 'Locked. Unlock it to write.', thrown: 'This page is thrown away.', back: 'Put it back', inside: 'Inside this page', about: 'Mentioned in', say: 'Say something', send: 'Send', settle: 'Settled', settled: 'settled', none: 'No comments yet. Mark some words on the page and press the comment button, or write here.', shut: 'Close', on: 'On this page', pages: 'Pages', wordsCount: 'word|words', reopen: 'Open again', versions: 'Versions', find: 'Find and replace', markdown: 'Copy as Markdown', save: 'Save as Markdown', print: 'Print', copied: 'Copied', shelve: 'Put on the shelf', shelved: 'This page is on the shelf.', unshelve: 'Take it down', writes: 'write here' },
  { only: 'Không ai khác thấy trang này', must: 'Mọi người cần đọc trang này', unmust: 'Không bắt buộc đọc nữa', asks: 'mời bạn đọc', gone: 'Không có trang này', goneLine: 'Trang đã bị xoá hoặc quyền đã thay đổi. Chọn Tất cả trang.', missingQuote: 'Câu này đã thay đổi. Trích dẫn gốc ở trên.', jumpQuote: 'Đến câu được trích dẫn', all: 'Tất cả trang', untitled: 'Chưa đặt tên', name: 'Tên trang', icon: 'Biểu tượng và màu', addIcon: 'Thêm biểu tượng', addCover: 'Thêm ảnh bìa', cover: 'Đổi ảnh bìa', move: 'Dời ảnh', moveDone: 'Xong', star: 'Đánh dấu sao', starred: 'Đã đánh dấu', remarks: 'Bình luận', more: 'Thêm', wide: 'Rộng hết cỡ', narrow: 'Rộng vừa đọc', lock: 'Khoá trang', unlock: 'Mở khoá trang', copy: 'Sao chép trang', copyOf: 'Bản sao của', link: 'Sao chép liên kết', linked: 'Đã sao chép', bin: 'Bỏ vào thùng rác', edited: 'sửa', locked: 'Đã khoá. Mở khoá để viết.', thrown: 'Trang này đang ở thùng rác.', back: 'Khôi phục', inside: 'Bên trong trang này', about: 'Được nhắc ở', say: 'Viết bình luận', send: 'Gửi', settle: 'Đã xong', settled: 'đã xong', none: 'Chưa có bình luận. Bôi đen vài chữ rồi nhấn nút bình luận, hoặc viết ở đây.', shut: 'Đóng', on: 'Trong trang này', pages: 'Trang', wordsCount: 'từ', reopen: 'Mở lại', versions: 'Các phiên bản', find: 'Tìm và thay', markdown: 'Sao chép dạng Markdown', save: 'Lưu dạng Markdown', print: 'In', copied: 'Đã sao chép', shelve: 'Cất lên kệ', shelved: 'Trang này đang ở trên kệ.', unshelve: 'Lấy xuống', writes: 'được viết ở đây' },
)

export function DocPage({ id, onTree, passage }: { passage?: Passage; id: string; onTree: () => void }) {
  const doc = useReadable(true).find(one => one.id === id), t = useT()
  if (!doc) return <NotHere title={t.gone} line={t.goneLine} back={['docs']} backLabel={t.all} />
  return <Page key={id} doc={doc} passage={passage} onTree={onTree} />
}
function Page({ doc, onTree, passage }: { passage?: Passage; doc: Doc; onTree: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), people = usePeople(), all = useAll('doc'), me = useMe(), remarks = useAll('remark').filter((one) => one.on.of === 'doc' && one.on.id === doc.id)
  const scroll = useRef<HTMLDivElement>(null), [moving, setMoving] = useState(false), [picking, setPicking] = useState(false), [rail, setRail] = useState(false), [quote, setQuote] = useState(''), [turn, setTurn] = useState(0), [here, setHere] = useState(''), [finding, setFinding] = useState(false), [editor, setEditor] = useState<PageEditor | null>(null)
  const [saveState, setSaveState] = useState<SafeSaveStatus>({ state: 'saved' }), retrySave = useRef<(() => void) | null>(null)
  const by = people.get(doc.by), set = (part: Partial<Doc>) => box.patch('doc', doc.id, part), may = mayWrite(box, me, doc), off = !!box.still || !!doc.locked || !may
  const canWriteDoc = useCallback(() => { const cur = box.one('doc', doc.id), person = box.one('person', box.me); return !box.still && !!cur && !cur.locked && mayWrite(box, person, cur) }, [box, doc.id])
  const lines = useMemo(() => linesOf(doc.body), [doc.body]), heads = lines.filter((line) => line.type === 'heading' && line.text), blank = !lines.some((line) => line.text) && !(doc.body as { type: string }[]).some((one) => !['paragraph', 'heading'].includes(one.type))
  const kids = under(shown(all), doc.id), told = useMemo(() => all.filter((one) => !one.bin && one.id !== doc.id && mentionsOf(one.body).includes(`doc:${doc.id}`)), [all, doc.id]), open = remarks.filter((one) => !one.done && !one.under)
  useInView(scroll, heads.map((line) => line.id), useCallback((line: string) => setHere(line), []))
  const jump = (line: string) => scroll.current?.querySelector(`[data-id="${CSS.escape(line)}"]`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
  const [place, page, target, block] = usePath()
  useEffect(() => {
    if (editor && place === 'docs' && page === doc.id && target === 'block' && block) jump(block)
  }, [editor, place, page, doc.id, target, block])
  useEffect(() => {
    if (!editor || !passage) return
    const frame = requestAnimationFrame(() => {
      if (scroll.current && !illuminate(scroll.current, passage)) jump(passage.block)
    })
    return () => cancelAnimationFrame(frame)
  }, [editor, passage])
  useOpened(doc)
  useListen('keydown', (event) => { if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return; if (event.key === 'f') { event.preventDefault(); setFinding(true) } else if (event.key === 'p') { event.preventDefault(); go('print', 'doc', doc.id) } })
  const outline = heads.map((line) => <button key={line.id} type="button" data-level={line.level} data-on={here === line.id || undefined} onClick={() => jump(line.id)}><span>{line.text}</span><i /></button>)
  const asMarkdown = () => pageMarkdown(doc.title, doc.body as Block[], nameOf(box))
  const saveMarkdown = () => { const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([asMarkdown()], { type: 'text/markdown' })); link.download = `${fileName(doc.title)}.md`; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1_000) }
  const anchor = useRef<string | undefined>(undefined)
  const remark = useCallback((said: string, block?: string) => { anchor.current = block; setQuote(said); setRail(true) }, [])
  const follow = (one: Quoted) => {
    if (!one.quote || !scroll.current || !illuminate(scroll.current, { block: one.quoteBlock ?? '', words: [one.quote] }, true)) return false
    if (!scroll.current.clientHeight) setRail(false)
    return true
  }
  return (
    <div className="ws-doc" data-rail={rail || undefined}>
      <div className="ws-doc-do">
        <button type="button" className="ws-only-phone" aria-label={t.pages} onClick={onTree}><PanelLeft aria-hidden="true" /></button>
        {heads.length > 1 ? <Pop label={t.on} align="end" className="ws-outline-pop" trigger={<button type="button" className="ws-doc-list" aria-label={t.on}><List aria-hidden="true" /></button>}>{(close) => <div onClick={close}>{outline}</div>}</Pop> : null}
        <Shared doc={doc} />
        <button type="button" aria-label={doc.star ? t.starred : t.star} aria-pressed={!!doc.star} onClick={() => set({ star: !doc.star })}><Star aria-hidden="true" /></button>
        <button type="button" aria-label={t.remarks} aria-pressed={rail} onClick={() => setRail(!rail)}><MessageSquare aria-hidden="true" />{open.length ? <b>{open.length}</b> : null}</button>
        <DropdownMenu><DropdownMenuTrigger aria-label={t.more}><Ellipsis aria-hidden="true" /></DropdownMenuTrigger><DropdownMenuContent align="end" className="ws-menu">
          <DropdownMenuItem onClick={() => go('docs', doc.id, 'versions')}><History />{t.versions}</DropdownMenuItem>
          <DropdownMenuItem onClick={() => setFinding(true)}><Search />{t.find}<kbd>{keyed('F')}</kbd></DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => { void navigator.clipboard?.writeText(location.href).then(() => toast({ type: 'success', title: t.linked })) }}><Link2 />{t.link}</DropdownMenuItem>
          <DropdownMenuItem onClick={() => { void navigator.clipboard?.writeText(asMarkdown()).then(() => toast({ type: 'success', title: t.copied })) }}><ClipboardCopy />{t.markdown}</DropdownMenuItem>
          <DropdownMenuItem onClick={saveMarkdown}><Download />{t.save}</DropdownMenuItem>
          <DropdownMenuItem onClick={() => go('print', 'doc', doc.id)}><Printer />{t.print}<kbd>{keyed('P')}</kbd></DropdownMenuItem>
          {may ? <><DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => set({ wide: !doc.wide })}><ChevronsLeftRight />{doc.wide ? t.narrow : t.wide}</DropdownMenuItem>
          <DropdownMenuItem onClick={() => { set({ locked: !doc.locked }); setTurn(turn + 1) }}>{doc.locked ? <LockOpen /> : <Lock />}{doc.locked ? t.unlock : t.lock}</DropdownMenuItem>
          <DropdownMenuItem onClick={() => { if (doc.must) set({ must: undefined }); else askToRead(box, doc, t.asks) }}><BadgeCheck />{doc.must ? t.unmust : t.must}</DropdownMenuItem></> : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={() => { const copy = copyDoc(box, doc.id, `${t.copyOf} ${doc.title || t.untitled}`); if (copy) go('docs', copy.id) }}><Copy />{t.copy}</DropdownMenuItem>
          {may ? <><DropdownMenuItem onClick={() => { if (doc.shelf) unshelveDoc(box, doc.id); else shelveDoc(box, doc.id) }}><Archive />{doc.shelf ? t.unshelve : t.shelve}</DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onClick={() => { binDoc(box, doc.id); go('docs', doc.parent ?? undefined) }}><Trash2 />{t.bin}</DropdownMenuItem></> : null}
        </DropdownMenuContent></DropdownMenu>
      </div>
      {finding ? <Find body={doc.body} root={scroll} editor={editor} off={off} onClose={() => { setFinding(false); editor?.focus() }} /> : null}
      <div className="ws-rise ws-doc-scroll" data-touch-reads="" ref={scroll}>
        <div className="ws-cover" data-none={!doc.cover || undefined} data-moving={moving || undefined} onPointerDown={(event) => { if (!moving) return; event.currentTarget.setPointerCapture(event.pointerId) }} onPointerMove={(event) => { if (moving && event.buttons) set({ coverAt: Math.max(0, Math.min(100, (doc.coverAt ?? 50) - event.movementY * .35)) }) }}>
          {doc.cover ? <Ground cover={doc.cover} at={doc.coverAt} deep /> : null}
          {doc.cover && !off ? <div className="ws-cover-do" data-kept={picking || undefined}>{moving ? <button type="button" onClick={() => setMoving(false)}><Check aria-hidden="true" />{t.moveDone}</button> : <>
            <Pop label={t.cover} align="end" className="ws-pop-grounds" onOpen={setPicking} trigger={<button type="button"><Picture aria-hidden="true" />{t.cover}</button>}>{(close) => <PickGround value={doc.cover} onPick={(cover) => { set({ cover, coverAt: 50 }); if (!cover) close() }} />}</Pop>
            {isOwnDrawing(doc.cover) ? null : <button type="button" onClick={() => setMoving(true)}><MoveVertical aria-hidden="true" />{t.move}</button>}</>}</div> : null}
        </div>
        <article className="ws-paper" data-wide={doc.wide || undefined}>
          {doc.bin ? <p className="ws-band"><Trash2 aria-hidden="true" />{t.thrown}<button type="button" onClick={() => fetchDoc(box, doc.id)}><Undo2 aria-hidden="true" />{t.back}</button></p> : null}
          {doc.shelf && !doc.bin ? <p className="ws-band" data-calm=""><Archive aria-hidden="true" />{t.shelved}{may ? <button type="button" onClick={() => unshelveDoc(box, doc.id)}><Undo2 aria-hidden="true" />{t.unshelve}</button> : null}</p> : null}
          <header>
            {doc.icon ? <PickIcon icon={doc.icon} label={t.icon} size={34} className="ws-doc-icon" onPick={(icon) => set({ icon })} /> : null}
            {off || (doc.icon && doc.cover) ? null : <div className="ws-doc-add">{doc.icon ? null : <button type="button" onClick={() => set({ icon: 'FileText:action' })}><SmilePlus aria-hidden="true" />{t.addIcon}</button>}{doc.cover ? null : <Pop label={t.addCover} className="ws-pop-grounds" trigger={<button type="button"><Picture aria-hidden="true" />{t.addCover}</button>}>{(close) => <PickGround value={doc.cover} onPick={(cover) => { if (cover) set({ cover, coverAt: 50 }); close() }} />}</Pop>}</div>}
            <h1><EditName value={doc.title} placeholder={t.untitled} label={t.name} readOnly={off} onChange={(title) => set({ title, by: box.me, at: Date.now() })} onEnter={() => { if (editor) editor.focus(); else scroll.current?.querySelector<HTMLElement>('.bn-editor')?.focus() }} /></h1>
            <p className="ws-doc-by">{trail(box, doc).map((one) => <a key={one.id} href={to('docs', one.id)}>{one.title || t.untitled}</a>)}{by ? <span><Who person={by} size={20} />{by.name} {t.edited} {when(doc.at)}</span> : null}<Keep doc={doc} may={may && !doc.locked} />{doc.only?.length === 1 ? <span><Lock aria-hidden="true" />{t.only}</span> : null}{doc.pen ? <span><Pencil aria-hidden="true" /><Faces ids={doc.pen} size={20} />{t.writes}</span> : null}{doc.locked ? <span><Lock aria-hidden="true" />{t.locked}</span> : null}<span>{count(textOf(doc.body).split(/\s+/).filter(Boolean).length, t.wordsCount)}</span><SaveState status={saveState} onRetry={() => retrySave.current?.()} /></p>
          </header>
          <Due doc={doc} may={may && !doc.locked} onGo={jump} />
          <Suspense fallback={<div className="ws-editor-wait"><SkeletonText lines={6} /></div>}>
            <Editor key={turn} id={doc.id} body={doc.body} readOnly={off} canWrite={canWriteDoc} onSaveState={setSaveState} onRetry={(fn) => { retrySave.current = fn }} onRemark={remark} onReady={setEditor} />
            {blank && !off ? <Begin doc={doc} onDone={() => setTurn(turn + 1)} /> : null}
            {doc.must && !doc.bin ? <Read doc={doc} may={may} /> : null}
            <Beside doc={doc} may={may} />
            {kids.length || told.length ? <footer className="ws-doc-foot">
              {kids.length ? <section><h2>{t.inside}</h2><div className="ws-cards" data-small="">{kids.map((one) => <DocCard key={one.id} doc={one} />)}</div></section> : null}
              {told.length ? <section><h2>{t.about}</h2><ul>{told.map((one) => <li key={one.id}><a href={to('docs', one.id)}><CornerDownRight aria-hidden="true" /><Glyph icon={one.icon} size={16} />{one.title || t.untitled}<ArrowUpRight aria-hidden="true" /></a></li>)}</ul></section> : null}
            </footer> : null}
            <WhoDid of="doc" id={doc.id} />
          </Suspense>
        </article>
      </div>
      {heads.length > 2 && !rail ? <nav className="ws-outline" aria-label={t.on}>{outline}</nav> : null}
      {rail ? <Remarks onJump={follow} quoteBlock={anchor.current} on={{ of: 'doc', id: doc.id }} remarks={remarks} quote={quote} onQuote={setQuote} onClose={() => { setRail(false); setQuote('') }} /> : null}
    </div>
  )
}

/** What people said about a page or a row: threads with an answer line, settled when done. */
type Quoted = Remark & { quoteBlock?: string }
export function Remarks({ on, remarks, quote, onQuote, onClose, quoteBlock, onJump }: { quoteBlock?: string; onJump?: (remark: Quoted) => boolean; on: Remark['on']; remarks: Remark[]; quote: string; onQuote: (quote: string) => void; onClose?: () => void }) {
  const box = useBox(), t = useT(), me = useMe(), people = usePeople(), [draft, setDraft] = useState(''), [answer, setAnswer] = useState<Record<string, string>>({}), [old, setOld] = useState(false)
  const [missing, setMissing] = useState('')
  const say = (said: string, part: Partial<Quoted> = {}) => { if (said.trim()) box.put('remark', { id: newId(), on, by: me.id, at: Date.now(), words: said.trim(), ...part }) }
  const heads = remarks.filter((one) => !one.under).sort((a, z) => z.at - a.at), shown = heads.filter((one) => old || !one.done), done = heads.filter((one) => one.done).length
  const one = (remark: Remark) => { const by = people.get(remark.by); return <div className="ws-said" key={remark.id}><Who person={by} size={26} /><div><b>{by?.name}</b><time>{remark.app ? `${through(remark.app, box.one('house', 'house')!.lang)}, ` : ''}{when(remark.at)}</time>{remark.quote ? onJump ? <>
    <button type="button" className="ws-quote-jump" title={t.jumpQuote} onClick={() => setMissing(onJump(remark) ? '' : remark.id)}><q>{remark.quote}</q><ArrowUpRight size={16} aria-hidden="true" /></button>
    {missing === remark.id && <small role="status">{t.missingQuote}</small>}
  </> : <q>{remark.quote}</q> : null}<p>{remark.words.split(/(@\[\w+:[^\]]+\])/g).map((part, index) => {
    const match = /^@\[(\w+):([^\]]+)\]$/.exec(part)
    return match ? <Mention key={index} of={match[1]!} id={match[2]!} /> : part
  })}</p></div></div> }
  return (
    <aside className="ws-remarks" aria-label={t.remarks}>
      <header><h2>{t.remarks}</h2>{done ? <button type="button" className="ws-quiet" aria-pressed={old} onClick={() => setOld(!old)}><Check aria-hidden="true" />{done} {t.settled}</button> : null}{onClose ? <button type="button" aria-label={t.shut} onClick={onClose}><X aria-hidden="true" /></button> : null}</header>
      <form onSubmit={(event) => { event.preventDefault(); say(draft, quote ? { quote, quoteBlock } : {}); setDraft(''); onQuote('') }}>
        {quote ? <q>{quote}<button type="button" aria-label={t.shut} onClick={() => onQuote('')}><X aria-hidden="true" /></button></q> : null}
        <textarea autoFocus={!!quote} key={quote} rows={2} value={draft} placeholder={t.say} aria-label={t.say} onChange={(event) => setDraft(event.target.value)} onKeyDown={(event) => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); event.currentTarget.form?.requestSubmit() } }} />
        {draft.trim() ? <Button size="sm" type="submit">{t.send}</Button> : null}
      </form>
      {shown.length ? <ol>{shown.map((head) => <li key={head.id} data-done={head.done || undefined}>{one(head)}{remarks.filter((sub) => sub.under === head.id).sort((a, z) => a.at - z.at).map(one)}
        <div className="ws-answer"><input value={answer[head.id] ?? ''} placeholder={t.say} aria-label={t.say} onChange={(event) => setAnswer({ ...answer, [head.id]: event.target.value })} onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) { say(answer[head.id] ?? '', { under: head.id }); setAnswer({ ...answer, [head.id]: '' }) } }} /><button type="button" className="ws-quiet" onClick={() => box.patch('remark', head.id, { done: !head.done })}><Check aria-hidden="true" />{head.done ? t.reopen : t.settle}</button></div></li>)}</ol> : <p className="ws-none">{t.none}</p>}
    </aside>
  )
}
