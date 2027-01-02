// origin: a partner's screen, taken over as code and drawn in our own hand.
// What others ask for the same thing. On a product's page: how we stand against the cheapest, and each shop with its price, when it was seen and why it
// does or does not count. As a page of its own: every product somebody looked at, the ones we are dearest with first.
import { useMemo, useState } from 'react'
import { RivalAlert, RivalSettings } from '../prices/alerts.tsx'
import { PriceSuggestionsQueue } from '../prices/door.tsx'
import { Position, Schedule } from '../prices/standing.tsx'
import { Button, Field, Input, SearchInput, StateNotice, formatCount, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { Chips, MoreMenu, PickBar, Sheet } from '@siso-blocks/bos/desk'
import { minorDigits } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { isOwner } from '../base/line.ts'
import { mayRival } from '../roles/api.ts'
import { PAGE_SIZE, Top, pageControls } from '../base/list.tsx'
import type { Rival } from '../base/model.ts'
import { readNumber } from '../base/number.ts'
import { go, to, when } from '../base/words.ts'
import { minor } from '../money/sums.ts'
import { Piece } from '../store/life.tsx'
import { fill } from '../store/words.ts'
import { nameOf, saidOf } from '../supply/sides.tsx'
import { useT as useSupplyT, type T as SupplyT } from '../supply/say.ts'
import { Bar } from '../base/page-bar.tsx'
import { bringPrice, pageOf, sayRival, sayRivals, shelfOf, sideOfGap, standOf, type Stand, type Theirs } from './others.ts'
import { MISSING, countGroups, rivalGroups, seesRivals, type RivalCounts, type RivalGroup } from './counted.ts'
import { bestSellers } from '../prices/door.ts'
import { useOthersT, type OthersSaid } from './others-words.ts'
import type { Thing } from '../goods/list.ts'
import { Picture } from '../base/picture.tsx'
import { useMayChange, useThings } from '../goods/use.ts'
import './others.css'

const percent = (t: OthersSaid, hundredths: number) => { const n = Math.abs(hundredths) / 100; return n < 1 ? t.lessOne : `${formatCount(n, n < 10 && Math.round(n) !== n ? 1 : 0)}%` }
export const useStands = (): { of: (one: Thing) => Stand; rivals: Rival[] } => {
  const box = useBox(), rivals = useAll('rival'), rows = useAll('row'), tables = useAll('table')
  return useMemo(() => { const index = shelfOf(box), by = new Map<string, Rival[]>(), now = Date.now(); for (const one of rivals) by.set(one.row, [...(by.get(one.row) ?? []), one]); return { rivals, of: (one) => standOf(index, one, by.get(one.id) ?? [], now) } }, [box, rivals, rows, tables])
}
/** Short date for failed rival reads ("Chưa đọc được từ 31/12/2026"). */
const dayOf = (at: number, lang: string) => new Date(at).toLocaleDateString(lang === 'vi' ? 'vi-VN' : 'en-GB')
/** Why one waits or does not count, in one line. */
function whyOf(t: OthersSaid, s: SupplyT, { one, judged, quiet, last }: Theirs, lang: string): string {
  const failLine = quiet === 'failed'
    ? (one.failed?.lastOk ?? last?.at) !== undefined
      ? fill(t.notReadSince, { d: dayOf((one.failed?.lastOk ?? last?.at)!, lang) })
      : t.notReadEver
    : ''
  if (judged.fit !== 'same') {
    const lines = [...judged.points.map((p) => (p.is === 'missing' ? (p.lone ? (saidOf(s, p, p.theirs) ? fill(t.onlyThere, { f: nameOf(s, p), a: saidOf(s, p, p.theirs) }) : '') : fill(t.silent, { f: nameOf(s, p) })) : fill(t.fact, { f: nameOf(s, p), a: saidOf(s, p, p.theirs), b: saidOf(s, p, p.ours) }))), ...judged.unsaid.map((v) => fill(t.unsaid, { v }))].filter(Boolean)
    const base = judged.fit === 'other' ? [t.other, ...lines.slice(0, 2)].join(' · ') : lines.slice(0, 2).join(' · ') || t.words
    return failLine ? `${failLine} · ${base}` : base
  }
  return failLine || (quiet ? t[quiet] : '')
}
export function Others({ one }: { one: Thing }) {
  const t = useOthersT(), s = useSupplyT(), box = useBox(), me = useMe(), house = useHouse(), may = useMayChange(), stand = useStands().of(one), { toast } = useToast(), [form, setForm] = useState<{ of?: Rival }>(), money = (cents: number, currency = one.currency) => minor(cents, currency, currency === house.currency, true), level = (least: 'see' | 'edit' | 'keep') => mayRival(box, me, least), can = may(one.table, one.row) && level('edit')
  const { cheapest, gap } = stand, says = cheapest && gap !== undefined ? fill(t[sideOfGap(gap)], { p: percent(t, gap > 0 ? gap : cheapest.vs ?? gap), s: cheapest.one.shop, v: money(cheapest.last!.cents!) }) : stand.all.length ? t.noCount : ''
  const drop = (rival: Rival) => { box.drop('rival', rival.id); toast({ type: 'success', title: fill(t.out, { s: rival.shop }), action: { label: t.back, onClick: () => { box.undo() } } }) }
  if (!stand.all.length && !can) return null
  return (
    <Piece title={t.title} aside={can ? <button type="button" onClick={() => setForm({})}>{t.add}</button> : undefined}>
      {says ? <p className="go-says" data-side={gap === undefined ? undefined : sideOfGap(gap)}>{says}</p> : <p className="sl-none">{t.none} {t.noneWhy}</p>}
      {stand.all.length ? <><RivalAlert row={one.row} rivals={stand.all.map(r => r.one)} actions /><RivalSettings key={one.id} row={one.row} /></> : null}
      <Position stand={stand} currency={one.currency} />
      {stand.all.length ? <ul className="go-list">{stand.all.map((each) => { const { one: rival, last, before, vs, judged, quiet } = each, why = whyOf(t, s, each, house.lang), counts = stand.count.includes(each), asks = stand.asks.includes(each); return (
        <li key={rival.id} data-off={!counts || undefined}>
          <div><b>{rival.url ? <a href={rival.url} target="_blank" rel="noopener noreferrer nofollow">{rival.shop}</a> : rival.shop}</b>
            <small>{[last && quiet !== 'failed' ? fill(t.byWho, { n: box.one('person', last.by)?.name ?? '', w: when(last.at) }) : '', before === undefined || quiet === 'failed' ? '' : fill(t.was, { v: money(before, last!.currency) })].filter(Boolean).join(' · ')}</small>{why ? <small data-why={asks ? 'ask' : ''}>{asks ? `${t.ask} ${why}` : why}</small> : null}</div>
          <span>{quiet === 'failed' || last?.cents === undefined ? '–' : <b>{money(last.cents, last.currency)}</b>}{counts && vs !== undefined ? <small>{vs === 0 ? t.same : fill(vs > 0 ? t.more : t.less, { p: percent(t, vs) })}</small> : null}</span>
          {can ? <MoreMenu label={fill(t.moreOf, { s: rival.shop })} items={[{ id: 'again', label: t.again, onSelect: () => setForm({ of: rival }) }, rival.said?.same !== true && { id: 'yes', label: t.yes, onSelect: () => sayRival(box, rival.id, true) }, rival.said?.same !== false && judged.fit !== 'other' && { id: 'no', label: t.no, onSelect: () => sayRival(box, rival.id, false) }, level('keep') && { id: 'out', label: t.forget, separated: true, onSelect: () => drop(rival) }]} /> : null}
          {asks && can ? <p><Button size="sm" variant="outline" onClick={() => sayRival(box, rival.id, true)}>{t.yes}</Button><Button size="sm" variant="outline" onClick={() => sayRival(box, rival.id, false)}>{t.no}</Button></p> : null}
        </li>) })}</ul> : null}
      <Sheet open={!!form} onClose={() => setForm(undefined)} size="narrow" title={form?.of ? fill(t.form, { s: form.of.shop }) : t.formNew} description={fill(t.formLine, { n: one.name, v: one.price === undefined ? '–' : money(one.price) })}>{form ? <Form one={one} of={form.of} t={t} onDone={() => { setForm(undefined); toast({ type: 'success', title: t.kept }) }} /> : null}</Sheet>
    </Piece>
  )
}
function Form({ one, of, t, onDone }: { one: Thing; of?: Rival; t: OthersSaid; onDone: () => void }) {
  const box = useBox(), [tier, setTier] = useState(of?.tier), [url, setUrl] = useState(of?.url ?? ''), [shop, setShop] = useState(of?.shop ?? ''), [typed, setTyped] = useState(''), [none, setNone] = useState(false), [title, setTitle] = useState(of?.title ?? ''), [sure, setSure] = useState(of?.said?.same ?? false), [tried, setTried] = useState(false)
  const n = typed.trim() ? readNumber(typed) : undefined, page = pageOf(url), badUrl = !!url.trim() && !page, badPrice = !none && !(n !== undefined && n > 0), badShop = !shop.trim() && !page
  const keep = () => { setTried(true); if (badUrl || badPrice || badShop) return; bringPrice(box, one.id, { tier, ...(of ? { shop: of.shop, replace: of.id } : { shop }), ...(page ? { url: page } : {}), ...(title.trim() ? { title: title.trim() } : {}), ...(none ? {} : { cents: Math.round(n! * 10 ** minorDigits(one.currency)) }), currency: one.currency, ...(sure && (!of?.said?.same || page !== of?.url) ? { same: true } : {}) }); onDone() }
  return (
    <form className="go-form" onSubmit={(event) => { event.preventDefault(); keep() }}>
      <Field label={t.url} {...(tried && badUrl ? { error: t.sUrl } : {})}>{(own) => <Input {...own} autoFocus={!of} inputMode="url" value={url} placeholder="https://" onChange={(event) => { setUrl(event.target.value); setSure(false) }} />}</Field>{of ? null : <><Field label={t.shop} help={t.shopHelp} {...(tried && badShop ? { error: t.sShop } : {})}>{(own) => <Input {...own} value={shop} onChange={(event) => setShop(event.target.value)} />}</Field></>}
      <Field label={fill(t.price, { c: one.currency })} {...(tried && badPrice ? { error: t.sPrice } : {})}>{(own) => <Input {...own} autoFocus={!!of} inputMode="decimal" disabled={none} value={typed} onChange={(event) => setTyped(event.target.value)} />}</Field>
      <label className="go-tick"><input type="checkbox" checked={none} onChange={(event) => setNone(event.target.checked)} />{t.noStock}</label>
      <Field label={t.called} help={t.calledHelp}>{(own) => <Input {...own} value={title} onChange={(event) => setTitle(event.target.value)} />}</Field>
      <Schedule value={tier} choose={setTier} />
      <label className="go-tick"><input type="checkbox" checked={sure} onChange={(event) => setSure(event.target.checked)} />{t.sure}</label>
      <footer><Button type="submit">{t.keep}</Button></footer>
    </form>
  )
}

type Show = 'all' | 'above' | 'ask' | 'missing' | 'suggest'
const GROUP = { waiting: 'waiting', nothing: 'nothingFound', unasked: 'unasked', nocode: 'nocode' } as const satisfies Record<Exclude<RivalGroup, 'priced'>, keyof OthersSaid>
/** How many have a price of somebody else and how many do not, with why not. The parts add up. */
function Counted({ t, counts }: { t: OthersSaid; counts: RivalCounts }) {
  return <section className="go-counted" aria-label={t.counted}>
    <p><span><b>{formatNumber(counts.priced)}</b> {t.hasPrice}</span><span><b>{formatNumber(counts.missing)}</b> {t.hasNone}</span><small>{fill(t.ofAll, { n: formatNumber(counts.total) })}</small></p>
    {counts.missing ? <ul>{MISSING.filter((one) => counts[one]).map((one) => <li key={one}>{t[GROUP[one]]}: <b>{formatNumber(counts[one])}</b></li>)}</ul> : null}
  </section>
}
/** The products without one, what sells best first. */
function Missing({ t, list, groups, money }: { t: OthersSaid; list: readonly Thing[]; groups: ReadonlyMap<string, RivalGroup>; money: (cents: number, currency: string) => string }) {
  const [page, setPage] = useState(1), pages = Math.max(1, Math.ceil(list.length / PAGE_SIZE)), at = Math.min(page, pages)
  if (!list.length) return <StateNotice kind="no-results" title={t.nothing} />
  return <><ul className="go-gaps">{list.slice((at - 1) * PAGE_SIZE, at * PAGE_SIZE).map((one) => { const group = groups.get(one.id); return <li key={one.id}><a href={to('goods', one.id)}><Picture src={one.pictures[0]} name="" /><span><b>{one.name}</b><small>{group && group !== 'priced' ? t[GROUP[group]] : ''}</small></span><span><b>{one.price === undefined ? '–' : money(one.price, one.currency)}</b></span></a></li> })}</ul>{pageControls(at, pages, setPage)}</>
}
export default function OthersPage() {
  const t = useOthersT(), s = useSupplyT(), box = useBox(), me = useMe(), house = useHouse(), may = useMayChange(), things = useThings(), { of, rivals } = useStands(), { toast } = useToast()
  const [chosen, setShow] = useState<Show>(), [words, setWords] = useState(''), [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const seen = useMemo(() => { const had = new Set(rivals.map((one) => one.row)); return things.filter((one) => had.has(one.id)).map((one) => ({ one, stand: of(one) })) }, [things, rivals, of])
  const groups = useMemo(() => seesRivals(box) ? rivalGroups(box, things, Date.now(), of) : new Map<string, RivalGroup>(), [box, things, of, house.rivalSearch]), counts = useMemo(() => countGroups(groups.values()), [groups])
  const without = useMemo(() => { const rank = new Map(bestSellers(box, Infinity, Date.now()).map((id, n) => [id, n])); return things.filter((one) => groups.has(one.id) && groups.get(one.id) !== 'priced').sort((a, z) => (rank.get(a.id) ?? Infinity) === (rank.get(z.id) ?? Infinity) ? a.name.localeCompare(z.name) : (rank.get(a.id) ?? Infinity) - (rank.get(z.id) ?? Infinity)) }, [box, things, groups])
  const show: Show = chosen ?? (seen.length ? 'all' : 'missing')
  const gapOf = ({ stand }: (typeof seen)[number]) => (stand.gap === undefined ? undefined : sideOfGap(stand.gap)), above = seen.filter((each) => gapOf(each) === 'above').length
  const askItems = useMemo(() => seen.flatMap(({ one, stand }) => stand.asks.map((theirs) => ({ one, theirs, can: may(one.table, one.row) && mayRival(box, me, 'edit') }))), [seen, may, box, me])
  const asks = askItems.length, many = { above, ask: asks, missing: counts.missing }
  const said = words.trim().toLowerCase()
  const some = seen.filter((each) => (show === 'all' || (show === 'above' ? gapOf(each) === 'above' : each.stand.asks.length > 0)) && (!said || `${each.one.name} ${each.one.code}`.toLowerCase().includes(said))).sort((a, z) => (z.stand.gap ?? -Infinity) - (a.stand.gap ?? -Infinity) || a.one.name.localeCompare(z.one.name))
  const shownAsks = askItems.filter(({ one, theirs }) => !said || `${one.name} ${one.code} ${theirs.one.shop} ${theirs.one.title ?? ''} ${theirs.one.code ?? ''}`.toLowerCase().includes(said))
  const canAsks = shownAsks.filter((item) => item.can)
  const ticked = canAsks.filter((item) => picked.has(item.theirs.one.id))
  const pickAll = () => setPicked(new Set(canAsks.map((item) => item.theirs.one.id)))
  const pickNone = () => setPicked(new Set())
  const toggleOne = (id: string, on: boolean) => setPicked((cur) => { const next = new Set(cur); if (on) next.add(id); else next.delete(id); return next })
  const decide = (ids: readonly string[], same: boolean) => {
    const res = sayRivals(box, ids, same)
    if (!res.changed) return
    setPicked((cur) => { const next = new Set(cur); for (const id of ids) next.delete(id); return next })
    toast({
      type: 'success',
      title: fill(same ? t.markedSameN : t.markedDiffN, { n: formatNumber(res.changed) }),
      action: {
        label: t.back,
        onClick: () => {
          const undone = res.undo()
          toast(undone > 0 ? { type: 'success', title: fill(t.undoneN, { n: formatNumber(undone) }) } : { type: 'error', title: t.undoNone })
        },
      },
    })
  }
  const money = (cents: number, currency: string) => minor(cents, currency, currency === house.currency, true)
  if (!seen.length && counts.unasked + counts.nocode === counts.total) return <div className="ws-sheet"><StateNotice kind="empty" title={t.nobody} why={t.nobodyWhy} action={<><Button size="sm" onClick={() => go('goods')}>{t.products}</Button><Button size="sm" variant="outline" onClick={() => go('goods', 'search')}>{t.searchRank}</Button></>} /></div>
  return (
    <div className="ws-sheet go-page">
      <Bar title={t.page} say={t.page} back={{ at: ['goods'], label: t.products }} more={[{ id: 'search', label: t.searchRank, onSelect: () => go('goods', 'search') }]} />
      <Top figure={formatNumber(above)} says={above === 1 ? t.pageOne : t.pageMany} parts={[{ id: 'above', sum: above, shown: formatNumber(above), says: t.fAbove, tone: 'warn' as const }, ...(['level', 'under'] as const).map((side) => { const n = seen.filter((each) => gapOf(each) === side).length; return { id: side, sum: n, shown: formatNumber(n), says: side === 'level' ? t.pLevel : t.pUnder, tone: side === 'level' ? 'info' as const : 'ok' as const } })]} />
      {counts.total ? <Counted t={t} counts={counts} /> : null}
      <div className="dk-tools"><SearchInput label={t.find} placeholder={t.search} value={words} onValueChange={setWords} /><Chips label={t.page} value={show} onValueChange={(next: string) => { pickNone(); setShow(next as Show) }} options={[...(['all', 'above', 'ask', 'missing'] as const).filter((each) => each === 'all' || each === show || many[each]).map((value) => ({ value, label: { all: t.fAll, above: t.fAbove, ask: t.fAsk, missing: t.hasNone }[value], ...(value === 'all' ? {} : { count: many[value] }) })), ...(isOwner(me) ? [{ value: 'suggest', label: t.fSuggest }] : [])]} /></div>
      {show === 'suggest' && isOwner(me) ? <PriceSuggestionsQueue /> : show === 'missing' ? <Missing key={said} t={t} list={said ? without.filter((one) => `${one.name} ${one.code}`.toLowerCase().includes(said)) : without} groups={groups} money={money} /> : show === 'ask' ? (
        shownAsks.length ? (
          <>
            {canAsks.length ? (
              <div className="go-bulk-head">
                <label className="go-tick">
                  <input type="checkbox" aria-label={t.tickAll} checked={canAsks.length > 0 && canAsks.every((item) => picked.has(item.theirs.one.id))} onChange={(event) => (event.target.checked ? pickAll() : pickNone())} />
                  <span>{t.tickAll} ({formatNumber(canAsks.length)})</span>
                </label>
              </div>
            ) : null}
            <ul className="go-asks">
              {shownAsks.map(({ one, theirs, can }) => {
                const { one: rival, last, quiet } = theirs
                const why = whyOf(t, s, theirs, house.lang)
                const rivalLabel = rival.title || rival.shop
                return (
                  <li key={rival.id} data-picked={picked.has(rival.id) || undefined} data-readonly={!can || undefined}>
                    {can ? (
                      <label className="go-ask-pick">
                        <input type="checkbox" aria-label={fill(t.tickOf, { s: `${one.name} · ${rivalLabel}` })} checked={picked.has(rival.id)} onChange={(event) => toggleOne(rival.id, event.target.checked)} />
                      </label>
                    ) : null}
                    <Picture src={one.pictures[0]} name="" />
                    <div className="go-ask-main">
                      <a href={to('goods', one.id)}><b>{one.name}</b></a>
                      <small className="go-ask-rival">
                        {rival.url ? <a href={rival.url} target="_blank" rel="noopener noreferrer nofollow">{rival.shop}</a> : rival.shop}
                        {rival.title ? ` · ${rival.title}` : ''}
                      </small>
                      {why ? <small data-why="ask">{why}</small> : null}
                    </div>
                    <div className="go-ask-side">
                      <span className="go-ask-price">
                        <b>{quiet === 'failed' || last?.cents === undefined ? t.noPrice : money(last.cents, last.currency)}</b>
                        <small>{fill(t.vsOurs, { v: one.price === undefined ? '–' : money(one.price, one.currency) })}</small>
                      </span>
                      {can ? (
                        <span className="go-ask-acts">
                          <Button size="sm" variant="outline" onClick={() => decide([rival.id], true)}>{t.yes}</Button>
                          <Button size="sm" variant="outline" onClick={() => decide([rival.id], false)}>{t.no}</Button>
                        </span>
                      ) : null}
                    </div>
                  </li>
                )
              })}
            </ul>
            <PickBar count={ticked.length} says={fill(t.tickedN, { n: formatNumber(ticked.length) })} total={canAsks.length} onAll={pickAll} onNone={pickNone}>
              <Button variant="outline" onClick={() => decide(ticked.map((item) => item.theirs.one.id), false)}>{fill(t.diffN, { n: formatNumber(ticked.length) })}</Button>
              <Button onClick={() => decide(ticked.map((item) => item.theirs.one.id), true)}>{fill(t.sameN, { n: formatNumber(ticked.length) })}</Button>
            </PickBar>
          </>
        ) : <StateNotice kind="no-results" title={t.nothing} />
      ) : some.length ? <ul className="go-gaps">{some.map(({ one, stand }) => <li key={one.id}><a href={to('goods', one.id)}>
        <Picture src={one.pictures[0]} name="" />
        <span><b>{one.name}</b><small>{stand.cheapest ? `${t.cheapest}: ${stand.cheapest.one.shop}, ${money(stand.cheapest.last!.cents!, one.currency)}` : stand.asks.length ? t.ask : stand.all.length && stand.all.every((each) => each.quiet === 'failed') ? t.failed : t.noCount}</small><RivalAlert row={one.row} rivals={stand.all.map(r => r.one)} /><Position stand={stand} currency={one.currency} /></span>
        <span><b>{one.price === undefined ? '–' : money(one.price, one.currency)}</b>{stand.gap === undefined ? stand.asks.length ? <small data-side="ask">{t.fAsk}</small> : null : <small data-side={sideOfGap(stand.gap)}>{sideOfGap(stand.gap) === 'level' ? t.pLevel : `${stand.gap > 0 ? '+' : '−'}${percent(t, stand.gap > 0 ? stand.gap : stand.cheapest!.vs ?? stand.gap)}`}</small>}</span>
      </a></li>)}</ul> : <StateNotice kind="no-results" title={t.nothing} />}
    </div>
  )
}
