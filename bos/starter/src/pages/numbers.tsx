// origin: siso build. A board of charts each person lays out their own way: carry them, change their size, put them away, add others.
import { formatMoneyShort } from '@siso-blocks/ui'
import { BarsPlot, HourHeatmap, RankingBars, RidgePlot, SharePlot, TargetDial, TrendPlot, WidgetBoard, YearPlot, localBoardStore, type BoardWidgetDef } from '@siso-blocks/bos'
import { dayAt, monthSoFar, run } from '../business.ts'
import { useDesk } from '../desk.tsx'

export function Numbers() {
  const desk = useDesk(), { b, t } = desk, all = [...b.takings.before, ...b.takings.now], taken = b.takings.now.reduce((sum, one) => sum + one, 0), month = monthSoFar(b), seed = b.name.length * 977
  const widgets: BoardWidgetDef[] = [
    { id: 'takings', title: b.takings.title, size: 'L', height: 260, render: () => <TrendPlot label={b.takings.title} height={250} x="day" rows={all.map((value, i) => ({ day: dayAt(i - all.length + 1), value }))} series={[{ key: 'value', label: t.takings, fill: 'gradient' }]} format={desk.short} short={desk.short} zoom /> },
    { id: 'goal', title: b.goal.title, size: 'S', height: 220, render: () => <TargetDial bare title={b.goal.title} actual={month.have} goal={b.goal.need} elapsed={month.share} money /> },
    { id: 'split', title: b.split.title, size: 'S', height: 220, render: () => <SharePlot label={b.split.title} height={220} slices={b.split.parts.map(([label, value], i) => ({ id: `${i}`, label, value }))} format={desk.short} short={desk.short} /> },
    { id: 'people', title: t.bring, size: 'S', height: 220, render: () => <RankingBars bare title={t.bring} money showShare={false} rows={b.people.map((one, i) => ({ id: one.id, label: one.name, value: desk.recs.filter((r) => r.by === one.id).reduce((sum, r) => sum + r.value, 0), previousRank: ((i + 1) % b.people.length) + 1 })).sort((a, z) => z.value - a.value)} /> },
    { id: 'stages', title: b.thing.many, size: 'M', height: 240, render: () => <BarsPlot label={b.thing.many} height={240} x="stage" rows={b.stages.map((one) => ({ stage: one.label, value: desk.recs.filter((r) => r.stage === one.id).length }))} series={[{ key: 'value', label: b.thing.many }]} shape="squares" /> },
    { id: 'hours', title: t.busiest, size: 'M', height: 240, render: () => <HourHeatmap values={Array.from({ length: 7 }, (_, day) => run(seed + day * 31, 24, 0, day > 4 ? 14 : 9).map((n, hour) => (hour < 8 || hour > 20 ? 0 : n)))} /> },
    { id: 'year', title: t.year, size: 'L', height: 200, render: () => <YearPlot label={b.thing.many} span={b.lang === 'vi' ? 'năm qua' : 'the last year'} unit={{ one: b.thing.one.toLowerCase(), other: b.thing.many.toLowerCase() }} days={run(seed, 364, -3, 9).map((count, i) => ({ date: dayAt(i - 363), count: Math.max(0, count) }))} /> },
    { id: 'spread', title: `${t.takings}: ${b.people.length} ${t.people}`, size: 'M', height: 260, defaultOn: false, render: () => <RidgePlot label={t.withWho} groups={b.people.slice(0, 5).map((one, p) => ({ id: one.id, label: one.name, values: run(seed + p * 17, 60, 10 + p * 4, 60 + p * 9) }))} /> },
  ]
  return <WidgetBoard title={t.numbers} subtitle={`${b.name} · ${formatMoneyShort(taken)}`} widgets={widgets} store={localBoardStore(`starter:${b.id}`)} />
}
