// origin: siso build. Everything that is with us because something is wrong with it: how many on top, and which of them wait for
// something; then the list, what is open first.
import { useState } from 'react'
import { Button, SearchInput, SegmentedControl, StateNotice } from '@siso-blocks/bos/ui'
import { best, DataTable, type DeskColumn } from '@siso-blocks/bos/desk'
import { useBox, useHouse } from '../base/box.ts'
import { Top, Two } from '../base/list.tsx'
import type { Claim } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { go } from '../base/words.ts'
import { fill } from '../base/money-say.ts'
import { day } from '../deliver/say.ts'
import { usePictures } from '../orders/things.tsx'
import { numbered } from '../till/said.ts'
import { isClaimLate, isOpen } from './claim.ts'
import { State } from './parts.tsx'
import { claimStatus, requestedWay, claimSays, useT } from './say.ts'
import { inCover, today } from './sold.ts'
import type { After } from './use.ts'

const waits = (one: Claim) => isOpen(one) && !!one.quote && !one.quote.said
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
export function Claims({ all: { claims, today: on } }: { all: After }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), pictures = usePictures(), [q, setQ] = useState(''), [show, setShow] = useState<'open' | 'all'>('open'), [only, setOnly] = useState(''), [view, setView] = useState<'list' | 'board'>('list')
  const open = claims.filter(isOpen), fits: Record<string, (one: Claim) => boolean> = { asked: (one) => one.state === 'asked', in: (one) => one.state === 'in' && !waits(one), seen: (one) => one.state === 'seen' && !waits(one), parts: (one) => one.state === 'parts' && !waits(one), yes: waits, ready: (one) => one.state === 'ready' }, some = (show === 'open' && !q.trim() ? open : claims).filter((one) => !only || fits[only]!(one)), rows = q.trim() ? best(q.trim(), some, (one) => ({ label: one.what, codes: [one.number, box.one('piece', one.piece)?.code, one.phone], more: [one.who, one.words] })) : some
  if (!claims.length) return <Nothing under scene="workshop-bench" title={t.noClaims} line={t.noClaimsLine}><Button variant="outline" onClick={() => go('after', 'new')}>{t.newClaim}</Button></Nothing>
  const part = (id: string, says: string, tone: 'warn' | 'action' | 'ok') => { const n = open.filter(fits[id]!).length; return { id, sum: n, shown: numbered(n), says, tone, go: () => { setShow('open'); setOnly(only === id ? '' : id) } } }
  const shownState = (one: Claim) => (waits(one) ? { label: cap(t.waitsYes), tone: 'warn' as const } : claimStatus(lang, one))
  const columns: DeskColumn<Claim>[] = [
    { id: 'what', header: t.which, sortable: false, value: (one) => one.what, cell: (one) => <Two picture={pictures(one.good) ?? ''} top={one.requested ? `${requestedWay(lang, one.requested.way)} · ${one.what}` : one.what} under={[one.who, one.number].filter(Boolean).join(' · ')} /> },
    { id: 'words', header: t.said, sortable: false, priority: 3, value: (one) => one.words, cell: (one) => <span className="ws-aft-short text-muted-foreground">{one.words}</span> },
    { id: 'pays', header: t.warranty.split(',')[0]!, sortable: false, priority: 2, value: (one) => (inCover(one) ? 0 : 1), cell: (one) => one.requested ? requestedWay(lang, one.requested.way) : <span className={inCover(one) ? 'text-ok' : 'text-muted-foreground'}>{inCover(one) ? t.ofUs : t.ofThem}</span> },
    { id: 'state', header: t.state, sortable: false, phone: 'end', value: (one) => shownState(one).label, cell: (one) => <State said={shownState(one)} /> },
    { id: 'day', header: t.day, sortable: true, priority: 2, value: (one) => one.day ?? today(box, one.at), cell: (one) => { const late = isClaimLate(one, on); return isOpen(one) && one.day ? <span className={late ? 'text-crit' : 'text-muted-foreground'}>{fill(late ? t.late : t.by, { d: day(one.day) })}</span> : <span className="text-muted-foreground">{day(today(box, one.steps.at(-1)?.at ?? one.at))}</span> } },
  ]
  const lanes: [string, string][] = [['asked', claimSays(lang, 'asked').label], ['in', claimSays(lang, 'in').label], ['seen', claimSays(lang, 'seen').label], ['yes', cap(t.waitsYes)], ['parts', claimSays(lang, 'parts').label], ['ready', claimSays(lang, 'ready').label]]
  return (
    <div className="ws-dlv-part">
      <Top figure={numbered(open.length)} says={open.length === 1 ? t.hereOne : t.here} parts={[part('asked', claimSays(lang, 'asked').label.toLowerCase(), 'warn'), part('in', claimSays(lang, 'in').label.toLowerCase(), 'action'), part('seen', claimSays(lang, 'seen').label.toLowerCase(), 'action'), part('yes', t.waitsYes, 'warn'), part('parts', claimSays(lang, 'parts').label.toLowerCase(), 'warn'), part('ready', claimSays(lang, 'ready').label.toLowerCase(), 'ok')]} />
      <div className="dk-tools" role="group" aria-label={t.claims}>
        <SearchInput value={q} onValueChange={setQ} label={t.find} placeholder={t.find} />
        <div className="ws-dlv-views">
          <SegmentedControl label={t.state} value={show} onValueChange={(to) => { setShow(to as 'open'); setOnly('') }} options={[{ value: 'open', label: `${t.open} ${numbered(open.length)}` }, { value: 'all', label: `${t.all} ${numbered(claims.length)}` }]} />
          <span className="ws-aft-view-toggle"><SegmentedControl label={t.filter} value={view} onValueChange={(to) => setView(to as 'list' | 'board')} options={[{ value: 'list', label: t.viewList }, { value: 'board', label: t.viewBoard }]} /></span>
        </div>
      </div>
      {!rows.length ? <StateNotice kind="no-results" title={t.none} action={<Button variant="outline" onClick={() => { setQ(''); setShow('all'); setOnly('') }}>{t.clear}</Button>} />
        : view === 'board' ? (
          <div className="ws-aft-board" role="region" aria-label={t.claims}>
            {lanes.map(([laneId, label]) => {
              const items = rows.filter(fits[laneId]!)
              return (
                <section key={laneId} className="ws-aft-lane">
                  <h3><span>{label}</span><b>{numbered(items.length)}</b></h3>
                  <ul>{items.map((one) => {
                    const late = isClaimLate(one, on)
                    return <li key={one.id}><button type="button" className="ws-aft-card" onClick={() => go('after', 'claim', one.id)}>
                      <b>{one.what}</b>
                      <small>{[one.who, one.number].filter(Boolean).join(' · ')}</small>
                      <footer><span className={inCover(one) ? 'text-ok' : 'text-muted-foreground'}>{inCover(one) ? t.ofUs : t.ofThem}</span>{one.day ? <span className={late ? 'text-crit' : 'text-muted-foreground'}>{fill(late ? t.late : t.by, { d: day(one.day) })}</span> : null}</footer>
                    </button></li>
                  })}</ul>
                </section>
              )
            })}
          </div>
        ) : <DataTable<Claim> label={t.claims} columns={columns} rows={rows} rowKey={(one) => one.id} columnFilters={false} state="ready" onOpen={(one) => go('after', 'claim', one.id)} />}
    </div>
  )
}
