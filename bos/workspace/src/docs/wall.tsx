// origin: siso build. One place for Knowledge: notes, company pages, handbook, and saved files — with source, privacy, and date on every item.
import { useMemo, useState } from 'react'
import { Archive, CalendarClock, Check, Ellipsis, FileText, FileUp, Lock, PanelLeft, Trash2, Undo2, UserCheck, UserRound, X } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, ToolRow, useToast } from '@siso-blocks/bos/ui'
import { Who } from '../agents/api.ts'
import { Browse } from './browse.tsx'
import { useReadable } from './use-readable.ts'
import { readableName } from './readable.ts'
import { docSource, readableKnowledgeFiles, sourceLabel, type Visit } from './passages.ts'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { useDrawn } from '../base/drawn.ts'
import { untrue } from '../base/facts.ts'
import { Glyph } from '../base/glyph.tsx'
import { Nothing } from '../base/nothing.tsx'
import type { Doc } from '../base/model.ts'
import { Ground, Head } from '../base/parts.tsx'
import { PickList, Pop } from '../base/pop.tsx'
import { pennedBy } from '../base/seen.ts'
import { count, go, to, when, words } from '../base/words.ts'
import { Starts } from './begin.tsx'
import { handOver, isDue, keeperOf } from './keeper.ts'
import { binDoc, hasRead, makeDoc, shelveDoc, shown, unshelveDoc } from './pages.ts'
import { privacyOf } from './share.ts'
import { opening } from './write.ts'

