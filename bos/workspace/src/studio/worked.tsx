// origin: siso build. What worked: every piece that is out, best first, against what is usual for the same account, and one press to make another like it.
import { Upload } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { MoreMenu } from '@siso-blocks/bos/desk'
import type { Clip } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { to } from '../base/words.ts'
import { fill } from '../base/money-say.ts'
import { breakoutStats, parseMetricsCsv } from './engine.ts'
import { Still } from './screen.tsx'
import { count, times, useT } from './words.ts'

export function Worked({ clips, onUpdate, onAnother }: { clips: Clip[]; onUpdate: (id: string, part: Partial<Clip>) => void; onAnother: (from: Clip) => void }) {
  const t = useT(), { toast } = useToast(), stats = breakoutStats(clips), out = clips.filter((one) => stats.has(one.id)).sort((a, z) => stats.get(z.id)!.multiple - stats.get(a.id)!.multiple), best = Math.max(1, ...out.map((one) => stats.get(one.id)!.multiple)), top = out[0]
  if (!top) return <div className="ws-st-page"><Nothing scene="finding-nothing" title={t.noBreakouts} line={t.noBreakoutsLine} under /></div>
  const read = async (one: Clip, file: File | undefined) => { if (!file) return; const rows = parseMetricsCsv(await file.text()); if (!rows.length) return toast({ type: 'error', title: one.title, description: t.noFigures }); onUpdate(one.id, { posted: [...(one.posted ?? []), ...rows] }) }
  const ask = (one: Clip) => { const file = document.createElement('input'); file.type = 'file'; file.accept = '.csv,text/csv'; file.onchange = () => void read(one, file.files?.[0]); file.click() }
  return (
    <div className="ws-st-page">
      <p className="ws-st-say">{stats.get(top.id)!.isBreakout ? fill(t.bestSay, { name: top.title, n: times(stats.get(top.id)!.multiple) }) : t.usualSay}</p>
      <ul className="ws-st-worked">{out.map((one) => { const its = stats.get(one.id)!; return (
        <li key={one.id} data-best={its.isBreakout || undefined}>
          <a href={to('studio', one.id)} aria-label={one.title}><Still clip={one} moves /></a>
          <div><a href={to('studio', one.id)}>{one.title}</a><span>{[one.for?.label, one.posted?.map((each) => each.outlet).filter(Boolean).join(', '), t[`k_${one.kind}`]].filter(Boolean).join(' · ')}</span><i style={{ inlineSize: `${Math.max(4, (its.multiple / best) * 100)}%` }}><u style={{ insetInlineStart: `${100 / its.multiple}%` }} hidden={its.multiple <= 1} /></i></div>
          <p><strong>{its.isBreakout ? fill(t.timesUsual, { n: times(its.multiple) }) : its.multiple < 0.7 ? t.under : t.about}</strong><span>{fill(t.seenBy, { n: count(its.views) })}</span></p>
          {its.isBreakout ? <Button onClick={() => onAnother(one)}>{t.makeAnother}</Button> : <span />}
          <MoreMenu label={one.title} items={[!its.isBreakout && { id: 'more', label: t.makeAnother, onSelect: () => onAnother(one) }, { id: 'csv', label: t.importCsv, icon: <Upload aria-hidden="true" />, onSelect: () => ask(one) }]} />
        </li>) })}</ul>
    </div>
  )
}
