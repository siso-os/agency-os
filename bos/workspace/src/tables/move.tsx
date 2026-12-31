// origin: siso build. A whole shop moving over from Shopify, WooCommerce or another shop system: the files it hands out, what of them comes, what is here already and what stays
// behind with why, all before anything is made. After it, one press that takes all of it back, for a day.
import { useMemo, useState } from 'react'
import { FileSpreadsheet, Plus, X } from 'lucide-react'
import { Button, Switch, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { ConfirmDialog } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Top, type Part as Slice } from '../base/list.tsx'
import type { Haul } from '../base/model.ts'
import { Head } from '../base/parts.tsx'
import { clock, go } from '../base/words.ts'
import { asCsv, backOf, linesIn, stepOf } from '../goods/file.ts'
import { useMayChange } from '../goods/use.ts'
import { fill } from '../store/words.ts'
import { useMoveT, wordsOf } from './move-words.ts'
import { coming, homes, planMove, runMove, undoMove, type Step } from './moving.ts'
import { outLines, type Said, type ShopFile } from '../sheets-in/shopfile.ts'
import { saveAs } from './into.tsx'
import { WHY } from '../sheets-in/study.ts'
import './into.css'
import './move.css'

type T = ReturnType<typeof useMoveT>
const PARTS = ['goods', 'people', 'orders'] as const, SHOWN = 30
const short = (said: string) => (said.length > 40 ? `${said.slice(0, 40)}…` : said)
const whyOf = (t: T, off: NonNullable<Step<Said>['off']>, said = '') => fill(t[off === 'money' ? 'money2' : off], { s: short(said) })

