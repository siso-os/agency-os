// origin: siso build. A sheet on its way into a table that is there: how many lines are new, changed or there already, each sum of money there and here, what was
// changed on both sides, which column goes where, and what stays out with why. After it: what came in, and the lines that stayed out as a file to mend.
// And the sheets before: who brought them, the next one from the same place, and the way back.
import { useMemo, useState, type ReactNode } from 'react'
import { Button, formatNumber, Input, Select, Switch, useToast } from '@siso-blocks/bos/ui'
import { Chips, ConfirmDialog, Fold } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { Top, type Part } from '../base/list.tsx'
import type { FieldType, Haul, Row, Table } from '../base/model.ts'
import { go, when } from '../base/words.ts'
import { backOf, linesIn, mayGoBack, stepOf, steps, type Stays } from '../goods/file.ts'
import { free, useMayChange, useMayShape } from '../goods/use.ts'
import { many } from '../store/bits.tsx'
import { fill } from '../store/words.ts'
import { Doubts } from './doubts.tsx'
import { minor } from '../money/sums.ts'
import { lastFrom, placesOf, sourceName } from '../sheets-in/again.ts'
import { brings, doing, fillable, keyOf, leftFile, matched, ownOf, planInto, runInto, stops, type IntoLine, type IntoPlan, type MoneyProofColumn, type Out } from '../sheets-in/into.ts'
import { useIntoT, type IntoT } from './into-words.ts'
import { undoMove } from './moving.ts'
import type { Column, Studied } from '../sheets-in/study.ts'
import { empty, say } from '../fields/api.ts'
import './into.css'

