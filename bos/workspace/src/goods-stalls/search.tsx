// origin: siso build. Short, phone-first search-rank board: own rank, four numbers (low, middle, high, shops), our price, and age.
// Pure presentation: all ranking, filtering, access checks, and cost gating stay in ../prices/search-board.ts.
import { useMemo, useState } from 'react'
import { ChevronDown, SlidersHorizontal } from 'lucide-react'
import { Button, Field, Input, SearchInput, StateNotice, Switch, formatCount, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { Chips, Sheet } from '@siso-blocks/bos/desk'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { Bar } from '../base/page-bar.tsx'
import { Picture } from '../base/picture.tsx'
import { go } from '../base/words.ts'
import { minor } from '../money/index.ts'
import { PriceEdit } from '../prices/door.tsx'
import { ageWords, buildSearchBoard, normalizeDomains, resolveSearchConfig, type SearchBoardRow } from '../prices/door.ts'
import { useMayChange, useThings } from '../goods/index.ts'
import { cardMetaText, useSearchT, type SearchSaid } from './search-words.ts'
import './search.css'

type Filter = 'all' | 'above' | 'ranked' | 'key'

const REASON_KEY: Record<string, keyof SearchSaid> = {
  shop_minh: 'reasonShopMinh',
  trung_shop: 'reasonTrungShop',
  khac_sp: 'reasonKhacSp',
  khong_ma: 'reasonKhongMa',
  khong_gia: 'reasonKhongGia',
  het_hang: 'reasonHetHang',
  tin_thap: 'reasonTinThap',
}

export default function SearchBoardPage() {
  const t = useSearchT()
  const box = useBox()
  const house = useHouse()
  const me = useMe()
  const things = useThings()
  const mayChange = useMayChange()
  const { toast } = useToast()
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [picked, setPicked] = useState<string | null>(null)
  const [editingPrice, setEditingPrice] = useState(false)
  const [priceBefore, setPriceBefore] = useState<unknown>(undefined)

  const board = useMemo(() => buildSearchBoard(box, things, me, Date.now(), filter, query), [box, things, me, house.rivalSearch, filter, query])
  const selected = picked ? board.items.find((one) => one.thing.id === picked) : undefined
  const money = (v: number | null | undefined, currency: string) => (v === null || v === undefined ? '–' : minor(v, currency, currency === house.currency, true))
  const cardCode = (item: SearchBoardRow) => {
    const code = item.code ?? item.thing.code
    return item.ageMs !== null && code ? `${code} · ${ageWords(item.ageMs, house.lang)}` : code || (item.ageMs !== null ? ageWords(item.ageMs, house.lang) : '')
  }

  if (!board.allowed) return <div className="ws-sheet"><StateNotice kind="empty" title={t.denied} /></div>

  const toggleKey = (item: SearchBoardRow) => {
    const prev = item.row.rivalSearch ?? {}
    box.patch('row', item.row.id, { rivalSearch: { ...prev, key: !item.key } })
  }
  const askCheck = (item: SearchBoardRow) => {
    const prev = item.row.rivalSearch ?? {}
    box.patch('row', item.row.id, { rivalSearch: { ...prev, ask: { by: me.id, at: Date.now() } } })
    toast({ type: 'success', title: t.asked })
  }
  const priceField = selected?.table.sell?.price ? selected.table.fields.find((f) => f.id === selected.table.sell!.price) : undefined
  const canEditPrice = Boolean(selected && priceField && mayChange(selected.table, selected.row))

  return (
    <div className="ws-sheet gs-search">
      <Bar title={t.title} say={t.title} back={{ at: ['goods', 'others'], label: t.back }} />
      {board.canManage ? <SettingsPanel t={t} /> : null}
      <div className="dk-tools gs-tools">
        <SearchInput label={t.find} placeholder={t.search} value={query} onValueChange={setQuery} />
        <div className="gs-chips">
          <Chips
            label={t.title}
            value={filter}
            onValueChange={(next: string) => setFilter(next as Filter)}
            options={[
              { value: 'all', label: t.fAll },
              { value: 'above', label: t.fAbove, count: board.counts.above },
              { value: 'ranked', label: t.fRanked, count: board.counts.ranked },
              { value: 'key', label: t.fKey },
            ]}
          />
        </div>
      </div>
      {board.items.length ? (
        <ul className="gs-list">
          {board.items.map((item) => {
            const side = item.position.side
            const sideLabel = side === 'above' ? t.above.replace('{p}', formatNumber(item.position.gapPct ?? 0))
              : side === 'below' ? t.below.replace('{p}', formatNumber(Math.abs(item.position.gapPct ?? 0)))
                : side === 'inside' ? t.inside : t[item.state]
            const hasNumbers = item.numbers.shops > 0
            const hasResults = item.results.length > 0
            const badgeText = item.ownRank !== null ? t.rank.replace('{n}', String(item.ownRank))
              : hasResults ? t.notRanked
                : item.state === 'khong_ma' ? t.noCodeShort : item.state === 'khong_dem' ? t.nothingShort : t.pendingShort
            const meta = cardMetaText(
              t,
              item.lastOutcome,
              board.canSeeCost && item.cost !== undefined ? money(item.cost, item.thing.currency) : null,
            )
            return (
              <li key={item.thing.id}>
                <button type="button" className="gs-card" onClick={() => { setEditingPrice(false); setPicked(item.thing.id) }}>
                  <div className="gs-card-top">
                    <Picture src={item.thing.pictures[0]} name="" />
                    <span className="gs-name">
                      <b>{item.thing.name}</b>
                      <small>{cardCode(item)}</small>
                    </span>
                    <span className="gs-rank" data-state={item.ownRank !== null ? 'ranked' : hasResults ? 'miss' : 'idle'}>
                      {badgeText}
                    </span>
                  </div>
                  {hasNumbers ? (
                    <dl className="gs-nums">
                      <div><dt>{t.low}</dt><dd>{money(item.numbers.low, item.thing.currency)}</dd></div>
                      <div><dt>{t.mid}</dt><dd>{money(item.numbers.mid, item.thing.currency)}</dd></div>
                      <div><dt>{t.high}</dt><dd>{money(item.numbers.high, item.thing.currency)}</dd></div>
                      <div className="gs-nums-shops"><dt>{t.shops}</dt><dd>{formatNumber(item.numbers.shops)}</dd></div>
                      <div className="gs-nums-ours"><dt>{t.ours}</dt><dd>{money(item.ourPrice, item.thing.currency)}</dd></div>
                    </dl>
                  ) : (
                    <div className="gs-empty-line">
                      <span>{t.ours}: <b>{money(item.ourPrice, item.thing.currency)}</b></span>
                    </div>
                  )}
                  <div className="gs-foot">
                    <span className="gs-side" data-side={side ?? item.state}>{sideLabel}</span>
                    {meta.text ? (
                      <span className="gs-meta" data-warn={meta.warn ? 'yes' : undefined}>
                        {meta.text}
                      </span>
                    ) : null}
                  </div>
                </button>
              </li>
            )
          })}
        </ul>
      ) : (
        <StateNotice kind="empty" title={query.trim() ? t.nothing : t.empty} why={query.trim() ? undefined : t.emptyWhy} />
      )}
      <Sheet open={!!selected} onClose={() => { setEditingPrice(false); setPicked(null) }} size="narrow" title={selected?.thing.name ?? t.detail} description={selected?.code ?? ''}>
        {selected ? (
          <div className="gs-sheet">
            <div className="gs-actions">
              {canEditPrice && priceField ? <Button size="sm" onClick={() => { setPriceBefore(selected.row.values[priceField.id]); setEditingPrice((v) => !v) }}>{t.changePrice}</Button> : null}
              {board.canAsk ? <Button size="sm" variant="outline" disabled={selected.asking} onClick={() => askCheck(selected)}>{selected.asking ? t.asking : t.askRun}</Button> : null}
              <Button size="sm" variant="outline" onClick={() => go('goods', selected.thing.id)}>{t.openProduct}</Button>
            </div>
            {board.canManage ? (
              <label className="gs-switch gs-sheet-toggle"><span>{t.keyToggle}</span><Switch checked={selected.key} hideLabel label={t.keyToggle} onCheckedChange={() => toggleKey(selected)} /></label>
            ) : null}
            {editingPrice && priceField ? (
              <PriceEdit
                row={selected.row}
                table={selected.table}
                field={priceField}
                onDone={() => {
                  const changed = box.one('row', selected.row.id)?.values[priceField.id] !== priceBefore
                  setEditingPrice(false)
                  if (changed) toast({ type: 'success', title: t.priceSaved, action: { label: t.undo, onClick: () => { box.undo() } } })
                }}
              />
            ) : null}
            {board.canSeeCost && selected.cost !== undefined ? (
              <small className="gs-meta gs-cost-bar">{t.cost}: <b>{money(selected.cost, selected.thing.currency)}</b> · {t.margin}: <b>{selected.marginPct === null || selected.marginPct === undefined ? '–' : `${formatCount(selected.marginPct, selected.marginPct % 1 ? 1 : 0)}%`}</b> · {t.marginLow}: <b>{selected.marginAtLowPct === null || selected.marginAtLowPct === undefined ? '–' : `${formatCount(selected.marginAtLowPct, selected.marginAtLowPct % 1 ? 1 : 0)}%`}</b></small>
            ) : null}
            {selected.results.length ? (
              <ul className="gs-hits">
                {selected.results.map((hit) => {
                  const isOwn = hit.reason === 'shop_minh'
                  const why = hit.reason ? t[REASON_KEY[hit.reason] ?? 'reasonKhongGia'] : t.counted
                  return (
                    <li key={`${hit.rank}-${hit.url}`} data-own={isOwn ? 'yes' : undefined} data-counted={hit.counted ? 'yes' : 'no'}>
                      <b>#{hit.rank}</b>
                      <span>{/^https?:\/\//i.test(hit.url) ? <a href={hit.url} target="_blank" rel="noopener noreferrer nofollow">{hit.domain}</a> : hit.domain}<br /><small>{why}</small></span>
                      <b>{hit.price !== undefined ? money(hit.price, selected.thing.currency) : '–'}</b>
                    </li>
                  )
                })}
              </ul>
            ) : <StateNotice kind="empty" title={t.noResults} />}
          </div>
        ) : null}
      </Sheet>
    </div>
  )
}

function SettingsPanel({ t }: { t: SearchSaid }) {
  const box = useBox()
  const house = useHouse()
  const { toast } = useToast()
  const resolved = resolveSearchConfig(house.rivalSearch)
  const [on, setOn] = useState(resolved.on)
  const [domains, setDomains] = useState(resolved.ownDomains.join(', '))
  const [error, setError] = useState('')
  const summaryState = resolved.on ? t.stateOn : t.stateOff
  const summaryHosts = resolved.ownDomains.length ? resolved.ownDomains.join(', ') : ''

  const save = () => {
    const clean = normalizeDomains(domains)
    if (on && !clean.length) { setError(t.badDomain); return }
    setError('')
    box.patch('house', 'house', { rivalSearch: { ...(house.rivalSearch ?? {}), on, ownDomains: clean } })
    toast({ type: 'success', title: t.saved })
  }

  return (
    <details className="gs-settings">
      <summary>
        <span className="gs-settings-title">
          <SlidersHorizontal size={16} aria-hidden="true" />
          <span>{t.settings}</span>
        </span>
        <span className="gs-settings-meta">
          {summaryHosts ? `${summaryState} · ${summaryHosts}` : summaryState}
          <ChevronDown size={16} aria-hidden="true" />
        </span>
      </summary>
      <div className="gs-settings-body">
        <label className="gs-switch"><span>{t.enabled}</span><Switch checked={on} hideLabel label={t.enabled} onCheckedChange={setOn} /></label>
        <Field label={t.ownDomains} help={t.ownDomainsHelp} {...(error ? { error } : {})}>
          {(own) => <Input {...own} value={domains} placeholder="example.vn" onChange={(e) => { setDomains(e.target.value); setError('') }} />}
        </Field>
        <div><Button size="sm" onClick={save}>{t.save}</Button></div>
      </div>
    </details>
  )
}