export function MovePage({ files, onAdd, onDrop, onOther }: { files: ShopFile[]; onAdd: (files: FileList) => void; onDrop: (n: number) => void; onOther: () => void }) {
  const t = useMoveT(), box = useBox(), house = useHouse(), may = useMayChange(), rows = useAll('row'), tables = useAll('table'), hauls = useAll('haul'), { toast } = useToast(), [online, setOnline] = useState(false), [did, setDid] = useState<{ id: string; left: Record<string, Step<Said>[]> }>(), [asks, setAsks] = useState(false)
  const plan = useMemo(() => planMove(box, files), [box, files, rows, tables]), home = homes(box), n = coming(plan), makers = [...new Set(files.map((one) => t[one.maker]))].join(', '), name = fill(t.from, { m: makers })
  const haul = did && hauls.find((one) => one.id === did.id), left: Record<string, Step<Said>[]> = did?.left ?? Object.fromEntries(PARTS.map((part) => [part, (plan[part] as Step<Said>[]).filter((one) => one.does === 'out')])), stays = PARTS.flatMap((part) => left[part]!)
  const why = new Map(stays.map((one) => [one.one, whyOf(t, one.off!, one.one.said)])), save = () => { for (const file of files) { const some = outLines(file, new Set(why.keys())); if (some.length) saveAs(file.name.replace(/\.\w+$/, '') + ` (${formatNumber(some.length)}).csv`, `\ufeff${asCsv([[...file.heads, WHY[house.lang === 'vi' ? 1 : 0]], ...some.map(({ line, one }) => [...line, why.get(one) ?? ''])])}`) } }
  const shut = PARTS.flatMap((part) => { const table = home[part]; return table && plan[part].some((one) => one.does === 'make') && !may(table) ? [table.name] : [] })
  const run = () => { const made = runMove(box, files, { online, words: wordsOf(house.lang === 'vi'), name }); if (!made) return; const many = linesIn(box, made); setDid({ id: made.id, left }); toast({ type: 'success', title: many === 1 ? t.cameOne : fill(t.came, { n: formatNumber(many) }) }) }
  const stayList = stays.length ? <section className="ws-into-stay"><h3>{t.stay}</h3>
    <ul>{stays.slice(0, SHOWN).map((one, k) => <li key={k}><span><b>{one.name || fill(t.line, { n: formatNumber(one.one.at[0]! + 2) })}</b><small>{one.file.name}</small></span><span>{why.get(one.one)}</span></li>)}</ul>
    {stays.length > SHOWN ? <p className="ws-into-note">{fill(t.more, { n: formatNumber(stays.length - SHOWN) })}</p> : null}
  </section> : null
  if (did && haul) return <Came t={t} haul={haul} name={name} onBack={() => setAsks(true)} onOther={onOther} onSave={stays.length ? save : undefined}>{stayList}{asks ? <Back t={t} haul={haul} onDone={(many) => { setAsks(false); if (many !== undefined) toast({ type: 'success', title: fill(t.backDone, { n: formatNumber(many) }) }) }} /> : null}</Came>
  const count = (part: (typeof PARTS)[number], does: Step<unknown>['does']) => plan[part].filter((one) => one.does === does).length, sum = (does: Step<unknown>['does']) => PARTS.reduce((all, part) => all + count(part, does), 0)
  const slices: Slice[] = [{ id: 'make', sum: n, shown: formatNumber(n), says: n === 1 ? t.comeOne : t.come, tone: 'ok' }, { id: 'there', sum: sum('there'), shown: formatNumber(sum('there')), says: t.there, tone: 'info' }, { id: 'out', sum: sum('out'), shown: formatNumber(sum('out')), says: t.out, tone: 'crit' }]
  const goods = plan.goods.filter((one) => one.does === 'make'), people = plan.people.filter((one) => one.does === 'make'), agreed = people.filter((one) => one.one.mail).length, waits = plan.orders.filter((one) => one.does === 'make' && one.one.went === 'waits').length, priceless = goods.filter((one) => one.one.price === undefined).length, lost = [...new Set(plan.lost.map((one) => one.name))], money = home.goods?.fields.find((one) => one.id === home.goods!.sell!.price)?.currency ?? box.one('house', 'house')!.currency
  const know = [goods.length ? fill(t.money, { c: money }) : '', priceless ? fill(t.priceless, { n: formatNumber(priceless) }) : '', plan.shares.length ? fill(t.shares, { l: plan.shares.join(', ') }) : '', goods.some((one) => one.one.pictures.length) ? t.pictures : '', people.length ? (people.some((one) => one.one.mail !== undefined) ? fill(t.agreed, { n: formatNumber(agreed) }) : t.unasked) : '', plan.orders.some((one) => one.does === 'make') ? t.past : '', waits ? fill(t.waiting, { n: formatNumber(waits) }) : '', lost.length ? fill(t.lost, { l: `${lost.slice(0, 12).join(', ')}${lost.length > 12 ? ` ${fill(t.more, { n: formatNumber(lost.length - 12) })}` : ''}` }) : ''].filter(Boolean)
  return (
    <div className="ws-sheet"><Head title={name} />
      <div className="ws-into">
        <Top figure={formatNumber(n)} says={n === 1 ? t.comeOne : t.come} parts={slices} line={n ? t.trial : t.nothing} />
        <ul className="ws-move-files">{files.map((file, k) => <li key={`${file.name} ${k}`}><FileSpreadsheet aria-hidden="true" /><span>{file.name}</span><button type="button" className="ws-icon" aria-label={`${t.drop}: ${file.name}`} onClick={() => onDrop(k)}><X aria-hidden="true" /></button></li>)}
          <li><label className="ws-quiet"><Plus aria-hidden="true" />{t.add}<input type="file" multiple accept=".xlsx,.csv,.tsv,.txt,text/csv" className="sr-only" onChange={(event) => { if (event.target.files) onAdd(event.target.files); event.target.value = '' }} /></label></li></ul>
        <ul className="ws-move-parts">{PARTS.filter((part) => plan[part].length).map((part) => <li key={part}><b>{t[part]}</b><span>{([['make', t.make], ['there', t.thereN], ['out', t.outN]] as const).flatMap(([does, says]) => (count(part, does) ? [fill(says, { n: formatNumber(count(part, does)) })] : [])).join(' · ')}</span></li>)}</ul>
        {goods.some((one) => one.one.live) ? <div className="ws-move-online"><Switch label={t.online} checked={online} onCheckedChange={(on: boolean) => setOnline(on)} /><p className="ws-into-note">{t.onlineOff}</p></div> : null}
        {stayList}{stays.length && n ? <p className="ws-into-note">{t.others}</p> : null}
        {know.length ? <section className="ws-move-know"><h3>{t.know}</h3><ul>{know.map((one) => <li key={one}>{one}</li>)}</ul></section> : null}
        {shut.length ? <p className="ws-into-note">{fill(t.may, { t: shut.join(', ') })}</p> : null}
        <footer className="ws-into-foot"><Button disabled={!n || !!shut.length} onClick={run}>{n === 1 ? t.goOne : fill(t.go, { n: formatNumber(n) })}</Button></footer>
      </div>
    </div>
  )
}
function Came({ t, haul, name, onBack, onOther, onSave, children }: { t: T; haul: Haul; name: string; onBack: () => void; onOther: () => void; onSave?: () => void; children: React.ReactNode }) {
  const box = useBox(), all = stepOf(box, haul), many = linesIn(box, haul), by = [...new Set(all.map((one) => one.table))].flatMap((id) => { const table = box.one('table', id); return table ? [{ table, n: all.filter((one) => one.table === id).reduce((n, one) => n + one.lines.length, 0) }] : [] })
  return (
    <div className="ws-sheet"><Head title={name} />
      <div className="ws-into">
        <Top figure={formatNumber(many)} says={haul.back ? t.wasBack : t.did} line={haul.back ? undefined : fill(t.until, { w: clock(haul.until!) })} />
        {haul.back ? null : <ul className="ws-move-parts">{by.map(({ table, n }) => <li key={table.id}><b>{table.name}</b><span>{formatNumber(n)}</span><Button size="sm" variant="outline" onClick={() => go('tables', table.id)}>{fill(t.open, { t: table.name })}</Button></li>)}</ul>}
        {children}
        <footer className="ws-into-foot">{haul.back ? null : <Button variant="outline" onClick={onBack}>{t.back}</Button>}{onSave ? <Button variant="outline" onClick={onSave}>{t.get}</Button> : null}<Button onClick={onOther}>{t.add}</Button></footer>
      </div>
    </div>
  )
}
function Back({ t, haul, onDone }: { t: T; haul: Haul; onDone: (n?: number) => void }) {
  const box = useBox(), plan = stepOf(box, haul).flatMap((one) => backOf(box, one)), stays = plan.filter((one) => one.stays).length
  return <ConfirmDialog open onOpenChange={(next) => { if (!next) onDone() }} title={t.backTitle} description={[fill(t.backLine, { n: formatNumber(plan.length - stays) }), stays ? fill(t.backStay, { n: formatNumber(stays) }) : ''].filter(Boolean).join(' ')} confirmLabel={t.back} cancelLabel={t.cancel} onConfirm={() => onDone(undoMove(box, haul, true))} />
}
