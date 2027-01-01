// origin: siso build. Search palette for notes, pages, handbook guides, and files in Knowledge OS.
import { useLayoutEffect, useRef } from 'react'
import { FileText } from 'lucide-react'
import { CommandPalette } from '@siso-blocks/bos/ui'
import { Ground } from '../base/parts.tsx'
import type { Doc } from '../base/model.ts'
import { go, when, words } from '../base/words.ts'
import { docSource, sourceLabel, type Visit } from './passages.ts'
import { useBrowse } from './use-browse.ts'
import { opening } from './write.ts'

const useT = words(
  { find: 'Search notes, pages, handbook, and files', hits: 'Results', recent: 'Lately', private: 'Only you', named: 'Mentioned you', untitled: 'Untitled', none: 'No matches. Try fewer words.', offline: 'Offline. Searching this device.', retry: 'Retry', near: 'Closest matches. Check the spelling.', gone: 'Page unavailable. Choose another result.', clear: 'Clear search', file: 'File' },
  { find: 'Tìm ghi chú, trang, sổ tay và tệp', hits: 'Kết quả', recent: 'Gần đây', private: 'Chỉ mình bạn', named: 'Nhắc đến bạn', untitled: 'Chưa đặt tên', none: 'Không tìm thấy. Thử bớt từ.', offline: 'Ngoại tuyến. Đang tìm trên thiết bị.', retry: 'Thử lại', near: 'Kết quả gần đúng. Kiểm tra chính tả.', gone: 'Trang không còn khả dụng. Chọn kết quả khác.', clear: 'Xoá tìm kiếm', file: 'Tệp' },
)

export function Browse({ visit, query, change }: { visit: Visit; query: string; change(value: string): void }) {
  const t = useT(), root = useRef<HTMLDivElement>(null)
  const { lang, people, terms, hits, fileHits, name, latest, lost, setLost, similar, away, stillReadable, retry } = useBrowse(query)
  const row = (doc: Doc, group: string, line: string) => ({
    id: group + '/' + doc.id,
    label: doc.title || t.untitled,
    description: line,
    inLine: true,
    group,
    icon: <Ground cover={doc.cover} icon={doc.icon ?? 'FileText'} at={doc.coverAt} />,
    note: [sourceLabel(docSource(doc), lang), people.get(doc.by)?.name, when(doc.at)].filter(Boolean).join(' · '),
  })
  const docItems = terms.length
    ? hits.map(hit => row(hit.doc, t.hits, hit.line))
    : (['recent', 'private', 'named'] as const).flatMap(key => latest[key].map(doc => row(doc, t[key], opening(doc.body, 70, name))))
  const fileItems = fileHits.map(({ file, at }) => ({
    id: `file:${file.id}`,
    label: file.name,
    description: file.type || t.file,
    inLine: true,
    group: t.hits,
    icon: <span className="ws-ground ws-know-file-tile"><FileText aria-hidden="true" /></span>,
    note: [sourceLabel('file', lang), when(at)].filter(Boolean).join(' · '),
  }))
  const items = terms.length ? [...docItems, ...fileItems] : []
  const groups = Object.fromEntries([t.hits, t.recent, t.private, t.named].map(label => [label, { look: 'tall' as const }]))
  const list = () => root.current?.querySelector('[role=listbox]')?.parentElement?.parentElement
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => {
      const sheet = root.current?.closest('.ws-sheet'), results = list()
      if (sheet) sheet.scrollTop = visit.top
      if (results) results.scrollTop = visit.list
    })
    return () => cancelAnimationFrame(frame)
  }, [visit])
  const close = () => { setLost(false); change('') }
  return <div className="ws-doc-search" data-searching={!!terms.length || undefined} data-empty={!items.length || undefined} ref={root}>
    <CommandPalette given items={items} groups={groups} label={t.find} placeholder={t.find} query={query}
      marks={similar ? hits[0]?.marks.join(' ') : query} emptyTitle={t.none} emptyHint=""
      onQueryChange={value => { setLost(false); change(value) }}
      onSelect={item => {
        if (item.id.startsWith('file:')) { go('files', item.id.slice(5)); return }
        const id = item.id.slice(item.id.indexOf('/') + 1)
        if (!stillReadable(id)) { setLost(true); return }
        visit.selected = id
        visit.passage = hits.find(hit => hit.doc.id === id)?.passage
        visit.top = root.current?.closest('.ws-sheet')?.scrollTop ?? 0
        visit.list = list()?.scrollTop ?? 0
        go('docs', id)
      }}
      notice={away || lost || similar ? <div role="status">{away ? <>{t.offline} <button className="ws-quiet" onClick={retry}>{t.retry}</button></> : lost ? t.gone : t.near}</div> : undefined}
      footer={terms.length && !items.length ? <button className="ws-quiet" onClick={close}>{t.clear}</button> : undefined} />
  </div>
}