const SHOWN = 40, FEW = 6
const KIND: Partial<Record<FieldType, keyof IntoT>> = { number: 'aNumber', percent: 'aNumber', rating: 'aNumber', money: 'aMoney', date: 'aDay', check: 'aYes', email: 'aMail', url: 'aWeb', phone: 'aPhone', picture: 'aPicture', person: 'aPerson' }
export function whySays(t: IntoT, { why, column = '', field, said = '' }: Out): string {
  const s = said.length > 40 ? `${said.slice(0, 40)}…` : said
  return fill({ kind: t.wKind, choice: t.wChoice, link: t.wLink, twice: t.wTwice, shared: t.wShared, nameless: t.wNameless, may: t.wMay }[why], { c: column, s, k: t[KIND[field?.type ?? 'text'] ?? 'aAny'] })
}
export const saveAs = (name: string, words: string) => { const link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([words], { type: 'text/csv' })); link.download = name; link.click(); free(link.href) }
export interface Stayed { n: number; name: string; why: string }
type Col = Pick<MoneyProofColumn, 'field' | 'name' | 'currency' | 'sourceCents' | 'landedCents' | 'diffCents'> & Partial<Pick<MoneyProofColumn, 'outCents' | 'keptCents' | 'toldCents' | 'unread'>>
/** Each sum of money as the file says it, as it stands here and the difference, with where the difference is. */
export function Sums({ t, cols }: { t: IntoT; cols: readonly Col[] }) {
  if (!cols.length) return null
  return (
    <section className="ws-into-sums"><h3>{t.money}</h3>
      <ul>{cols.map((col) => {
        const sum = (cents: number) => minor(cents, col.currency), told = col.toldCents !== undefined && col.toldCents !== col.sourceCents, why = [col.outCents ? fill(t.sumOut, { s: sum(col.outCents) }) : '', col.keptCents ? fill(t.sumKept, { s: sum(col.keptCents) }) : '', col.unread ? many(col.unread, t.sumUnread) : '', told ? fill(t.sumTold, { s: sum(col.toldCents!) }) : ''].filter(Boolean)
        return <li key={col.field}><b>{col.name}</b><dl><div><dt>{t.sumThere}</dt><dd>{sum(col.sourceCents)}</dd></div><div><dt>{t.sumHere}</dt><dd>{sum(col.landedCents)}</dd></div><div data-off={col.diffCents !== (col.keptCents ?? 0) || undefined}><dt>{t.sumDiff}</dt><dd>{sum(col.diffCents)}</dd></div></dl><p>{why.length ? why.join(' ') : t.sumMatch}</p></li>
      })}</ul>
    </section>
  )
}
/** Nothing comes in while a sum does not agree, unless somebody says why that is all right. It is kept beside the file. */
export function Why({ t, value, onSay }: { t: IntoT; value: string; onSay: (words: string) => void }) {
  const ready = [t.whyLater, t.whyDrop]
  return <section className="ws-into-why"><h3>{t.whyTitle}</h3><p className="ws-into-note">{t.whyNote}</p><Chips label={t.whyTitle} value={ready.includes(value) ? value : ''} onValueChange={onSay} options={ready.map((one) => ({ value: one, label: one }))} /><Input aria-label={t.whyOwn} placeholder={t.whyOwn} value={ready.includes(value) ? '' : value} onChange={(event) => onSay(event.target.value)} /></section>
}
/** After it: what came in, how many there are now, both sums, and what stayed out, to be got back. */
export function After({ table, haul, stayed, heads, lines, file, kept = 0, onOther }: { table: Table; haul: Haul; stayed: Stayed[]; heads: string[]; lines: string[][]; file: string; kept?: number; onOther: () => void }) {
  const t = useIntoT(), box = useBox(), { lang } = useHouse(), rows = useAll('row'), now = rows.filter((one) => one.table === table.id && !one.bin).length, all = stepOf(box, haul).flatMap((one) => one.lines), made = all.filter((one) => one.made).length, less = all.filter((one) => one.binned).length, came = linesIn(box, haul) - less, left = haul.proof?.leftColumns ?? []
  const parts = [{ id: 'make', n: made, says: t.make, tone: 'ok' as const }, { id: 'change', n: came - made, says: t.change, tone: 'info' as const }, { id: 'kept', n: kept, says: t.kept, tone: 'neutral' as const }, { id: 'less', n: less, says: t.leftHere, tone: 'warn' as const }, { id: 'out', n: stayed.length, says: t.out, tone: 'crit' as const }]
  return (
    <div className="ws-into">
      <Top figure={formatNumber(came)} says={t.cameIn} line={fill(t.rowsNow, { n: formatNumber(now), t: table.name })} parts={parts.filter((one) => one.n).map(({ id, n, says, tone }): Part => ({ id, sum: n, shown: formatNumber(n), says, tone }))} />
      <Sums t={t} cols={haul.proof?.money ?? []} />
      {haul.proof?.why ? <p className="ws-into-note">{fill(t.because, { w: haul.proof.why })}</p> : null}
      {left.length ? <p className="ws-into-note">{fill(t.leftCols, { list: left.join(', ') })}</p> : null}
      {stayed.length ? <><Stay t={t} some={stayed} /><p className="ws-into-note">{t.mend}</p></> : null}
      <footer className="ws-into-foot"><Button variant="outline" onClick={onOther}>{t.other}</Button>{stayed.length ? <Button variant="outline" onClick={() => saveAs(`${file.replace(/\.\w+$/, '')} (${formatNumber(stayed.length)}).csv`, leftFile(heads, lines, stayed, lang === 'vi'))}>{stayed.length === 1 ? t.getOne : fill(t.get, { n: formatNumber(stayed.length) })}</Button> : null}<Button onClick={() => go('tables', table.id)}>{fill(t.open, { t: table.name })}</Button></footer>
    </div>
  )
}
const Stay = ({ t, some }: { t: IntoT; some: readonly Stayed[] }) => (
  <section className="ws-into-stay"><h3>{t.stay}</h3>
    <ul>{some.slice(0, SHOWN).map((one) => <li key={one.n}><span><b>{one.name || fill(t.lineN, { n: formatNumber(one.n + 1) })}</b>{one.name ? <small>{fill(t.lineN, { n: formatNumber(one.n + 1) })}</small> : null}</span><span>{one.why}</span></li>)}</ul>
    {some.length > SHOWN ? <p className="ws-into-note">{fill(t.more, { n: formatNumber(some.length - SHOWN) })}</p> : null}
  </section>
)
/** What says something else here than there. It stays as it is here until somebody presses the other one; what was changed on both sides stands first. */
function Differs({ t, plan, take, onTake }: { t: IntoT; plan: IntoPlan; take: ReadonlySet<string>; onTake: (next: ReadonlySet<string>) => void }) {
  const box = useBox(), [whole, setWhole] = useState(false), { table } = plan
  const all = plan.lines.flatMap((line: IntoLine) => { const row = box.one('row', line.row); return line.away ? [{ key: `${line.row} *`, name: line.name, field: '', both: true, ours: t.awayHere, theirs: t.bringBack }] : !row ? [] : line.differs.map((one) => { const field = table.fields.find((each) => each.id === one.field)!, words = (value: unknown) => (empty(value) ? t.nothing : say(box, table, { ...row, values: { ...row.values, [one.field]: value } } as Row, field)); return { key: `${line.row} ${one.field}`, name: line.name, field: field.name, both: one.both, ours: words(one.ours), theirs: words(one.theirs) } }) }).sort((a, z) => Number(z.both) - Number(a.both)), both = all.filter((one) => one.both).length
  if (!all.length) return null
  const set = (key: string, on: boolean) => { const next = new Set(take); if (on) next.add(key); else next.delete(key); onTake(next) }, every = all.every((one) => take.has(one.key))
  return (
    <section className="ws-into-differs"><header><div><h3>{many(all.length, t.differs)}</h3><p className="ws-into-note">{both ? `${many(both, t.both)} ${t.differsNote}` : t.differsNote}</p></div><button type="button" className="ws-quiet" onClick={() => onTake(every ? new Set() : new Set(all.map((one) => one.key)))}>{every ? t.allOurs : t.allTheirs}</button></header>
      <ul>{all.slice(0, whole ? SHOWN * 5 : FEW).map((one) => <li key={one.key}><span><b>{one.name}</b>{one.field ? <small>{one.field}{one.both ? ` · ${t.bothWays}` : ''}</small> : null}</span><div className="ws-two" role="group" aria-label={[one.name, one.field].filter(Boolean).join(', ')}><button type="button" aria-pressed={!take.has(one.key)} onClick={() => set(one.key, false)}><small>{t.here}</small>{one.ours}</button><button type="button" aria-pressed={take.has(one.key)} onClick={() => set(one.key, true)}><small>{t.there}</small>{one.theirs}</button></div></li>)}</ul>
      {!whole && all.length > FEW ? <button type="button" className="ws-quiet" onClick={() => setWhole(true)}>{fill(t.showAll, { n: formatNumber(all.length) })}</button> : null}
    </section>
  )
}
export function IntoLook({ found, table, file, target, onOther }: { found: Studied; table: Table; file: string; /** Where it goes, with the way to another place. */ target: ReactNode; onOther: () => void }) {
  const t = useIntoT(), box = useBox(), { toast } = useToast(), may = useMayChange(), shape = useMayShape()(table), fields = fillable(table), rows = useAll('row'), hauls = useAll('haul')
  const hasRows = rows.some((one) => one.table === table.id && !one.bin), [last] = useState(() => lastFrom(box, table.id, found.columns.map((one) => one.name))), [places] = useState(() => placesOf(box, table, found, matched(table, found.columns)))
  const [to, setTo] = useState(places.to), [asked, setKey] = useState<number | null>(), [grow, setGrow] = useState(shape), [keepLocal, setKeepLocal] = useState(!!last), [said, setSaid] = useState<ReadonlyMap<number, Partial<Column>>>(new Map()), [take, setTake] = useState<ReadonlySet<string>>(new Set()), [less, setLess] = useState(false), [reason, setReason] = useState(''), [done, setDone] = useState<{ haul: Haul; kept: number; stayed: Stayed[] }>()
  const number = asked === undefined ? places.own ?? ownOf(table, found, to) : asked ?? undefined, key = asked === undefined ? keyOf(table, found, to, number !== undefined) : asked !== null && to[asked] ? asked : undefined, own = number ?? key, source = places.source ?? sourceName(file)
  // Worked out again when something in it changed, not for every letter typed beside it.
  const plan = useMemo(() => planInto(box, table, found, { to, ...(key === undefined ? {} : { key }), ...(own === undefined ? {} : { own }), source, grow, said, may, keepLocal, take }), [box, table, found, to, key, own, source, grow, said, may, keepLocal, take, rows, hauls])
  if (done) return <After table={table} haul={done.haul} kept={done.kept} stayed={done.stayed} heads={found.columns.map((one) => one.name)} lines={found.lines} file={file} onOther={onOther} />
  const by = (does: string) => plan.lines.filter((one) => one.does === does), todo = doing(plan), stayed = by('out').map(({ n, name, out }): Stayed => ({ n, name, why: out.map((one) => whySays(t, one)).join('. ') })), part = (id: 'make' | 'change' | 'same' | 'kept' | 'out', tone: Part['tone']): Part => ({ id, tone, sum: by(id).length, shown: formatNumber(by(id).length), says: t[id] })
  const drop = less ? plan.gone.map((one) => one.row) : [], stop = stops(plan, reason), ready = !stop && brings(box, plan, drop), news = [...plan.fresh.values()].flat(), sample = (n: number) => [...new Set(found.lines.map((line) => line[n] ?? '').filter(Boolean))].slice(0, 3).join(' · '), was = new Map(places.renamed.map((one) => [one.n, one.was]))
  const run = () => { const haul = runInto(box, plan, file, { why: reason, drop }); if (!haul) return; const came = linesIn(box, haul); setDone({ haul, kept: by('kept').length, stayed }); toast({ type: 'success', title: came === 1 ? t.cameOne : fill(t.came, { n: formatNumber(came) }), action: { label: t.undo, onClick: () => { box.undo(); onOther() } } }) }
  return (
    <div className="ws-into">
      <Top figure={formatNumber(todo.length)} says={todo.length === 1 ? t.line : todo.length ? t.lines : t.none} {...(last ? { line: fill(t.since, { f: last.file, w: when(last.at) }) } : {})} parts={[part('make', 'ok'), part('change', 'info'), part('kept', 'neutral'), part('same', 'neutral'), part('out', 'crit')].filter((one) => one.sum)}>{target}</Top>
      <Doubts columns={plan.columns} off={(n) => !to[n]} t={t} onSay={(n, one) => setSaid(new Map(said).set(n, one))} />
      <Sums t={t} cols={plan.moneyProof.columns} />
      {!plan.moneyProof.ok && todo.length ? <Why t={t} value={reason} onSay={setReason} /> : null}
      <Differs t={t} plan={plan} take={take} onTake={setTake} />
      {stayed.length ? <div><Stay t={t} some={stayed} />{todo.length ? <p className="ws-into-note">{t.others}</p> : null}</div> : null}
      {plan.gone.length ? <section className="ws-into-gone"><Switch label={many(plan.gone.length, t.dropGone)} checked={less} onCheckedChange={(on: boolean) => setLess(on)} /><p className="ws-into-note">{plan.gone.slice(0, 5).map((one) => one.name || one.key).join(', ')}{plan.gone.length > 5 ? ` ${fill(t.more, { n: formatNumber(plan.gone.length - 5) })}` : ''}. {t.goneNote}</p></section> : null}
      {plan.part ? <p className="ws-into-note">{fill(t.partOnly, { n: formatNumber(plan.part) })}</p> : null}
      <Fold title={t.columns} says={[...places.renamed.map((one) => fill(t.wasCalled, { c: found.columns[one.n]!.name, w: one.was })), ...plan.leftColumns.map((one) => `${one}: ${t.stays.toLowerCase()}`)].slice(0, 2).join(', ') || undefined} open={!last || places.renamed.length > 0 || places.missing.length > 0}>
        {places.missing.length ? <p className="ws-into-note">{fill(t.missing, { list: places.missing.join(', ') })}</p> : null}
        <ul className="ws-into-map">{found.columns.map((column, n) => <li key={n}><span><b>{column.name}{was.has(n) ? <em>{fill(t.wasShort, { w: was.get(n)! })}</em> : null}</b><small>{sample(n)}</small></span><Select className="ws-box" aria-label={column.name} value={to[n] ?? ''} onChange={(event) => { const id = event.target.value; setTo(to.map((one, k) => (k === n ? id || undefined : id && one === id ? undefined : one))) }}><option value="">{n === own ? t.ownNumber : t.stays}</option>{fields.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Select></li>)}
          <li><span><b>{t.key}</b><small>{t.keyNote}</small></span><Select className="ws-box" aria-label={t.key} value={own ?? ''} onChange={(event) => setKey(event.target.value === '' ? null : Number(event.target.value))}><option value="">{t.everyNew}</option>{found.columns.map((column, n) => <option key={n} value={n}>{column.name}</option>)}</Select></li></ul>
        {table.stock && to.includes(table.stock.field) ? <p className="ws-into-note">{t.stock}</p> : null}
      </Fold>
      {hasRows ? <Switch label={t.keepLocal} checked={keepLocal} onCheckedChange={(on: boolean) => setKeepLocal(on)} /> : null}
      {shape && (news.length || !grow) ? <Switch label={grow ? fill(t.grow, { n: formatNumber(news.length), list: news.slice(0, 4).map((one) => one.label).join(', ') }) : fill(t.grow, { n: '', list: '…' }).replace(/\s+/g, ' ')} checked={grow} onCheckedChange={(on: boolean) => setGrow(on)} /> : null}
      <footer className="ws-into-foot">{stop ? <p className="ws-into-note">{stop === 'asks' ? t.stopAsks : t.stopSums}</p> : null}<Button variant="outline" onClick={onOther}>{t.other}</Button><Button disabled={!ready} onClick={run}>{todo.length === 1 ? t.bringOne : todo.length || !ready ? fill(t.bring, { n: formatNumber(todo.length) }) : t.settle}</Button></footer>
    </div>
  )
}
const pick = (onFile: (file: File) => void) => { const input = document.createElement('input'); input.type = 'file'; input.accept = '.xlsx,.csv,.tsv,.txt,text/csv'; input.onchange = () => { const file = input.files?.[0]; if (file) onFile(file) }; input.click() }
/** The sheets that went into a table before: when, by whom, how many. The next one from the same place, and the way back. */
export function Hauls({ onAgain }: { onAgain: (table: string, file: File) => void }) {
  const t = useIntoT(), box = useBox(), all = useAll('haul'), people = usePeople(), [asked, setAsked] = useState<Haul>(), some = steps(all).filter((one) => box.one('table', one.table)).slice(0, 10); if (!some.length) return null
  return (
    <section className="ws-into-past"><h3>{t.before}</h3>
      <ul>{some.map((one) => { const proof = one.proof?.money?.length ? one.proof.money.every((col) => !col.diffCents) ? t.sumMatch : one.proof.why ? fill(t.because, { w: one.proof.why }) : '' : '', table = box.one('table', one.table)!; return (
        <li key={one.id} data-back={one.back ? '' : undefined}><span><b>{one.file}</b><small>{[[...new Set(stepOf(box, one).flatMap((each) => box.one('table', each.table)?.name ?? []))].join(', '), many(linesIn(box, one), t.filled), when(one.at), people.get(one.by)?.name ?? '', one.back ? t.wasBack : ''].filter(Boolean).join(' · ')}</small>{proof ? <small>{proof}</small> : null}</span>
          <span className="ws-into-do">{one.back ? null : <Button size="sm" variant="outline" onClick={() => pick((file) => onAgain(table.id, file))}>{t.again}</Button>}{mayGoBack(one) ? <Button size="sm" variant="outline" onClick={() => setAsked(one)}>{t.back}</Button> : null}</span></li>) })}</ul>
      {asked ? <TakeBack t={t} haul={asked} onDone={() => setAsked(undefined)} /> : null}
    </section>
  )
}
/** What holds some of it is said first; the rest goes only when somebody asks for that. */
function TakeBack({ t, haul, onDone }: { t: IntoT; haul: Haul; onDone: () => void }) {
  const box = useBox(), { toast } = useToast(), [plan] = useState(() => stepOf(box, haul).flatMap((one) => backOf(box, one))), stays = plan.filter((one) => one.stays && one.stays !== 'gone'), goes = plan.filter((one) => !one.stays).length, of = (why: Stays) => stays.filter((one) => one.stays === why), names = (why: Stays) => { const all = of(why), first = all.slice(0, 3).map((one) => one.name).filter(Boolean).join(', '); return all.length > 3 ? `${first} ${fill(t.more, { n: formatNumber(all.length - 3) })}` : first }
  const holders = [...new Set(of('used').flatMap((one) => (one.by?.table ? box.one('table', one.by.table)?.name : undefined) ?? t.elsewhere))].join(', ')
  return (
    <ConfirmDialog open onOpenChange={(next) => { if (!next) onDone() }} title={fill(t.backTitle, { n: haul.file })} description={goes ? many(goes, t.backLine) : t.backNone} confirmLabel={!goes ? t.fine : stays.length ? many(goes, t.backRest) : t.back} cancelLabel={t.cancel} onConfirm={() => { if (!goes) return; const n = undoMove(box, haul, true); toast({ type: 'success', title: fill(t.backDone, { n: formatNumber(n) }), action: { label: t.undo, onClick: () => { box.undo() } } }) }}>
      {stays.length ? <ul className="ws-into-holds">{of('used').length ? <li><b>{fill(many(of('used').length, t.heldBy), { t: holders })}</b><small>{names('used')}</small></li> : null}{of('later').length ? <li><b>{many(of('later').length, t.heldLater)}</b><small>{names('later')}</small></li> : null}{of('moved').length ? <li><b>{many(of('moved').length, t.heldMoved)}</b><small>{names('moved')}</small></li> : null}</ul> : null}
    </ConfirmDialog>
  )
}
