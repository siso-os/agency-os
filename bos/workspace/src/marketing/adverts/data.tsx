// origin: a partner's screen, taken over as code and set on the box. Where the figures come from: a place to drop the report of an advert manager, what came
// of each file, and every advert with its newest day.
import { useMemo, useState } from 'react'
import { FileUp } from 'lucide-react'
import { useAll, useBox } from '../../base/box.ts'
import { dayKey } from '../../fields/values.ts'
import { blockedImports } from './history.ts'
import { Button, SearchInput, StateNotice, StatusBadge, formatNumber } from '@siso-blocks/bos/ui'
import { DataTable, best } from '@siso-blocks/bos/desk'
import type { Advert } from '../../base/model.ts'
import { dayWords } from '../../fields/values.ts'
import { Mark } from '../mark.tsx'
import { fill } from '../said.ts'
import { Of } from './results.tsx'
import { NAMED, useAdvertWords } from './said.ts'
import type { News } from './use-reports.ts'

export function Said({ news }: { news: News[] }) {
  const t = useAdvertWords(); if (!news.length) return null
  return <div className="ws-mk-news" role="status">{news.map((one, n) => ('refused' in one ? <StateNotice key={n} kind="error" title={fill(t.refused, { name: one.name })} why={fill(t[`e_${one.refused.wrong}`], 'row' in one.refused ? { row: one.refused.row, said: one.refused.said } : {})} />
    : <p key={n}>{one.took.added || one.took.changed ? fill(t.took, { name: one.name, rows: formatNumber(one.report.rows), from: dayWords(one.report.from), until: dayWords(one.report.until), added: formatNumber(one.took.added), changed: formatNumber(one.took.changed) }) : fill(t.same, { name: one.name })}{one.report.unsure ? ` ${t.unsure}` : ''}</p>))}</div>
}
export function Data({ adverts, may, busy, onFiles, onOpen, onUndo }: { onUndo: (file: string, id: string) => void; adverts: Advert[]; may: boolean; busy: boolean; onFiles: (files: FileList | null) => void; onOpen: (id: string) => void }) {
  const t = useAdvertWords(), [query, setQuery] = useState(''), [over, setOver] = useState(false), last = (one: Advert) => one.days.at(-1)?.day ?? ''
  const box = useBox(), history = useAll('adBatch'), locked = useMemo(() => blockedImports(box), [box, history, adverts]), batches = history.slice().sort((a,b) => b.at - a.at)
  const rows = best(query, [...adverts].sort((a, b) => last(b).localeCompare(last(a)) || a.name.localeCompare(b.name)), (one) => ({ label: one.name, more: [one.report?.platform ?? NAMED[one.net]] }))
  return (
    <div className="ws-mk-data">
      {may && batches.length ? <section className="ws-mk-part"><header><h2>{t.history}</h2><span>{t.changes}</span></header>
        <ul className="ws-mk-rows">{batches.map(one => {
          const blocked = locked.has(one.id)
          return <li key={one.id} className="ws-mk-out"><span><b>{one.file}</b><span>{dayWords(dayKey(one.at))} · {one.platform ?? NAMED[one.net]} · {one.added} / {one.changed}</span>{blocked ? <span>{t.e_blocked}</span> : null}</span>
            {one.undone ? <StatusBadge tone="quiet">{t.undone}</StatusBadge> : <Button variant="outline" disabled={busy || blocked} title={blocked ? t.e_blocked : t.undo} onClick={() => onUndo(one.file, one.id)}>{t.undo}</Button>}</li>
        })}</ul></section> : null}
      {adverts.length ? <section className="ws-mk-part"><header><h2>{t.adverts}</h2><span>{formatNumber(adverts.length)}</span></header>{adverts.length > 8 ? <div className="dk-tools"><SearchInput label={t.search} value={query} onValueChange={setQuery} placeholder={t.search} /></div> : null}
        <DataTable label={t.adverts} maxHeight="none" memoryKey="adverts-data" rows={rows} rowKey={(one) => one.id} columnFilters={false} onOpen={(one) => onOpen(one.id)} onClearFilters={() => setQuery('')} empty={{ title: t.none }} columns={[
          { id: 'name', header: t.advert, value: (one) => one.name, cell: (one) => <Of one={one} /> },
          { id: 'net', header: t.network, priority: 2, value: (one) => one.report?.platform ?? NAMED[one.net] },
          { id: 'days', header: t.days, numeric: true, value: (one) => one.days.length, cell: (one) => formatNumber(one.days.length) },
          { id: 'last', header: t.last, numeric: true, phone: 'end', value: last, cell: (one) => (last(one) ? dayWords(last(one)) : '–') },
          { id: 'state', header: t.state, priority: 3, value: (one) => (one.off ? t.off : t.running), cell: (one) => (one.off ? <StatusBadge tone="quiet">{t.off}</StatusBadge> : t.running) },
        ]} /></section> : null}
      <section className="ws-mk-part"><header><h2>{t.bring}</h2></header>
        {may ? <label className="ws-mk-drop" data-over={over || undefined} aria-busy={busy || undefined} onDragOver={() => setOver(true)} onDragLeave={() => setOver(false)} onDrop={() => setOver(false)}><FileUp aria-hidden="true" /><b>{busy ? t.reading : t.drop}</b><small>{t.kinds}</small><input type="file" className="sr-only" multiple accept=".csv,.tsv,.txt,.xlsx" onChange={(event) => { onFiles(event.target.files); event.target.value = '' }} /></label> : null}
        <ul className="ws-mk-from">{(['facebook', 'google', 'tiktok'] as const).map((net) => <li key={net}><Mark net={net} /><span>{t[`from_${net}`]}</span></li>)}</ul><p>{t.shopping}</p><p>{t.noWire}</p></section>
    </div>
  )
}
