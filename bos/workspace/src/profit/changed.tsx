// origin: a partner's screen, set on the box and drawn in our hand. Why profit moved against the period before and a year earlier:
// six exact parts (price, number sold, cost, mix, returns, spending) plus the top channel × brand drivers and any unknown-cost lines named apart.
import { useMemo, useState } from 'react'
import { ArrowDownRight, ArrowUpRight, TriangleAlert } from 'lucide-react'
import { Nothing } from '../base/nothing.tsx'
import { words } from '../base/words.ts'
import { Views } from '../books/views.tsx'
import { changedOf, type CellDriver, type ProfitParts } from './changed.ts'
import { Pick, Under } from './parts.tsx'
import { yearBefore } from './period.ts'
import { useLines } from './pl.tsx'
import { channelSays, fill, periodIn, periodSays, useSum, useT } from './say.ts'
import { useGoods } from './use.ts'

const useW = words(
  {
    title: 'What changed',
    movedUp: 'Profit rose by {v} against {p}',
    movedDown: 'Profit fell by {v} against {p}',
    movedSame: 'Profit matched {p}',
    vsBefore: 'vs period before',
    vsAgo: 'vs year before',
    bridge: 'Why profit moved',
    driver: 'Part',
    startProfit: 'Profit in {p}',
    endProfit: 'Profit in {p}',
    d_price: 'Selling price',
    d_number: 'Number sold',
    d_cost: 'Cost of goods',
    d_mix: 'Sales mix',
    d_returns: 'Returns',
    d_spending: 'Spending & other',
    unitCost: 'unit cost {v}',
    stockLoss: 'stock loss & adjustments {v}',
    exactNote: 'Every part is in whole units and adds up exactly to the change in profit.',
    spendMoved: 'What changed in spending',
    whereMoved: 'Where gross profit moved most',
    via: '{brand} via {channel}',
    noBrand: 'Unbranded',
    mostlyFrom: 'mostly from {name}',
    mostFrom: 'most from {name}',
    restCells: 'Other {n} combinations',
    cellProof: 'Top {n} plus the rest equals the exact change in known-cost gross profit.',
    unknownTitle: 'Cost not known on {n} lines ({v})',
    unknownBody: 'These sales are kept out of profit and out of the parts above — never counted as zero profit or full profit.',
    noPrior: 'Nothing in the period before to compare with yet',
    noPriorWhy: 'Once two periods have sales or costs, this shows exactly why profit moved.',
    thisPeriod: 'This period',
    periodBefore: 'Period before',
    yearBefore: 'Year before',
    newCell: 'new',
  },
  {
    title: 'Điều gì đã thay đổi',
    movedUp: 'Lãi tăng {v} so với {p}',
    movedDown: 'Lãi giảm {v} so với {p}',
    movedSame: 'Lãi bằng {p}',
    vsBefore: 'so kỳ trước',
    vsAgo: 'so năm trước',
    bridge: 'Vì sao lãi thay đổi',
    driver: 'Phần',
    startProfit: 'Lãi {p}',
    endProfit: 'Lãi {p}',
    d_price: 'Giá bán',
    d_number: 'Số lượng bán',
    d_cost: 'Giá vốn',
    d_mix: 'Cơ cấu bán hàng',
    d_returns: 'Hàng trả lại',
    d_spending: 'Chi phí & mục khác',
    unitCost: 'giá vốn đơn vị {v}',
    stockLoss: 'hao hụt & điều chỉnh kho {v}',
    exactNote: 'Mỗi phần đều là số nguyên và cộng lại khớp đúng đến từng đơn vị với mức thay đổi lãi.',
    spendMoved: 'Chi phí nào thay đổi',
    whereMoved: 'Kênh và thương hiệu kéo lãi gộp mạnh nhất',
    via: '{brand} qua {channel}',
    noBrand: 'Chưa có thương hiệu',
    mostlyFrom: 'phần lớn từ {name}',
    mostFrom: 'nhiều nhất từ {name}',
    restCells: '{n} nhóm còn lại',
    cellProof: 'Top {n} cộng phần còn lại khớp đúng với thay đổi lãi gộp đã rõ giá vốn.',
    unknownTitle: 'Chưa rõ giá vốn ở {n} dòng ({v})',
    unknownBody: 'Những dòng bán này được tách riêng khỏi lãi và các phần trên — không tính là lãi 0 hay lãi 100%.',
    noPrior: 'Kỳ trước chưa có số liệu để so sánh',
    noPriorWhy: 'Khi có ít nhất hai kỳ phát sinh bán hàng hoặc chi phí, mục này sẽ tách rõ lý do lãi đổi.',
    thisPeriod: 'Kỳ này',
    periodBefore: 'Kỳ trước',
    yearBefore: 'Năm trước',
    newCell: 'mới',
  },
)

