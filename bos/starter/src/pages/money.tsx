// origin: siso build. The money: what is in each account, where it comes from and goes, and what is left of the month.
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { formatMoney } from '@siso-blocks/ui'
import { BalanceCard, FlowPlot, HundredPlot, ListCard, PnlStatement } from '@siso-blocks/bos'
import { useDesk } from '../desk.tsx'
import { Head, Panel, Two } from './bits.tsx'

export function Money() {
  const desk = useDesk(), { b, t } = desk, taken = b.takings.now.reduce((sum, one) => sum + one, 0) * 2, part = (share: number) => Math.round(taken * share)
  const owing = desk.recs.filter((one) => (one.paid ?? 0) < 1 && one.value > 0).sort((a, z) => z.value * (1 - (z.paid ?? 0)) - a.value * (1 - (a.paid ?? 0)))
  return (
    <>
      <Head title={t.money} />
      <Two side={<>
        <BalanceCard accounts={b.accounts.map((one, i) => ({ ...one, tone: (['action', 'ok', 'info'] as const)[i % 3] }))} moved={{ by: b.takings.now.at(-1)!, text: t.today }}
          actions={[{ id: 'in', label: b.lang === 'vi' ? 'Nhận tiền' : 'Take money', icon: <ArrowDownRight />, onPick: () => desk.say(t.money) }, { id: 'out', label: b.lang === 'vi' ? 'Trả tiền' : 'Pay', icon: <ArrowUpRight />, onPick: () => desk.say(t.money) }]} />
        <ListCard title={t.owes} show={5} foot={{ label: t.all, href: desk.href('work') }} rows={owing.map((one) => ({ id: one.id, title: one.who, line: one.title, who: one.who, value: formatMoney(Math.round(one.value * (1 - (one.paid ?? 0)))), href: desk.href(`work/${one.id}`) }))} />
      </>}>
        <Panel title={t.inOut}><FlowPlot label={t.inOut} stops={b.money.stops} links={b.money.links} format={desk.short} short={desk.short} height={340} /></Panel>
        <Panel title={t.result}><PnlStatement lines={[{ id: 'in', label: t.income, value: taken, kind: 'income' }, { id: 'cost', label: t.costs, value: part(.31), kind: 'cost' }, { id: 'wages', label: t.wages, value: part(.33), kind: 'cost' }, { id: 'rent', label: t.rent, value: part(.14), kind: 'cost' }, { id: 'left', label: t.left, value: taken - part(.31) - part(.33) - part(.14), kind: 'total' }]} /></Panel>
        <Panel title={b.split.title}><HundredPlot label={b.split.title} parts={b.split.parts.map(([label, value], i) => ({ id: `${i}`, label, value }))} format={desk.short} /></Panel>
      </Two>
    </>
  )
}
