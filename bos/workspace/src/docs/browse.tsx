import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { CommandPalette } from '@siso-blocks/bos/ui'
import { useListen } from '@siso-blocks/bos'
import { useBox, useMe, usePeople, useSaving } from '../base/box.ts'
import { Ground } from '../base/parts.tsx'
import type { Doc } from '../base/model.ts'
import { fold, go, when, words } from '../base/words.ts'
import { findDocs, personal, type Visit } from './passages.ts'
import { readableDocs, readableName } from './readable.ts'
import { useReadable } from './use-readable.ts'
import { opening } from './write.ts'

const useT = words(
  { find: 'Search titles and page text', hits: 'Pages', recent: 'Lately', private: 'Only you', named: 'Mentioned you', untitled: 'Untitled', none: 'No matches. Try fewer words.', offline: 'Offline. Searching this device.', retry: 'Retry', near: 'Closest matches. Check the spelling.', gone: 'Page unavailable. Choose another result.', clear: 'Clear search' },
  { find: 'Tìm trong tiêu đề và nội dung', hits: 'Trang', recent: 'Gần đây', private: 'Chỉ mình bạn', named: 'Nhắc đến bạn', untitled: 'Chưa đặt tên', none: 'Không tìm thấy. Thử bớt từ.', offline: 'Ngoại tuyến. Đang tìm trên thiết bị.', retry: 'Thử lại', near: 'Kết quả gần đúng. Kiểm tra chính tả.', gone: 'Trang không còn khả dụng. Chọn kết quả khác.', clear: 'Xoá tìm kiếm' },
)

export function Browse({ visit, query, change }: { visit: Visit; query: string; change(value: string): void }) {
  const t = useT(), box = useBox(), me = useMe(), people = usePeople(), saving = useSaving()
  const docs = useReadable()
  const [offline, setOffline] = useState(!navigator.onLine), [lost, setLost] = useState(false)
  useListen('offline', () => setOffline(true))
  useListen('online', () => setOffline(false))
  const root = useRef<HTMLDivElement>(null)
  const terms = useMemo(() => fold(query.trim()).split(/\s+/).filter(Boolean), [query])
  const hits = useMemo(() => terms.length ? findDocs(box, terms).sort((a, b) => b.worth - a.worth || b.doc.at - a.doc.at) : [], [terms, box, docs, people])
  const name = useMemo(() => readableName(box, docs), [box, docs])
  const latest = useMemo(() => personal(docs, me.id, box), [docs, me.id, box])
  const row = (doc: Doc, group: string, line: string) => ({
    id: group + '/' + doc.id, label: doc.title || t.untitled, description: line, inLine: true, group,
    icon: <Ground cover={doc.cover} icon={doc.icon ?? 'FileText'} at={doc.coverAt} />, note: [people.get(doc.by)?.name, when(doc.at)].filter(Boolean).join(' · '),
  })
  const items = terms.length ? hits.map(hit => row(hit.doc, t.hits, hit.line)) :
    (['recent', 'private', 'named'] as const).flatMap(key => latest[key].map(doc => row(doc, t[key], opening(doc.body, 70, name))))
  const groups = Object.fromEntries([t.hits, t.recent, t.private, t.named].map(label => [label, { look: 'tall' as const }]))
  const list = () => root.current?.querySelector('[role=listbox]')?.parentElement?.parentElement
  const previous = useRef(hits.map(hit => hit.doc.id))
  useEffect(() => {
    const visible = new Set(docs.map(doc => doc.id))
    if (previous.current.some(id => !visible.has(id))) setLost(true)
    previous.current = hits.map(hit => hit.doc.id)
  }, [hits, docs])
  useLayoutEffect(() => {
    const frame = requestAnimationFrame(() => {
      const sheet = root.current?.closest('.ws-sheet'), results = list()
      if (sheet) sheet.scrollTop = visit.top
      if (results) results.scrollTop = visit.list
    })
    return () => cancelAnimationFrame(frame)
  }, [visit])
  const close = () => { setLost(false); change('') }
  const similar = hits.length > 0 && hits.every(hit => hit.marks.some((word, i) => fold(word) !== terms[i]))
  const away = offline || saving.state === 'waiting'
  return <div className="ws-doc-search" data-searching={!!terms.length || undefined} data-empty={!items.length && !terms.length || undefined} ref={root}>
    <CommandPalette given items={items} groups={groups} label={t.find} placeholder={t.find} query={query}
      marks={similar ? hits[0]?.marks.join(' ') : query} emptyTitle={t.none} emptyHint=""
      onQueryChange={value => { setLost(false); change(value) }}
      onSelect={item => {
        const id = item.id.slice(item.id.indexOf('/') + 1)
        if (!readableDocs(box).some(doc => doc.id === id)) { setLost(true); return }
        visit.selected = id
        visit.passage = hits.find(hit => hit.doc.id === id)?.passage
        visit.top = root.current?.closest('.ws-sheet')?.scrollTop ?? 0
        visit.list = list()?.scrollTop ?? 0
        go('docs', id)
      }}
      notice={away || lost || similar ? <div role="status">{away ? <>{t.offline} <button className="ws-quiet" onClick={() => { setOffline(!navigator.onLine); box.retry() }}>{t.retry}</button></> : lost ? t.gone : t.near}</div> : undefined}
      footer={terms.length && !hits.length ? <button className="ws-quiet" onClick={close}>{t.clear}</button> : undefined} />
  </div>
}
