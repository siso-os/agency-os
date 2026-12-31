// origin: a partner's screen, taken over as code and set on the box. Where all of it comes from: a row for each supplier with how its lists are, how they come,
// when they were last read, how many of its codes are there, how many of those are none of ours, and only what is to be done now.
import { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { Plus } from 'lucide-react'
import { Button, SegmentedControl, formatNumber } from '@siso-blocks/bos/ui'
import { useMedia, type DeskColumn } from '@siso-blocks/bos/desk'
import { useBox } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { Top, Two } from '../base/list.tsx'
import { LookTable } from '../base/records.tsx'
import { SourceSheet } from './source.tsx'
import type { Work } from './work.ts'
import { go, to } from '../base/words.ts'
import { SellsRule } from './from-them.tsx'
import { NightRule } from './night-band.tsx'
import type { Waits } from './codes.tsx'
import { fill, momentOf, useT, type T } from './say.ts'
import { STATES, STATE_TONE, stateOf, stateWords, wayWords, whyWrong, type Source, type State } from './state.ts'
import type { May } from './use.ts'

export const howComes = (t: T, one: Source): string => { const ways = new Set(one.lists.map((each) => wayWords(t, each))); return ways.size > 1 ? t.both : [...ways][0] ?? t.byHandFile }
type SyncOffReason = 'no_key' | 'invalid_key' | 'no_sources'
/** Shows a plain-language notice when automatic Google Sheet sync is turned off on the server. */
export function SyncNotice() {
  const t = useT(), [reason, setReason] = useState<SyncOffReason | null>(null)
  useEffect(() => {
    if (typeof fetch !== 'function') return
    const stop = new AbortController()
    void fetch('/api/supply/sync', { credentials: 'same-origin', signal: stop.signal })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { enabled?: boolean; reason?: string } | null) => {
        if (!body || body.enabled !== false) return setReason(null)
        if (body.reason === 'no_key' || body.reason === 'invalid_key' || body.reason === 'no_sources') setReason(body.reason)
      })
      .catch(() => {})
    return () => { stop.abort() }
  }, [])
  if (!reason) return null
  return <p role="status" className="ws-sup-none">{reason === 'no_key' ? t.syncOffNoKey : reason === 'invalid_key' ? t.syncOffBadKey : t.syncOffNoSources}</p>
}
/** The codes of one supplier, on one heap. */
export type ToCodes = (heap: Waits, seller: string) => void
export function Sources({ work, all, now, may, head, open, toCodes }: { work: Work; all: readonly Source[]; now: number; may: May; head: HTMLElement | null; open: string | null; toCodes: ToCodes }) {
  const box = useBox(), t = useT(), wide = useMedia('(min-width: 768px)'), [only, setOnly] = useState<State | ''>(''), rows = only ? all.filter((one) => one.state === only) : [...all]
  const press = (does: () => void) => (event: { stopPropagation: () => void }) => { event.stopPropagation(); does() }
  const todo = (one: Source) => {
    const late = one.lists.find((each) => ['old', 'wrong', 'look'].includes(stateOf(each, now)))
    const link = one.lists.find((each) => each.way === 'link' && !each.off)
    // One thing at a time, the first that is worth doing.
    return ([
      late?.held && <Button key="held" size="sm" variant="outline" onClick={press(() => go('supply', 'sources', one.id))}>{t.lookAt}</Button>,
      late && (late.way === 'file' ? <Button key="file" size="sm" variant="outline" onClick={press(() => go('supply', 'sources', 'renew', late.id))}>{t.newFile}</Button> : <Button key="read" size="sm" variant="outline" onClick={press(() => { box.patch('supply', late.id, { ask: Date.now() }) })}>{t.readNow}</Button>),
      one.sure.length > 0 && <Button key="sure" size="sm" variant="outline" onClick={press(() => toCodes('sure', one.id))}>{fill(t.takeN2, { n: formatNumber(one.sure.length) })}</Button>,
      link && <Button key="pull" size="sm" variant="outline" disabled={stateOf(link, now) === 'read'} onClick={press(() => { box.patch('supply', link.id, { ask: Date.now() }) })}>{t.readNow}</Button>,
    ].filter(Boolean)[0])
  }
  const columns: DeskColumn<Source>[] = [
    { id: 'who', header: t.supplier, value: (one) => one.name, cell: (one) => <Two who={one.name} top={one.name} under={[...(one.lists.length > 1 ? [fill(t.nLists, { n: formatNumber(one.lists.length) })] : []), howComes(t, one)].join(' · ')} /> },
    { id: 'read', header: t.lastRead, phone: 'sub', value: (one) => one.read ?? 0, cell: (one) => { const badList = one.state === 'wrong' ? one.lists.find((each) => stateOf(each, now) === 'wrong') : undefined; return <span className="ws-sup-read"><span>{one.read ? momentOf(one.read, now) : t.never}</span>{one.state === 'ok' ? null : <small data-tone={STATE_TONE[one.state]}>{stateWords(t, one.state)}{badList ? ` · ${whyWrong(t, badList.reads.at(-1)?.wrong)}` : ''}</small>}</span> } },
    { id: 'here', header: t.left, numeric: true, phone: 'end', value: (one) => one.here, cell: (one) => (one.state === 'off' ? <span className="text-muted-foreground">—</span> : formatNumber(one.here)) },
    { id: 'apart', header: t.unmatchedIn, numeric: true, priority: 3, value: (one) => one.apart, cell: (one) => (one.state === 'off' ? <span className="text-muted-foreground">—</span> : <button type="button" className="ws-sup-count" aria-label={fill(t.pickN, { n: formatNumber(one.apart) })} disabled={!one.apart} onClick={press(() => toCodes('none', one.id))}>{formatNumber(one.apart)}</button>) },
    ...(may.write ? [{ id: 'todo', header: '', sortable: false, numeric: true, width: '12rem', cell: (one) => { const does = todo(one); return does ? <span data-row-go="">{does}</span> : null } }] satisfies DeskColumn<Source>[] : []),
  ]
  const left = all.filter((one) => STATES.some((each) => each !== 'ok' && each === one.state)), add = () => go('supply', 'sources', 'new')
  return (
    <section className="ws-sup-view">
      {head && may.write && wide ? createPortal(<Do icon={<Plus aria-hidden="true" />} label={t.addSource} onClick={add} />, head) : null}
      <Top figure={formatNumber(all.filter((one) => one.state !== 'off').length)} says={!left.length ? t.allFresh : left.length === 1 ? t.toCareOne : fill(t.toCare, { n: formatNumber(left.length) })} parts={left.length ? STATES.map((id) => { const n = all.filter((one) => one.state === id).length; return { id, sum: n, shown: formatNumber(n), says: stateWords(t, id).toLowerCase(), tone: STATE_TONE[id], go: () => setOnly(only === id ? '' : id) } }) : []} />
      <SyncNotice />
      {left.length && left.length < all.length ? <div className="dk-tools ws-work-line"><span className="ws-work-slide"><SegmentedControl label={t.sources} value={only} onValueChange={(to) => setOnly(to as State | '')} options={[{ value: '', label: `${t.all} ${formatNumber(all.length)}` }, ...STATES.filter((value) => value === only || all.some((one) => one.state === value)).map((value) => ({ value, label: `${stateWords(t, value)} ${formatNumber(all.filter((one) => one.state === value).length)}` }))]} /></span></div> : null}
      <LookTable<Source> label={t.sources} columns={columns} rows={rows} rowKey={(one) => one.id} columnFilters={false} maxHeight="none" state="ready" empty={{ title: t.noneSo }} look={{ title: one => one.name, href: one => to('supply', 'sources', one.id),
        detail: one => <SourceSheet one={one} work={work} now={now} may={may} toCodes={toCodes} /> }} activeKey={open} />
      <SellsRule /><NightRule />
      {may.write && !wide ? <div className="ws-sup-all"><Button onClick={add}>{t.addSource}</Button></div> : null}
    </section>
  )
}
