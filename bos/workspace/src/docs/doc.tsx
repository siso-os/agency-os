// origin: siso build. One page: a cover that runs up under the notches, an icon standing on its edge, the name, the writing, what is
// inside it, and what people said about it beside it.
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Archive, ArrowUpRight, BadgeCheck, Check, ChevronsLeftRight, ClipboardCopy, Copy, CornerDownRight, Download, Ellipsis, History, Image as Picture, List, Lock, LockOpen, MessageSquare, MoveVertical, PanelLeft, Pencil, Printer, Search, ShieldOff, SmilePlus, Star, Trash2, Undo2, X } from 'lucide-react'
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger, SkeletonText, useToast } from '@siso-blocks/bos/ui'
import { isOwnDrawing } from '../base/cover.ts'
import { late } from '../base/late.ts'
import { illuminate } from './light.ts'
import type { Passage } from './passages.ts'
import { useReadable } from './use-readable.ts'
import { useAll, useBox, useMe, usePeople } from '../base/box.ts'
import { LastHand, WhoDid } from '../agents/who-did.tsx'
import type { Doc } from '../base/model.ts'
import { Glyph } from '../base/glyph.tsx'
import { NotHere } from '../base/nothing.tsx'
import { EditName, Faces, Ground, PickGround, PickIcon } from '../base/parts.tsx'
import type { SafeSaveStatus } from '../base/safe-save.ts'
import { CopyLink } from '../base/copy-link.tsx'
import { SaveState } from '../base/save-state.tsx'
import { useHashQuery } from '../base/url-state.ts'
import { Pop } from '../base/pop.tsx'
import { count, go, keyed, to, usePath, words } from '../base/words.ts'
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
import { Remarks, type Quoted } from './remarks.tsx'
import { Shared } from './shared.tsx'
import { privacyOf } from './share.ts'
import { markCaptureRetry } from './capture-core.ts'
import { useOpened } from './use-sheet.ts'
import { linesOf, mentionsOf, textOf } from './write.ts'
import { Beside } from '../ways/beside.tsx'
import { mayWrite } from '../ways/ways.ts'
import { useInView } from './use-editor.ts'
import { useListen } from '@siso-blocks/bos'

const Editor = late(() => import('./editor.tsx'))
const useT = words(
  { only: 'Only me', roles: 'Chosen positions', everybody: 'Everybody', noAi: 'No AI', must: 'Everyone should read this', unmust: 'Nobody has to read this', asks: 'asks you to read', gone: 'This page is not here', goneLine: 'This page was removed or access changed. Choose All pages.', all: 'Knowledge', untitled: 'Untitled', name: 'The name of this page', icon: 'Icon and colour', addIcon: 'Add icon', addCover: 'Add cover', cover: 'Change cover', move: 'Move it', moveDone: 'Done', star: 'Star', starred: 'Starred', remarks: 'Comments', more: 'More', wide: 'Full width', narrow: 'Reading width', lock: 'Lock the page', unlock: 'Unlock the page', copy: 'Copy the page', copyOf: 'Copy of', bin: 'Throw away', edited: 'edited', locked: 'Locked. Unlock it to write.', thrown: 'This page is thrown away.', back: 'Put it back', inside: 'Inside this page', about: 'Mentioned in', shut: 'Close', on: 'On this page', pages: 'Pages', wordsCount: 'word|words', versions: 'Versions', find: 'Find and replace', markdown: 'Copy as Markdown', save: 'Save as Markdown', print: 'Print', copied: 'Copied', shelve: 'Put on the shelf', shelved: 'This page is on the shelf.', unshelve: 'Take it down', writes: 'write here', capReading: 'Reading in background…', capFailed: 'Could not read automatically', capKept: 'Original kept.', capRetry: 'Try reading again', capOpenFile: 'Open original', capOpenLink: 'Open link', capExtracted: 'Extracted text' },
  { only: 'Chỉ mình tôi', roles: 'Vị trí đã chọn', everybody: 'Mọi người', noAi: 'Không cho AI đọc', must: 'Mọi người cần đọc trang này', unmust: 'Không bắt buộc đọc nữa', asks: 'mời bạn đọc', gone: 'Không có trang này', goneLine: 'Trang đã bị xoá hoặc quyền đã thay đổi. Chọn Kiến thức.', all: 'Kiến thức', untitled: 'Chưa đặt tên', name: 'Tên trang', icon: 'Biểu tượng và màu', addIcon: 'Thêm biểu tượng', addCover: 'Thêm ảnh bìa', cover: 'Đổi ảnh bìa', move: 'Dời ảnh', moveDone: 'Xong', star: 'Đánh dấu sao', starred: 'Đã đánh dấu', remarks: 'Bình luận', more: 'Thêm', wide: 'Rộng hết cỡ', narrow: 'Rộng vừa đọc', lock: 'Khoá trang', unlock: 'Mở khoá trang', copy: 'Sao chép trang', copyOf: 'Bản sao của', bin: 'Bỏ vào thùng rác', edited: 'sửa', locked: 'Đã khoá. Mở khoá để viết.', thrown: 'Trang này đang ở thùng rác.', back: 'Khôi phục', inside: 'Bên trong trang này', about: 'Được nhắc ở', shut: 'Đóng', on: 'Trong trang này', pages: 'Trang', wordsCount: 'từ', versions: 'Các phiên bản', find: 'Tìm và thay', markdown: 'Sao chép dạng Markdown', save: 'Lưu dạng Markdown', print: 'In', copied: 'Đã sao chép', shelve: 'Cất lên kệ', shelved: 'Trang này đang ở trên kệ.', unshelve: 'Lấy xuống', writes: 'được viết ở đây', capReading: 'Đang đọc ngầm…', capFailed: 'Chưa tự đọc được', capKept: 'Bản gốc vẫn được giữ nguyên.', capRetry: 'Thử đọc lại', capOpenFile: 'Mở bản gốc', capOpenLink: 'Mở liên kết', capExtracted: 'Nội dung đã đọc được' },
)

