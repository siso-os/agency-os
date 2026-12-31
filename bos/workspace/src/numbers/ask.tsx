// origin: siso build. The question of a report as one clickable sentence: source, calculation, figure, split, crosswise split, time and compare.
import { ChevronDown } from 'lucide-react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { Calc, Card, Question } from '../base/model.ts'
import { Pop, PickList, type Pickable } from '../base/pop.tsx'
import { words } from '../base/words.ts'
import { calcOf, datesOf, figuresIn, partsIn, partsOf, shopsIn, standsNow } from './facts.ts'
import { CALC_WORDS, FIGURE_WORDS, FIGURES, figureOf, PART_WORDS, SOURCE_WORDS } from './names.ts'

const useT = words(
  {
    source: 'Source', calc: 'Calculation', how: 'What it counts', many: 'How many', rows: 'Which rows', all: 'all of them',
    parts: 'Split by', whole: 'in one piece', by: 'by', then: 'Crosswise by', noThen: 'not crosswise', cross: 'across',
    time: 'Over time', once: 'all together', days: 'the last {n} days', weeks: 'the last {n} weeks', months: 'the last {n} months', year: 'every day of a year',
    on: 'Counted on the day of', made: 'put in here', every: 'every checklist', name: 'name', which: 'Which checklist',
    shop: 'Shop', allShops: 'every shop', inShop: 'in', who: 'Person', allWho: 'everyone', forWho: 'for',
    span: 'Which days', ever: 'since the start', compare: 'Compare', noComp: 'no compare', prev: 'vs prior period', lastYear: 'vs last year',
  },
  {
    source: 'Nguồn', calc: 'Cách tính', how: 'Tính gì', many: 'Số lượng', rows: 'Dòng nào', all: 'tất cả',
    parts: 'Chia theo', whole: 'không chia', by: 'theo', then: 'Chéo theo', noThen: 'không chia chéo', cross: 'và theo',
    time: 'Theo thời gian', once: 'gộp chung', days: '{n} ngày qua', weeks: '{n} tuần qua', months: '{n} tháng qua', year: 'từng ngày trong một năm',
    on: 'Tính vào ngày', made: 'ngày thêm vào', every: 'mọi danh sách', name: 'tên', which: 'Danh sách nào',
    shop: 'Cửa hàng', allShops: 'mọi cửa hàng', inShop: 'tại', who: 'Nhân sự', allWho: 'mọi người', forWho: 'của',
    span: 'Những ngày nào', ever: 'từ đầu đến nay', compare: 'So sánh', noComp: 'không so sánh', prev: 'so với kỳ trước', lastYear: 'so với năm trước',
  },
)
const TIMES = ['', 'day 7', 'day 14', 'day 30', 'day 90', 'week 12', 'week 26', 'month 6', 'month 12', 'day 364'] as const
const CALCS: Calc[] = ['sum', 'count', 'avg', 'median', 'share']
const BUILTIN_SOURCES: Exclude<Question['of'], 'table'>[] = ['orders', 'lines', 'buyers', 'money', 'payments', 'stock', 'hours', 'customers', 'checks', 'agents']

function Word({ label, items, chosen, onPick, said }: { label: string; items: Pickable[]; chosen: string; onPick: (id: string) => void; said?: string }) {
  return <Pop label={label} trigger={<button type="button" className="ws-num-word" aria-label={label}>{said ?? items.find((one) => one.id === chosen)?.label ?? '…'}<ChevronDown aria-hidden="true" /></button>}>{(close) => <PickList label={label} items={items} chosen={[chosen]} find={items.length > 8} onPick={(id) => { onPick(id); close() }} />}</Pop>
}

