// origin: siso build. Two weeks of takings over the two before. A file of its own, so its chart is fetched after the page it stands on.
import { intlLocale } from '@siso-blocks/ui'
import { MixPlot } from '@siso-blocks/bos'
import { dayAt } from '../business.ts'
import { useDesk } from '../desk.tsx'

export default function Takings() {
  const desk = useDesk(), { b, t } = desk
  const sayDay = (value: string) => new Date(`${value}T00:00:00Z`).toLocaleDateString(intlLocale(b.lang), { day: 'numeric', month: 'short', timeZone: 'UTC' })
  return (
    <MixPlot label={b.takings.title} height={230} format={desk.short} short={desk.short} sayX={sayDay} x="day" rows={b.takings.now.map((now, i) => ({ day: dayAt(i - b.takings.now.length + 1), now, before: b.takings.before[i] ?? null }))}
      bars={[{ key: 'now', label: t.now }]} lines={[{ key: 'before', label: t.before, stroke: 'dashed' }]} />
  )
}