const PART_KEYS: (keyof ProfitParts)[] = ['price', 'number', 'cost', 'mix', 'returns', 'spending']

export function WhatChanged() {
  const t = useT(), w = useW(), sum = useSum(), goods = useGoods()
  const { pieces, earned, costs, when, spans } = useLines()
  const { one, before } = when, ago = yearBefore(one)
  const [compare, setCompare] = useState<'before' | 'ago'>('before')

  const data = useMemo(() => changedOf({ pieces, earned }, { now: spans.now, before: spans.was, ago: spans.ago }, {
    brandOf: (fact) => (fact.row ? goods(fact.row)?.brand ?? '' : ''),
    nameOf: (fact) => (fact.row ? goods(fact.row)?.name || fact.words : fact.words),
  }), [pieces, earned, spans, goods])

  const hasAny = data.any[0] || data.any[1] || data.any[2]
  const active = compare === 'ago' && data.any[2] ? data.vsAgo : data.vsBefore
  const otherPeriod = compare === 'ago' && data.any[2] ? ago : before
  const otherLabel = `${periodIn(otherPeriod, one)}${when.running ? ` ${t.sofar}` : ''}`
  const signed = (cents: number) => `${cents > 0 ? '+' : ''}${sum(cents)}`
  const headline = signed(active.delta)

  const unknownAll = [data.unknown.now, data.unknown.before, data.unknown.ago]
  const totalUnknownCount = unknownAll.reduce((n, u) => n + u.count, 0)
  const totalUnknownCents = data.unknown.now.cents + data.unknown.before.cents + data.unknown.ago.cents
  const unknownNames = [...new Set(unknownAll.flatMap((u) => u.items.map((item) => item.words)).filter(Boolean))].slice(0, 4)

  const driverLine = (cell: CellDriver) => {
    const brand = cell.brand || w.noBrand
    const label = fill(w.via, { brand, channel: channelSays(t, cell.channel) })
    const pct = cell.pct === null ? w.newCell : `${cell.pct > 0 ? '+' : ''}${cell.pct}%`
    const top = cell.top ? fill(cell.top.mostly ? w.mostlyFrom : w.mostFrom, { name: cell.top.name }) : ''
    return { label, sub: [pct, top].filter(Boolean).join(' · ') }
  }

  return <>
    <Pick when={when}><Views at="changed" /></Pick>
    {!hasAny ? <Nothing under scene="reading-room" title={w.noPrior} line={w.noPriorWhy} /> : <>
      <section className="ws-profit-big" aria-label={w.title}>
        <header>
          <h2>{w.title}</h2>
          <strong data-less={active.delta < 0 || undefined} style={{ '--n': headline.length } as Record<string, number>}>{headline}</strong>
          <p>
            <span data-down={active.delta < 0 || undefined} data-plain={active.delta === 0 ? '' : undefined}>
              {active.delta > 0 ? <ArrowUpRight aria-hidden="true" /> : active.delta < 0 ? <ArrowDownRight aria-hidden="true" /> : null}
              {active.delta > 0 ? fill(w.movedUp, { v: sum(active.delta), p: otherLabel }) : active.delta < 0 ? fill(w.movedDown, { v: sum(-active.delta), p: otherLabel }) : fill(w.movedSame, { p: otherLabel })}
            </span>
          </p>
        </header>
        {data.any[2] ? <div className="ws-layers" role="group" aria-label={w.bridge}>
          <button type="button" aria-pressed={compare === 'before'} onClick={() => setCompare('before')}>{w.vsBefore}</button>
          <button type="button" aria-pressed={compare === 'ago'} onClick={() => setCompare('ago')}>{w.vsAgo}</button>
        </div> : null}
      </section>

      <Under all={[
        { id: 'now', name: periodSays(one), value: sum(data.profit.now), line: w.thisPeriod },
        { id: 'before', name: `${periodIn(before, one)}${when.running ? ` ${t.sofar}` : ''}`, value: data.any[1] ? sum(data.profit.before) : '–', line: w.periodBefore },
        { id: 'ago', name: `${periodIn(ago, one)}${when.running ? ` ${t.sofar}` : ''}`, value: data.any[2] ? sum(data.profit.ago) : '–', line: w.yearBefore },
      ]} />

      {totalUnknownCount > 0 ? <section className="ws-profit-warn" role="status" aria-label={fill(w.unknownTitle, { n: totalUnknownCount, v: sum(totalUnknownCents) })}>
        <TriangleAlert aria-hidden="true" />
        <div>
          <b>{fill(w.unknownTitle, { n: totalUnknownCount, v: sum(totalUnknownCents) })}</b>
          <p>{w.unknownBody}{unknownNames.length ? ` (${unknownNames.join(', ')})` : ''}</p>
        </div>
      </section> : null}

      <section className="ws-profit-lines" data-changed="" aria-label={w.bridge}>
        <div data-head="" aria-hidden="true">
          <span>{w.driver}</span>
          <span>{compare === 'ago' && data.any[2] ? w.vsAgo : w.vsBefore}</span>
          <span>{compare === 'ago' && data.any[2] ? w.vsBefore : w.vsAgo}</span>
        </div>
        <ul>
          <li><div><b>{fill(w.startProfit, { p: periodIn(otherPeriod, one) })}</b><small>{sum(active.was)}</small><small>{compare === 'ago' && data.any[2] ? sum(data.vsBefore.was) : data.any[2] ? sum(data.vsAgo.was) : '–'}</small></div></li>
          {PART_KEYS.map((key) => {
            const secondary = compare === 'ago' && data.any[2] ? data.vsBefore : data.vsAgo
            const hasSecondary = compare === 'ago' ? true : data.any[2]
            const vMain = active.parts[key]
            const vOther = secondary.parts[key]
            const note = key === 'cost' && active.costDetail.stockLoss
              ? [fill(w.unitCost, { v: signed(active.costDetail.unitCost) }), fill(w.stockLoss, { v: signed(active.costDetail.stockLoss) })].join(' · ')
              : undefined
            return <li key={key}><div>
              <span className="ws-profit-name"><b>{w[`d_${key}`]}</b>{note ? <small>{note}</small> : null}</span>
              <strong data-less={vMain < 0 || undefined} data-up={vMain > 0 || undefined}>{signed(vMain)}</strong>
              <small>{hasSecondary ? signed(vOther) : '–'}</small>
            </div></li>
          })}
          <li data-sum=""><div><b>{fill(w.endProfit, { p: periodIn(one, one) })}</b><strong data-less={data.profit.now < 0 || undefined}>{sum(data.profit.now)}</strong><small>{data.any[2] ? sum(data.profit.now) : '–'}</small></div></li>
        </ul>
        <p className="ws-profit-note">{w.exactNote}</p>
      </section>

      {active.spendingDetail.length ? <section className="ws-profit-lines" data-two="" aria-label={w.spendMoved}>
        <h3>{w.spendMoved}</h3>
        <ul>{active.spendingDetail.map((row) => <li key={row.id}><div><b>{row.cost ? costs.name(row.cost) : t[`p_${row.part as 'worn'}`]}</b><strong data-less={row.delta < 0 || undefined}>{signed(row.delta)}</strong></div></li>)}</ul>
      </section> : null}

      {active.salesDrivers.items.length ? <section className="ws-profit-lines" data-two="" aria-label={w.whereMoved}>
        <h3>{w.whereMoved}</h3>
        <ul>
          {active.salesDrivers.items.map((cell) => {
            const { label, sub } = driverLine(cell)
            return <li key={`${cell.channel}|${cell.brand}`}><div><span className="ws-profit-name"><b>{label}</b><small>{sub}</small></span><strong data-less={cell.delta < 0 || undefined}>{signed(cell.delta)}</strong></div></li>
          })}
          {active.salesDrivers.restCount > 0 ? <li><div><b>{fill(w.restCells, { n: active.salesDrivers.restCount })}</b><strong data-less={active.salesDrivers.restDelta < 0 || undefined}>{signed(active.salesDrivers.restDelta)}</strong></div></li> : null}
        </ul>
        <p className="ws-profit-note">{fill(w.cellProof, { n: active.salesDrivers.items.length })}</p>
      </section> : null}
    </>}
  </>
}
