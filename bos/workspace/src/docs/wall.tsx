// origin: siso build. Every page at once, as covers: who keeps it, how old it is, what waits and what nobody opens. Mark many and hand them over
// or put them on the shelf together.
import { useMemo, useState } from 'react'
import { Archive, CalendarClock, Check, Ellipsis, FileUp, PanelLeft, Plus, Trash2, Undo2, UserRound, X } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, ToolRow, useToast } from '@siso-blocks/bos/ui'
import { Who } from '../agents/api.ts'
import { Browse } from './browse.tsx'
import { useReadable } from './use-readable.ts'
import { readableName } from './readable.ts'
import type { Visit } from './passages.ts'
import { useAll, useBox, useMe, usePeople } from '../base/box.ts'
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
import { handOver, isDue, keeperOf, unread } from './keeper.ts'
import { binDoc, makeDoc, shelveDoc, shown, unshelveDoc } from './pages.ts'
import { opening } from './write.ts'

const useT = words(
  { docs: 'Docs', add: 'New page', pages: 'page|pages', more: 'Page options', covers: 'Large covers', tree: 'Pages', every: 'Every page', mine: 'Kept by me', due: 'To look at again', quiet: 'Nobody opens', shelf: 'On the shelf', find: 'Find a page', none: 'No pages here', untitled: 'Untitled', mark: 'Mark', hand: 'Hand over', put: 'Put on the shelf', back: 'Back to the pages', bin: 'Throw away', chosen: 'chosen', clear: 'Clear', clearFind: 'Clear search', undo: 'Undo', did: 'Done', bring: 'Bring in a file', again: 'Look again', never: 'Nobody has opened it' },
  { docs: 'Tài liệu', add: 'Trang mới', pages: 'trang', more: 'Tuỳ chọn trang', covers: 'Ảnh bìa lớn', tree: 'Trang', every: 'Tất cả trang', mine: 'Tôi phụ trách', due: 'Cần xem lại', quiet: 'Không ai mở', shelf: 'Trên kệ', find: 'Tìm trang', none: 'Không có trang nào', untitled: 'Chưa đặt tên', mark: 'Chọn', hand: 'Bàn giao', put: 'Cất lên kệ', back: 'Trả về các trang', bin: 'Bỏ vào thùng rác', chosen: 'đã chọn', clear: 'Bỏ chọn', clearFind: 'Xoá tìm kiếm', undo: 'Hoàn tác', did: 'Đã xong', bring: 'Đưa tệp vào', again: 'Xem lại', never: 'Chưa ai mở' },
)
type Heap = 'every' | 'mine' | 'due' | 'quiet' | 'shelf'
export function Wall({ visit, onTree, onBring }: { visit: Visit; onTree: () => void; onBring: (files: File[]) => void }) {
  const box = useBox(), t = useT(), { toast } = useToast(), me = useMe(), people = usePeople(), rows = useAll('row'), [heap, setHeap] = useState<Heap>('every'), [asked, setAsked] = useState(visit.query), [covers, setCovers] = useState(false), [marked, setMarked] = useState<ReadonlySet<string>>(new Set())
  const all = useReadable(true), name = useMemo(() => readableName(box, all), [box, all])
  const heaps = useMemo(() => {
    const docs = shown(all).sort((a, z) => z.at - a.at), now = Date.now()
    return { every: docs, mine: docs.filter((one) => keeperOf(one) === me.id), due: docs.filter((one) => isDue(one) || untrue(box, one.body).length), quiet: docs.filter((one) => unread(one, now)), shelf: all.filter((one) => one.shelf && !one.bin).sort((a, z) => z.shelf! - a.shelf!) }
  }, [all, rows, box, me.id])
  const [many, end] = useDrawn(`docs:${heap}`), docs = heaps[heap], some = docs.filter((one) => marked.has(one.id)), may = (doc: Doc) => pennedBy((of, id) => box.one(of, id), me, doc)
  const turn = (id: string) => { const next = new Set(marked); if (!next.delete(id)) next.add(id); setMarked(next) }, each = (run: () => void) => { box.together(run); setMarked(new Set()); toast({ type: 'success', title: t.did, action: { label: t.undo, onClick: () => box.undo() } }) }
  return (
    <div className="ws-sheet">
      <Head title={t.docs} line={count(heaps.every.length, t.pages)}><button type="button" className="ws-quiet ws-only-phone" onClick={onTree}><PanelLeft aria-hidden="true" />{t.tree}</button><label className="ws-quiet"><FileUp aria-hidden="true" />{t.bring}<input type="file" className="sr-only" multiple accept=".md,.markdown,.txt,.html,.htm,.docx" onChange={(event) => { onBring([...(event.target.files ?? [])]); event.target.value = '' }} /></label><Do icon={<Plus aria-hidden="true" />} label={t.add} onClick={() => go('docs', makeDoc(box).id)} /></Head>
      <Browse visit={visit} query={asked} change={value => { visit.query = value; visit.top = visit.list = 0; setAsked(value); setMarked(new Set()) }} />
      {!asked.trim() && <section className="ws-block ws-wall" data-compact={!covers || undefined}>
        <header><div role="tablist" aria-label={t.docs}>{(['every', 'mine', 'due', 'quiet', 'shelf'] as const).map((one) => <button key={one} type="button" role="tab" aria-selected={heap === one} data-waits={one === 'due' && heaps.due.length ? '' : undefined} onClick={() => { setHeap(one); setMarked(new Set()) }}>{t[one]}<small>{heaps[one].length}</small></button>)}</div>
          <button type="button" className="ws-quiet ws-cover-toggle" aria-pressed={covers} onClick={() => setCovers(!covers)}>{covers && <Check aria-hidden="true" />}{t.covers}</button>
          <DropdownMenu><DropdownMenuTrigger className="ws-quiet ws-cover-menu" aria-label={t.more}><Ellipsis aria-hidden="true" /></DropdownMenuTrigger>
            <DropdownMenuContent align="end"><DropdownMenuItem onClick={() => setCovers(!covers)}>{covers && <Check />}{t.covers}</DropdownMenuItem></DropdownMenuContent>
          </DropdownMenu>
        </header>
        {docs.length ? <ul data-marking={some.length ? '' : undefined}>{docs.slice(0, many).map((one) => { const keeper = people.get(keeperOf(one)), wrong = isDue(one) || (heap === 'due' && untrue(box, one.body).length > 0); return <li key={one.id} data-on={marked.has(one.id) || undefined}>
          <a href={to('docs', one.id)} onClick={(event) => { if (some.length) { event.preventDefault(); if (may(one)) turn(one.id) } }}><Ground cover={one.cover} icon={one.icon ?? 'FileText'} at={one.coverAt} deep />{covers && <Glyph icon={one.icon} size={16} tile />}<b>{one.title || t.untitled}</b>{!covers && <span>{opening(one.body, 100, name)}</span>}<small><Who person={keeper} size={18} />{when(one.at)}{wrong ? <em><CalendarClock aria-hidden="true" />{t.again}</em> : null}</small></a>
          {may(one) ? <button type="button" role="checkbox" aria-checked={marked.has(one.id)} aria-label={`${t.mark}: ${one.title || t.untitled}`} onClick={() => turn(one.id)}><Check aria-hidden="true" /></button> : null}</li> })}</ul> : <Nothing card="owl-seals-folder" scene="reading-room" title={t.none} under />}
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
