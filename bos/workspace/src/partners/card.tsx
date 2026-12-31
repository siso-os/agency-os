// origin: siso build. The partners on the first page: what is owed to them and when, else what they brought this month, and whose faces stand behind it.
import { useMemo } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { Bust } from '../base/bust.tsx'
import { to, words } from '../base/words.ts'
import { Bare, HomeCard, put } from '../home/card.tsx'
import { isOwner } from '../base/line.ts'
import { dayKey } from '../fields/values.ts'
import { full, short } from '../today/say.ts'
import { broughtIn, deskSummary } from './engine.ts'
import { daySays, monthSays } from './parts.tsx'

const useT = words(
  { due: 'to pay partners', on: 'On {day}. {who}', soon: 'Next pay day {day}', month: 'from partners in {month}', best: 'Most from {who}', ask: 'ask to be a partner|asks to be a partner', all: 'partners', none: 'Nobody brought a customer this month' },
  { due: 'cần trả đối tác', on: 'Vào {day}. {who}', soon: 'Kỳ trả tới {day}', month: 'từ đối tác trong {month}', best: 'Nhiều nhất từ {who}', ask: 'người xin làm đối tác|người xin làm đối tác', all: 'đối tác', none: 'Tháng này chưa ai giới thiệu khách' },
)
export default function PartnersCard() {
  const box = useBox(), t = useT(), { currency } = useHouse(), me = useMe(), now = useNow(60_000), rows = useAll('row'), orders = useAll('order'), paid = useAll('payment'), bills = useAll('bill'), asked = useAll('query')
  const { all, summary, some, sold } = useMemo(() => {
    const month = dayKey(now).slice(0, 7), summary = deskSummary(box, now), all = summary.rows.filter((one) => one.state === 'active'), some = all.map((row) => ({ row, sold: broughtIn(row, month).sold })).filter((one) => one.sold).sort((a, z) => z.sold - a.sold)
    return { all, summary, some, sold: some.reduce((n, one) => n + one.sold, 0) }
  }, [box, now, rows, orders, paid, bills, asked])
  if (!all.length && !summary.waiting.applied) return null
  const faces = [...new Map([...some.map((one) => one.row), ...all].map((one) => [one.id, one])).values()].slice(0, 4), owner = isOwner(me)
  const art = faces.length ? <span className="ws-sc-faces">{faces.map((one) => <Bust key={one.id} name={one.name} size={52} />)}</span> : <Bare id="partners" />
  const card = { href: to('partners'), icon: 'Handshake:ok', hue: 160, art }, due = owner ? summary.totalDue : 0, best = some[0]?.row.name ?? ''
  if (due > 0) return <HomeCard {...card} figure={short(due, currency)} whole={full(due, currency)} says={t.due} line={t.on.replace('{day}', summary.nextPayDay ? daySays(summary.nextPayDay) : '').replace('{who}', summary.rows.filter((one) => one.ledger.due > 0).map((one) => one.name.split(' ')[0]).join(', '))} />
  if (sold > 0 && owner) return <HomeCard {...card} figure={short(sold, currency)} whole={full(sold, currency)} says={t.month.replace('{month}', monthSays(dayKey(now).slice(0, 7)))} line={t.best.replace('{who}', best)} />
  if (summary.waiting.applied) { const [many = '', one = ''] = t.ask.split('|'); return <HomeCard {...card} figure={put('{n}', summary.waiting.applied)} says={summary.waiting.applied === 1 ? one : many} line={summary.rows.filter((row) => row.state === 'asked').map((row) => row.name).join(', ')} /> }
  return <HomeCard {...card} figure={String(all.length)} says={t.all} line={best ? t.best.replace('{who}', best) : t.none} />
}