const useT = words(
  { docs: 'Knowledge', add: 'New note', pages: 'item|items', more: 'Options', covers: 'Large covers', tree: 'Pages', every: 'All', private: 'Only me', handbook: 'Handbook', files: 'Files', due: 'Review', shelf: 'Shelf', none: 'Nothing here yet', untitled: 'Untitled', mark: 'Mark', hand: 'Hand over', put: 'Put on the shelf', back: 'Back to Knowledge', bin: 'Throw away', chosen: 'chosen', clear: 'Clear', undo: 'Undo', did: 'Done', bring: 'Import file', again: 'Review', unread: 'Unread', readDone: 'Read', onlyMe: 'Only me', roles: 'Chosen positions', reading: 'Reading…', readFail: 'Read failed', openProposals: 'Proposals waiting', courses: 'Courses', fileItem: 'File' },
  { docs: 'Kiến thức', add: 'Ghi chú mới', pages: 'mục', more: 'Tuỳ chọn', covers: 'Ảnh bìa lớn', tree: 'Mục lục', every: 'Tất cả', private: 'Chỉ mình tôi', handbook: 'Sổ tay', files: 'Tệp', due: 'Xem lại', shelf: 'Lưu trữ', none: 'Chưa có mục nào', untitled: 'Chưa đặt tên', mark: 'Chọn', hand: 'Bàn giao', put: 'Cất lưu trữ', back: 'Trả về Kiến thức', bin: 'Bỏ vào thùng rác', chosen: 'đã chọn', clear: 'Bỏ chọn', undo: 'Hoàn tác', did: 'Đã xong', bring: 'Nhập tệp', again: 'Xem lại', unread: 'Chưa đọc', readDone: 'Đã đọc', onlyMe: 'Chỉ mình tôi', roles: 'Vị trí đã chọn', reading: 'Đang đọc…', readFail: 'Không đọc được', openProposals: 'Đề xuất đang chờ', courses: 'Khoá học', fileItem: 'Tệp' },
)
export type Heap = 'every' | 'private' | 'handbook' | 'files' | 'due' | 'shelf'
export function Wall({ visit, initialHeap = 'every', onTree, onBring }: { visit: Visit; initialHeap?: Heap; onTree: () => void; onBring: (files: File[]) => void }) {
  const box = useBox(), house = useHouse(), t = useT(), { toast } = useToast(), me = useMe(), people = usePeople(), rows = useAll('row'), amends = useAll('amend'), fileRows = useAll('file')
  const [heap, setHeap] = useState<Heap>(initialHeap), [asked, setAsked] = useState(visit.query), [covers, setCovers] = useState(false), [marked, setMarked] = useState<ReadonlySet<string>>(new Set())
  const all = useReadable(true), name = useMemo(() => readableName(box, all), [box, all])
  const standaloneFiles = useMemo(() => readableKnowledgeFiles(box).sort((a, z) => z.at - a.at), [box, fileRows, me.id])
  const heaps = useMemo(() => {
    const docs = shown(all).sort((a, z) => z.at - a.at)
    return {
      every: docs,
      private: docs.filter((one) => one.only?.length === 1 && one.only[0] === me.id),
      handbook: docs.filter((one) => (one.way !== undefined || !!one.must) && !one.course),
      files: docs.filter((one) => !!one.capture && one.capture.kind !== 'type'),
      due: docs.filter((one) => isDue(one) || untrue(box, one.body).length),
      shelf: all.filter((one) => one.shelf && !one.bin).sort((a, z) => z.shelf! - a.shelf!),
    }
  }, [all, rows, box, me.id])
  const unreadCount = useMemo(() => heaps.handbook.filter((one) => one.must && !hasRead(one, me.id)).length, [heaps.handbook, me.id])
  const courses = useMemo(() => shown(all).filter((one) => !!one.course), [all])
  const openAmends = useMemo(() => amends.filter((one) => one.state === 'open' && one.by !== me.id && all.some((doc) => doc.id === one.doc && pennedBy((of, id) => box.one(of, id), me, doc))), [amends, all, box, me])
  const [many, end] = useDrawn(`docs:${heap}`), docs = heaps[heap], some = docs.filter((one) => marked.has(one.id)), may = (doc: Doc) => pennedBy((of, id) => box.one(of, id), me, doc)
  const turn = (id: string) => { const next = new Set(marked); if (!next.delete(id)) next.add(id); setMarked(next) }, each = (run: () => void) => { box.together(run); setMarked(new Set()); toast({ type: 'success', title: t.did, action: { label: t.undo, onClick: () => box.undo() } }) }
  const countOf = (key: Heap) => key === 'files' ? heaps.files.length + standaloneFiles.length : heaps[key].length
  const totalCount = heaps.every.length + standaloneFiles.length
  const pickTab = (one: Heap) => { setHeap(one); setMarked(new Set()); go('docs', one === 'every' ? undefined : one) }
  return (
    <div className="ws-sheet">
      <Head title={t.docs} line={count(totalCount, t.pages)}><button type="button" className="ws-quiet ws-only-phone" onClick={onTree}><PanelLeft aria-hidden="true" />{t.tree}</button><label className="ws-quiet"><FileUp aria-hidden="true" />{t.bring}<input type="file" className="sr-only" multiple accept=".md,.markdown,.txt,.html,.htm,.docx" onChange={(event) => { onBring([...(event.target.files ?? [])]); event.target.value = '' }} /></label><Do icon={<FileText aria-hidden="true" />} label={t.add} onClick={() => go('docs', makeDoc(box, { only: [me.id] }).id)} /></Head>
      <Browse visit={visit} query={asked} change={value => { visit.query = value; visit.top = visit.list = 0; setAsked(value); setMarked(new Set()) }} />
      {!asked.trim() && <section className="ws-block ws-wall" data-compact={!covers || undefined}>
        <header><div role="tablist" aria-label={t.docs}>{(['every', 'private', 'handbook', 'files', 'due', 'shelf'] as const).map((one) => <button key={one} type="button" role="tab" aria-selected={heap === one} data-waits={(one === 'due' && heaps.due.length) || (one === 'handbook' && unreadCount) ? '' : undefined} onClick={() => pickTab(one)}>{t[one]}<small>{one === 'handbook' && unreadCount ? `${unreadCount}/${countOf(one)}` : countOf(one)}</small></button>)}</div>
          <button type="button" className="ws-quiet ws-cover-toggle" aria-pressed={covers} onClick={() => setCovers(!covers)}>{covers && <Check aria-hidden="true" />}{t.covers}</button>
          <DropdownMenu><DropdownMenuTrigger className="ws-quiet ws-cover-menu" aria-label={t.more}><Ellipsis aria-hidden="true" /></DropdownMenuTrigger>
            <DropdownMenuContent align="end"><DropdownMenuItem onClick={() => setCovers(!covers)}>{covers && <Check />}{t.covers}</DropdownMenuItem></DropdownMenuContent>
          </DropdownMenu>
        </header>
        {heap === 'handbook' && (openAmends.length > 0 || courses.length > 0) ? (
          <div className="ws-know-links">
            {openAmends.map((one) => <a key={one.id} href={to('ways', 'see', one.id)}>{t.openProposals}: {box.one('doc', one.doc)?.title || t.untitled}</a>)}
            {courses.map((one) => <a key={one.id} href={to('ways', 'course', one.id)}>{t.courses}: {one.title || t.untitled}</a>)}
          </div>
        ) : null}
        {docs.length || (heap === 'files' && standaloneFiles.length) ? (
          <ul data-marking={some.length ? '' : undefined}>
            {docs.slice(0, many).map((one) => {
              const keeper = people.get(keeperOf(one)), wrong = isDue(one) || (heap === 'due' && untrue(box, one.body).length > 0)
              const src = docSource(one), priv = privacyOf(one, me.id)
              const needsRead = one.must && !hasRead(one, me.id), doneRead = one.must && hasRead(one, me.id)
              const capState = one.capture?.status
              const snippet = one.capture?.extracted ? one.capture.extracted.slice(0, 100) : opening(one.body, 100, name)
              return <li key={one.id} data-on={marked.has(one.id) || undefined}>
                <a href={to('docs', one.id)} onClick={(event) => { if (some.length) { event.preventDefault(); if (may(one)) turn(one.id) } }}>
                  <Ground cover={one.cover} icon={one.icon ?? 'FileText'} at={one.coverAt} deep />
                  {covers && <Glyph icon={one.icon} size={16} tile />}
                  <b>{one.title || t.untitled}</b>
                  {!covers && <span>{snippet || one.capture?.sourceUrl || one.capture?.fileName || ''}</span>}
                  <small>
                    {!(priv === 'me' && src === 'note') ? <em className="ws-know-tag" data-tone={src}>{sourceLabel(src, house.lang)}</em> : null}
                    {priv === 'me' ? <em className="ws-know-priv" title={t.onlyMe}><Lock aria-hidden="true" />{t.onlyMe}</em> : priv === 'roles' ? <em className="ws-know-priv" title={t.roles}><UserCheck aria-hidden="true" />{t.roles}</em> : null}
                    {needsRead ? <em className="ws-know-wait">{t.unread}</em> : doneRead && heap === 'handbook' ? <em className="ws-know-ok">{t.readDone}</em> : null}
                    {capState === 'pending' || capState === 'reading' ? <em className="ws-know-wait">{t.reading}</em> : capState === 'failed' ? <em className="ws-know-fail">{t.readFail}</em> : null}
                    <Who person={keeper} size={18} />
                    {when(one.at)}
                    {wrong ? <em><CalendarClock aria-hidden="true" />{t.again}</em> : null}
                  </small>
                </a>
                {may(one) ? <button type="button" role="checkbox" aria-checked={marked.has(one.id)} aria-label={`${t.mark}: ${one.title || t.untitled}`} onClick={() => turn(one.id)}><Check aria-hidden="true" /></button> : null}
              </li>
            })}
            {heap === 'files' ? standaloneFiles.slice(0, 60).map((file) => (
              <li key={`file:${file.id}`}>
                <a href={to('files', file.id)}>
                  <span className="ws-ground ws-know-file-tile"><FileText aria-hidden="true" /></span>
                  <b>{file.name}</b>
                  {!covers && <span>{file.type || t.fileItem}</span>}
                  <small><em className="ws-know-tag" data-tone="file">{t.fileItem}</em>{when(file.at)}</small>
                </a>
              </li>
            )) : null}
          </ul>
        ) : <Nothing card="owl-seals-folder" scene="reading-room" title={t.none} under />}
        {docs.length > many ? <span ref={end} aria-hidden="true" /> : null}
      </section>}
      {heap === 'every' && !asked.trim() ? <Starts /> : null}
      {some.length ? <ToolRow className="ws-wall-do" label={`${some.length} ${t.chosen}`}><b>{some.length} {t.chosen}</b>
        <Pop label={t.hand} side="top" trigger={<button type="button"><UserRound aria-hidden="true" /><span>{t.hand}</span></button>}>{(close) => <PickList label={t.hand} items={[...people.values()].filter((one) => !one.left && one.access !== 'guest').map((one) => ({ id: one.id, label: one.name, line: one.role, mark: <Who person={one} size={26} /> }))} onPick={(keeper) => { close(); each(() => handOver(box, some.map((one) => one.id), keeper)) }} />}</Pop>
        {heap === 'shelf' ? <button type="button" onClick={() => each(() => { for (const one of some) unshelveDoc(box, one.id) })}><Undo2 aria-hidden="true" /><span>{t.back}</span></button> : <button type="button" onClick={() => each(() => { for (const one of some) shelveDoc(box, one.id) })}><Archive aria-hidden="true" /><span>{t.put}</span></button>}
        <button type="button" onClick={() => each(() => { for (const one of some) binDoc(box, one.id) })}><Trash2 aria-hidden="true" /><span>{t.bin}</span></button><button type="button" aria-label={t.clear} onClick={() => setMarked(new Set())}><X aria-hidden="true" /></button></ToolRow> : null}
    </div>
  )
}