export function Sentence({ card, onChange }: { card: Pick<Card, 'id' | 'ask'>; onChange?: (next: Question) => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), { ask } = card, tables = useAll('table'), lists = useAll('list'), table = ask.of === 'table' ? tables.find((one) => one.id === ask.table) : undefined, l = lang === 'vi' ? 1 : 0, dates = table ? datesOf(table) : []
  const put = (part: Partial<Question>) => {
    const next: Question = { ...ask, ...part }
    if (next.of === 'table' && next.step && !next.date) next.date = dates[0]?.id ?? 'made'
    const clean = JSON.parse(JSON.stringify(next)) as Question
    if (onChange) onChange(clean)
    else box.patch('card', card.id, { ask: clean, as: undefined })
  }

  const sources: Pickable[] = [
    ...BUILTIN_SOURCES.map((id) => ({ id, label: SOURCE_WORDS[id][l] })),
    ...tables.map((one) => ({ id: `table:${one.id}`, label: one.name })),
  ]
  const currentSource = ask.of === 'table' && ask.table ? `table:${ask.table}` : ask.of
  const figures: Pickable[] = table
    ? [{ id: '', label: t.many }, ...figuresIn(table).map((one) => ({ id: one.id, label: one.name }))]
    : FIGURES[ask.of].map((id) => ({ id, label: FIGURE_WORDS[id]![l] }))
  const calc = calcOf(ask)
  const calcs: Pickable[] = CALCS.map((id) => ({ id, label: CALC_WORDS[id][l] }))
  const rawParts = table
    ? partsIn(table).map((one) => ({ id: one.id, label: one.name.toLowerCase() }))
    : partsOf(ask.of, ask.figure).map((id) => ({ id, label: ask.of === 'money' && id === 'who' ? t.name : PART_WORDS[id]![l] }))
  const parts: Pickable[] = [{ id: '', label: t.whole }, ...rawParts.map((one) => ({ id: one.id, label: `${t.by} ${one.label}` }))]
  const thenParts: Pickable[] = [{ id: '', label: t.noThen }, ...rawParts.filter((one) => one.id !== ask.by).map((one) => ({ id: one.id, label: `${t.cross} ${one.label}` }))]
  const times: Pickable[] = TIMES.map((id) => { const [step, n = ''] = id.split(' '); return { id, label: !id ? t.once : id === 'day 364' ? t.year : t[`${step as 'day' | 'week' | 'month'}s`].replace('{n}', n) } })
  const many = ask.many ?? { day: 30, week: 12, month: 6 }[ask.step ?? 'day'], now = ask.step ? `${ask.step} ${many}` : ''
  if (!times.some((one) => one.id === now) && ask.step) times.push({ id: now, label: t[`${ask.step}s`].replace('{n}', String(many)) })
  const spans: Pickable[] = [{ id: '', label: t.ever }, ...[...new Set([7, 14, 30, 90, 365, ...(ask.only?.days ? [ask.only.days] : [])])].sort((a, z) => a - z).map((n) => ({ id: String(n), label: t.days.replace('{n}', String(n)) }))]
  const compares: Pickable[] = [{ id: '', label: t.noComp }, { id: 'prev', label: t.prev }, { id: 'year', label: t.lastYear }]
  const shops = shopsIn(box)
  const shopItems: Pickable[] = [{ id: '', label: t.allShops }, ...shops.map((s) => ({ id: s, label: `${t.inShop} ${s}` }))]
  const staff = useAll('person').filter((p) => !p.agent && !p.left && p.access !== 'guest')
  const whoItems: Pickable[] = [{ id: '', label: t.allWho }, ...staff.map((p) => ({ id: p.id, label: `${t.forWho} ${p.name}` }))]
  const setOnly = (patch: Partial<NonNullable<Question['only']>>) => {
    const merged = { ...(ask.only ?? {}), ...patch }
    const next = Object.fromEntries(Object.entries(merged).filter(([, v]) => v !== undefined && v !== ''))
    put({ only: Object.keys(next).length ? (next as Question['only']) : undefined })
  }

  return <div className="ws-num-ask">
    <Word
      label={t.source}
      items={sources}
      chosen={currentSource}
      onPick={(id) => {
        if (id.startsWith('table:')) {
          const tid = id.slice(6), tb = tables.find((one) => one.id === tid)
          const firstFig = tb ? figuresIn(tb)[0]?.id : undefined
          put({ of: 'table', table: tid, view: undefined, tests: undefined, figure: firstFig, by: undefined, then: undefined, calc: undefined, average: undefined, date: undefined })
        } else {
          const of = id as Exclude<Question['of'], 'table'>
          put({ of, table: undefined, view: undefined, tests: undefined, figure: FIGURES[of][0], by: undefined, then: undefined, calc: undefined, average: undefined, date: undefined })
        }
      }}
    />
    {figureOf(ask) !== 'both' ? (
      <Word
        label={t.calc}
        items={calcs}
        chosen={calc}
        onPick={(id) => { put({ calc: id as Calc, average: id === 'avg' ? true : undefined }) }}
      />
    ) : null}
    <Word
      label={t.how}
      items={figures}
      chosen={table ? (ask.figure ?? '') : figureOf(ask)}
      onPick={(id) => {
        put(table ? { figure: id || undefined } : { figure: id, ...(id === 'both' ? { by: undefined, then: undefined, step: ask.step ?? 'month' } : {}) })
      }}
    />
    {table && table.views.length > 1 ? <Word label={t.rows} chosen={ask.view ?? ''} items={[{ id: '', label: t.all }, ...table.views.filter((one) => !one.own && one.tests.length).map((one) => ({ id: one.id, label: one.name }))]} onPick={(id) => { put({ view: id || undefined }) }} /> : null}
    {ask.of === 'checks' ? <Word label={t.which} chosen={ask.table ?? ''} items={[{ id: '', label: t.every }, ...lists.filter((one) => !one.bin).map((one) => ({ id: one.id, label: one.name }))]} onPick={(id) => { put({ table: id || undefined }) }} /> : null}
    {figureOf(ask) === 'both' || (standsNow(ask) && ask.step) ? null : <Word label={t.parts} chosen={ask.by ?? ''} items={parts} onPick={(id) => { put({ by: id || undefined, ...(id ? (ask.then === id ? { then: undefined } : {}) : { then: undefined }) }) }} />}
    {ask.by && !ask.step && thenParts.length > 1 ? <Word label={t.then} chosen={ask.then ?? ''} items={thenParts} onPick={(id) => { put({ then: id || undefined }) }} /> : null}
    <Word label={t.time} chosen={now} items={figureOf(ask) === 'both' ? times.slice(1) : times} onPick={(id) => { const [step, n] = id.split(' '), only = { ...ask.only, days: undefined }; put(id ? { step: step as Question['step'], many: Number(n), then: undefined, only: Object.values(only).some((one) => one !== undefined) ? only : undefined, ...(standsNow(ask) ? { by: undefined } : {}) } : { step: undefined, many: undefined }) }} />
    {ask.step || standsNow(ask) || figureOf(ask) === 'both' ? null : <Word label={t.span} chosen={ask.only?.days ? String(ask.only.days) : ''} items={spans} onPick={(id) => setOnly({ days: Number(id) || undefined })} />}
    {table && ask.step && dates.length ? <Word label={t.on} chosen={ask.date ?? 'made'} items={[...dates.map((one) => ({ id: one.id, label: one.name })), { id: 'made', label: t.made }]} onPick={(date) => { put({ date }) }} /> : null}
    {shops.length ? <Word label={t.shop} chosen={ask.only?.shop ?? ''} items={shopItems} onPick={(shop) => setOnly({ shop: shop || undefined })} /> : null}
    {staff.length > 1 ? <Word label={t.who} chosen={ask.only?.who ?? ''} items={whoItems} onPick={(who) => setOnly({ who: who || undefined })} /> : null}
    {ask.step || ask.only?.days ? <Word label={t.compare} chosen={ask.compare ?? ''} items={compares} onPick={(id) => { put({ compare: (id || undefined) as Question['compare'] }) }} /> : null}
  </div>
}