export function DocPage({ id, onTree, passage }: { passage?: Passage; id: string; onTree: () => void }) {
  const doc = useReadable(true).find(one => one.id === id), t = useT()
  if (!doc) return <NotHere title={t.gone} line={t.goneLine} back={['docs']} backLabel={t.all} />
  return <Page key={id} doc={doc} passage={passage} onTree={onTree} />
}
function Page({ doc, onTree, passage }: { passage?: Passage; doc: Doc; onTree: () => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), people = usePeople(), all = useReadable(), me = useMe(), remarks = useAll('remark').filter((one) => one.on.of === 'doc' && one.on.id === doc.id)
  const priv = privacyOf(doc, me.id)
  const scroll = useRef<HTMLDivElement>(null), [moving, setMoving] = useState(false), [picking, setPicking] = useState(false), led = useHashQuery().get('said'), [rail, setRail] = useState(!!led), [quote, setQuote] = useState(''), [turn, setTurn] = useState(0), [here, setHere] = useState(''), [finding, setFinding] = useState(false), [editor, setEditor] = useState<PageEditor | null>(null)
  useEffect(() => { if (led) setRail(true) }, [led])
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
          <CopyLink href={to('docs', doc.id)} />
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
            <p className="ws-doc-by">{trail(box, doc).map((one) => <a key={one.id} href={to('docs', one.id)}>{one.title || t.untitled}</a>)}{by ? <LastHand of="doc" id={doc.id} by={by} at={doc.at} word={t.edited} /> : null}<Keep doc={doc} may={may && !doc.locked} />{priv === 'me' ? <span><Lock aria-hidden="true" />{t.only}</span> : priv === 'roles' ? <span>{t.roles}</span> : null}{doc.noAi ? <span className="ws-know-priv"><ShieldOff aria-hidden="true" />{t.noAi}</span> : null}{doc.pen ? <span><Pencil aria-hidden="true" /><Faces ids={doc.pen} size={20} />{t.writes}</span> : null}{doc.locked ? <span><Lock aria-hidden="true" />{t.locked}</span> : null}<span>{count(textOf(doc.body).split(/\s+/).filter(Boolean).length, t.wordsCount)}</span><SaveState status={saveState} onRetry={() => retrySave.current?.()} /></p>
          </header>
          {doc.capture && (doc.capture.fileId || doc.capture.sourceUrl || doc.capture.status !== 'done') ? (
            <section className="ws-capture-box" data-status={doc.capture.status}>
              <div className="ws-capture-head">
                {doc.capture.status === 'pending' || doc.capture.status === 'reading' ? <b>{t.capReading}</b> : doc.capture.status === 'failed' ? <b>{t.capFailed}</b> : null}
                {doc.capture.fileId ? <a className="ws-quiet" href={`/api/files/${doc.capture.fileId}`} target="_blank" rel="noreferrer">{t.capOpenFile}{doc.capture.fileName ? ` · ${doc.capture.fileName}` : ''}</a> : null}
                {doc.capture.sourceUrl && /^https?:\/\//i.test(doc.capture.sourceUrl) ? <a className="ws-quiet" href={doc.capture.sourceUrl} target="_blank" rel="noreferrer">{t.capOpenLink}</a> : null}
                {doc.capture.status === 'failed' && may ? <button type="button" className="ws-quiet" onClick={() => markCaptureRetry(box, doc)}>{t.capRetry}</button> : null}
              </div>
              {doc.capture.status === 'failed' ? <p className="ws-capture-err">{doc.capture.error || t.capKept}</p> : null}
              {doc.capture.extracted ? <details open={doc.capture.status === 'done'}><summary>{t.capExtracted}</summary><pre>{doc.capture.extracted}</pre></details> : null}
            </section>
          ) : null}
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
            <WhoDid of="doc" id={doc.id} above={by?.id} />
          </Suspense>
        </article>
      </div>
      {heads.length > 2 && !rail ? <nav className="ws-outline" aria-label={t.on}>{outline}</nav> : null}
      {rail ? <Remarks onJump={follow} quoteBlock={anchor.current} on={{ of: 'doc', id: doc.id }} remarks={remarks} quote={quote} onQuote={setQuote} onClose={() => { setRail(false); setQuote('') }} /> : null}
    </div>
  )
}
