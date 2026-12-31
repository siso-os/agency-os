// origin: siso build. What a look at a file says before anything is written, and how it went after. It draws what it is given and does nothing by itself.
import type { ReactNode } from 'react'
import { ArrowLeftRight, CircleCheck, TriangleAlert, Undo2 } from 'lucide-react'
import { Button, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@siso-blocks/bos/ui'
import { fill } from '../base/money-say.ts'
import { when } from '../base/words.ts'
import type { Area } from './format.ts'
import type { Does, Report } from './move.ts'
import type { Did, Looked } from './names.ts'
import { useT } from './said-words.ts'
import { WhereItIs } from './where.tsx'
import { AREA_NAMES, kindsSaid } from './words.ts'

const DOES: readonly Does[] = ['make', 'there', 'change', 'kept', 'gone', 'out'], SHOWN = 20

/** What comes in, a row for each kind of thing. A column in which nothing stands is not there. */
function Areas({ report }: { report: Report }) {
  const t = useT(), vi = t.vi === 'vi', rows = (Object.keys(AREA_NAMES) as Area[]).flatMap((area) => { const all = report.areas[area]; return all ? [[area, all] as const] : [] }), shown = DOES.filter((does) => rows.some(([, all]) => all[does]))
  if (!rows.length) return null
  return <div className="ws-moving-wide"><Table aria-label={t.would}><TableHeader><TableRow><TableHead scope="col">{t.area}</TableHead>{shown.map((does) => <TableHead key={does} scope="col" className="text-right">{t[does]}</TableHead>)}</TableRow></TableHeader><TableBody>{rows.map(([area, all]) => <TableRow key={area}><TableHead scope="row">{AREA_NAMES[area][vi ? 1 : 0]}</TableHead>{shown.map((does) => <TableCell key={does} data-none={all[does] ? undefined : ''} data-out={does === 'out' && all[does] ? '' : undefined}>{(all[does] ?? 0).toLocaleString(vi ? 'vi-VN' : 'en-GB')}</TableCell>)}</TableRow>)}</TableBody></Table></div>
}
function Said({ bad, title, line, children }: { bad?: boolean; title: string; line?: ReactNode; children?: ReactNode }) {
  return <section className="ws-moving-said" data-bad={bad ? '' : undefined} role={bad ? 'alert' : 'status'}><header>{bad ? <TriangleAlert aria-hidden="true" /> : <CircleCheck aria-hidden="true" />}<div><b>{title}</b>{line ? <p>{line}</p> : null}</div></header>{children}</section>
}
interface Way { /** Something runs: nothing may be pressed. */ busy: boolean; /** Asked once more in the same place. */ asked: ReactNode; /** Opens that question. */ ask: () => void }
export function SeenIn({ one, name, money, busy, asked, ask, leave, drop, other }: Way & { one: Extract<Looked, { what: 'in' }>; name: string; money: (cents: number) => string; leave: (names: string[]) => void; drop: () => void; other: ReactNode }) {
  const t = useT(), vi = t.vi === 'vi'
  const report = one.report, open = report?.out.filter((each) => !each.named && each.area) ?? [], names = open.map((each) => `${each.area}/${each.id}`)
  return <Said bad={!one.ok} title={one.ok ? t.would : t.cannot} line={one.ok && report ? fill(t.wouldOf, { name, n: report.lines.toLocaleString(vi ? 'vi-VN' : 'en-GB') }) : t.cannotLine}>
    {one.ok || !one.words ? null : <ul className="ws-moving-why">{one.words.split('\n').filter(Boolean).map((why) => <li key={why}>{why}</li>)}</ul>}
    {report ? <Areas report={report} /> : null}
    {report?.out.length ? <div className="ws-moving-outs"><b>{t.outs}</b><ul>{report.out.slice(0, SHOWN).map((each) => <li key={`${each.line} ${each.id}`}><span>{each.area ? `${AREA_NAMES[each.area][vi ? 1 : 0]} ${each.id}` : fill(t.at, { n: each.line })}</span>{each.words}</li>)}</ul>{report.outs > SHOWN ? <small>{fill(t.more, { n: report.outs - SHOWN })}</small> : null}
      {names.length ? <div><Button size="sm" variant="outline" disabled={busy} onClick={() => leave([...one.leave, ...names])}>{fill(t.leave, { n: names.length })}</Button><small>{t.leaveLine}</small></div> : null}</div> : null}
    {one.ok && report ? <p>{[fill(t.owed, { theirs: money(report.owed.said.theirs), ours: money(report.owed.said.ours) }), report.known ? fill(t.known, { n: report.known }) : '', report.fetch ? fill(t.files, { n: report.fetch }) : ''].filter(Boolean).join(' ')}</p> : null}
    {asked || <div className="ws-moving-foot">{one.ok ? <Button size="sm" disabled={busy} onClick={ask}><ArrowLeftRight aria-hidden="true" />{t.go}</Button> : null}{other}<Button size="sm" variant="outline" disabled={busy} onClick={drop}>{t.drop}</Button></div>}
  </Said>
}
export function SeenUndo({ one, busy, asked, ask, keep }: Way & { one: Extract<Looked, { what: 'undo' }>; keep: () => void }) {
  const t = useT(), vi = t.vi === 'vi', { undone } = one, said = (all: Record<string, number> = {}) => kindsSaid(all, vi)
  return <Said bad={!one.ok} title={one.ok ? t.undoWould : t.cannot} line={one.ok && undone ? fill(t.undoLine, { out: undone.out, back: undone.back }) : t.cannotLine}>
    {one.ok || !one.words ? null : <ul className="ws-moving-why">{one.words.split('\n').filter(Boolean).map((why) => <li key={why}>{why}</li>)}</ul>}
    {undone && Object.keys(undone.stays).length ? <p>{fill(t.stays, { what: said(undone.stays) })}</p> : undone && Object.keys(undone.used).length ? <p>{fill(t.used, { what: said(undone.used) })}</p> : null}
    {asked || <div className="ws-moving-foot">{one.ok ? <Button size="sm" disabled={busy} onClick={ask}><Undo2 aria-hidden="true" />{t.undoGo}</Button> : undone && !one.keep && Object.keys(undone.used).length ? <Button size="sm" variant="outline" disabled={busy} onClick={keep}>{t.keepUsed}</Button> : null}</div>}
  </Said>
}
export function Went({ one: { what, ok, at, stopped, words: why, undone, report } }: { one: Did }) {
  const t = useT()
  return stopped ? <Said bad title={t.stopped} line={t.stoppedLine} /> : !ok ? <Said bad title={t.failed} line={t.failedLine}>{why ? <ul className="ws-moving-why">{why.split('\n').filter(Boolean).map((each) => <li key={each}>{each}</li>)}</ul> : null}</Said>
  : what === 'in' ? <Said title={t.did} line={fill(t.didLine, { when: when(at) })}>{report ? <><Areas report={report} /><WhereItIs report={report} /></> : null}</Said> : what === 'undo' ? <Said title={t.undid} line={fill(t.undidLine, { out: undone?.out ?? 0, back: undone?.back ?? 0, when: when(at) })} /> : <Said title={t.wentBack} line={fill(t.wentBackLine, { when: when(at) })} />
}
