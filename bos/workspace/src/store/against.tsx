// origin: a partner's screen, taken over as code and drawn in our own hand.
// Goods scanned against their paper. First the papers that wait; then one of them: how many are here, the last one scanned large enough to see from
// the box, and every line with what is still missing. Several people scan one paper at once. What differs is said before anything goes on.
import { useMemo, useState } from 'react'
import { Check, FileText } from 'lucide-react'
import { Button, Input, SearchInput, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { ActionFoot, Chips, ScanMany, SearchPick, Sheet, best, scanSound, useScanAnywhere, type PickAnswer } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { whatIs } from '../base/code.ts'
import { useNotOne } from '../base/code-words.ts'
import { fold } from '../base/fold.ts'
import { Top, Two } from '../base/list.tsx'
import { Nothing } from '../base/nothing.tsx'
import { readNumber } from '../base/number.ts'
import { go, when } from '../base/words.ts'
import { thingsOf } from '../buying/find.ts'
import { useT as useBuyT } from '../buying/say.ts'
import { useMayBuy } from '../buying/use.ts'
import { wrongWords } from '../buying/wrong.ts'
import { Bar } from '../base/page-bar.tsx'
import { Picture } from '../base/picture.tsx'
import { useThings } from '../goods/use.ts'
import { stopSays } from '../order-rules/say.ts'
import { binLabelFor, findBinByCode } from '../stock/bins.ts'
import { round3 } from '../stock/lots.ts'
import { finish, paperOf, papersIn, scanned, toldIn, type End, type How, type Paper, type Told } from './against.ts'
import { useAgainstT } from './against-words.ts'
import { many, wrongSays } from './bits.tsx'
import { fill, useT } from './words.ts'
import './against.css'

const usePapers = () => { useAll('buy'); useAll('slip'); useAll('order'); return useAll('scan') }
const at = (paper: Paper) => (paper.of === 'buy' ? ['buying', paper.doc] : paper.of === 'slip' ? ['stock', 'slip', paper.doc] : ['orders', paper.doc])
export default function Against({ id }: { id?: string }) {
  const box = useBox(), a = useAgainstT(); usePapers()
  const paper = id ? paperOf(box, id) : undefined
  if (!id) return <Waiting />
  return paper ? <One key={id} paper={paper} /> : <div className="ws-sheet gd-page"><Bar title={a.title} say="" back={{ at: ['goods', 'scan'], label: a.title }} /><Nothing scene="stock-room" title={a.gone} /></div>
}
function Waiting() {
  const box = useBox(), a = useAgainstT(), t = useT(), { toast } = useToast(), scans = usePapers(), pictures = usePictures(), [words, setWords] = useState(''), [way, setWay] = useState(''), all = papersIn(box)
  const some = all.filter((one) => (!way || one.way === way) && fold(`${one.number} ${one.who}`).includes(fold(words.trim()))), ways = (['in', 'arrive', 'pack', 'out', 'send'] as const).filter((one) => all.some((each) => each.way === one))
  // A paper has its number on it as bars.
  useScanAnywhere((code) => { const one = all.find((each) => fold(each.number) === fold(code.trim())); scanSound(!!one); if (one) go('goods', 'scan', one.id); else toast({ type: 'error', title: `${a.noMatch} ${code}` }) }, { minLength: 3 })
  return (
    <div className="ws-sheet gd-page">
      <Bar title={a.title} say={t.more} back={{ at: ['goods'], label: t.goodsPage }} />
      {all.length ? <>
        <Top figure={formatNumber(all.length)} says={many(all.length, a.waits)} parts={ways.map((one) => { const n = all.filter((each) => each.way === one).length; return { id: one, tone: one === 'in' || one === 'arrive' ? 'action' : one === 'pack' ? 'info' : 'neutral', sum: n, shown: formatNumber(n), says: a[one], go: () => setWay(way === one ? '' : one) } })} />
        <div className="dk-tools gd-tools"><SearchInput label={a.find} placeholder={a.findHint} value={words} onValueChange={setWords} />{ways.length > 1 ? <Chips label={a.find} value={way || 'all'} onValueChange={(next: string) => setWay(next === 'all' ? '' : next)} options={[{ value: 'all', label: a.all }, ...ways.map((one) => ({ value: one, label: a[one] }))]} /> : null}</div>
        {some.length ? <ul className="sa-papers">{some.slice(0, 200).map((one) => { const told = toldIn(one, scans.find((each) => each.id === one.id)); return <li key={one.id}><button type="button" onClick={() => go('goods', 'scan', one.id)}><Two picture={pictures(one.lines[0]!.row)} top={one.who || one.lines[0]!.words} under={[one.number, a[one.way], when(one.at)].join(' · ')} /><span className="sa-n"><b>{formatNumber(told.n)}</b> {fill(a.of, { n: formatNumber(told.want) })}</span></button></li> })}</ul> : <Nothing scene="stock-room" title={a.noMatch} />}
      </> : <Nothing card="mouse-shelves-box" scene="all-done" title={a.none} line={a.noneLine} />}
    </div>
  )
}
function usePictures() { const all = useThings(); return useMemo(() => { const by = new Map(all.map((one) => [one.id, one.pictures[0] ?? ''])); return (row: string) => by.get(row) ?? '' }, [all]) }

function One({ paper }: { paper: Paper }) {
  const box = useBox(), a = useAgainstT(), t = useT(), tb = useBuyT(), { lang } = useHouse(), { toast } = useToast(), notOne = useNotOne(), may = useMayBuy(), scan = usePapers().find((one) => one.id === paper.id), rows = useAll('row'), pictures = usePictures(), codes = useMemo(() => thingsOf(box), [box, rows]), told = toldIn(paper, scan), [last, setLast] = useState(''), [asks, setAsks] = useState(false), [wrong, setWrong] = useState('')
  const says = (no: 'closed' | 'other' | 'below', words: string) => fill(a[no], { n: words }), add = (row: string, words: string, n = 1) => { const no = scanned(box, paper.id, row, n); if (no) throw new Error(says(no, words)); setLast(row); setWrong('') }
  const hear = (code: string) => {
    const bin = findBinByCode(box, code)
    if (bin) { toast({ type: 'info', title: `${bin.code}${bin.name ? ` · ${bin.name}` : ''}` }); return bin.code }
    const heard = whatIs(codes, code, box.all('batch')); if (!('one' in heard)) throw new Error(notOne(heard, code)); add(heard.one.id, heard.one.name); return heard.one.name
  }
  const say = (run: () => void) => { try { run(); return true } catch (error) { scanSound(false); toast({ type: 'error', title: error instanceof Error ? error.message : String(error) }); return false } }
  useScanAnywhere((code) => { if (say(() => hear(code))) scanSound(true) }, { enabled: paper.open && !asks, minLength: 3 })
  const find = (words: string): PickAnswer[] => best(words, told.lines, (one) => ({ label: one.words, codes: codes.find((each) => each.id === one.row)?.codes ?? [], more: [] })).slice(0, 20).map((one) => ({ value: one.row, label: one.words, hint: codes.find((each) => each.id === one.row)?.codes[0] ?? '', meta: `${formatNumber(one.n)} / ${formatNumber(one.want)}` }))
  const end = (how?: How) => {
    const out: End = finish(box, paper.id, how); if ('done' in out) { setAsks(false); toast({ type: 'success', title: fill(out.again ? a.again : a[`done_${paper.way}`], { n: paper.number }) }); return }
    if (out.no === 'differs') { setAsks(true); return }
    setAsks(false); setWrong(!('wrong' in out) ? (out.no === 'closed' ? a.closed : a.begin) : out.of === 'buy' ? wrongWords(tb, out.wrong) : out.of === 'slip' ? wrongSays(t, out.wrong) : stopSays(out.wrong, lang))
  }
  const line = told.lines.find((one) => one.row === last), rest = told.lines.filter((one) => one.n !== one.want), here = told.lines.filter((one) => one.n === one.want), back = { at: ['goods', 'scan'], label: a.title }, more = [{ id: 'open', label: a.open, icon: <FileText aria-hidden="true" />, onSelect: () => go(...(at(paper) as [string, ...string[]])) }]
  if (!paper.open) {
    const off = scan?.done?.off ?? []
    return <div className="ws-sheet gd-page"><Bar title={paper.number} say={t.more} back={back} more={more} /><Nothing card="mouse-shelves-box" scene="all-done" title={fill(a[`done_${paper.way}`], { n: paper.number })} line={off.length ? undefined : a.right} />{off.length ? <section className="sa-list"><h2>{a.wasOff}</h2><Off off={off} pictures={pictures} /></section> : null}</div>
  }
  const row = (one: Told) => {
    const atBin = binLabelFor(box, one.row)
    return <li key={one.row} data-last={one.row === last ? '' : undefined}><Two picture={pictures(one.row)} top={one.words} under={<><Gap one={one} />{atBin ? <span className="text-muted-foreground"> · {atBin}</span> : null}</>} /><Count key={`${one.row} ${one.n}`} one={one} label={fill(a.n, { n: one.words })} onSet={(n) => say(() => add(one.row, one.words, round3(n - one.n)))} /></li>
  }
  return (
    <div className="ws-sheet gd-page sa-page">
      <Bar title={paper.number} say={t.more} back={back} more={more} />
      <section className="sa-top">
        <div><small>{[a[paper.way], paper.who].filter(Boolean).join(' · ')}</small><strong>{formatNumber(told.n)}</strong><p>{told.off.length ? fill(a.of, { n: formatNumber(told.want) }) : a.whole}</p><progress value={Math.min(told.n, told.want)} max={told.want} aria-label={a.title} /></div>
        {line ? <figure key={`${line.row} ${line.n}`} role="status"><Picture src={pictures(line.row)} /><figcaption><b>{line.words}</b><span>{formatNumber(line.n)} / {formatNumber(line.want)}</span></figcaption></figure> : <p className="sa-begin"><b>{a.begin}</b>{a.beginLine}</p>}
      </section>
      <div className="sa-find"><SearchPick label={a.type} hideLabel placeholder={a.type} find={find} onPick={(one) => { say(() => add(one.value, one.label)) }} none={() => a.typeNone} /><ScanMany onScan={hear} /></div>
      <section className="sa-list"><h2>{a.lines}</h2><ul>{rest.map(row)}{here.map(row)}</ul></section>
      {may.write || paper.of === 'order' ? <ActionFoot stick note={wrong ? <span className="text-crit" role="alert">{wrong}</span> : undefined}><Button disabled={!told.n} onClick={() => end()}><Check aria-hidden="true" />{a[`go_${paper.way}`]}</Button></ActionFoot> : null}
      <Sheet open={asks} onClose={() => setAsks(false)} title={many(told.off.length, a.differs)} size="narrow" footer={<><Button variant="outline" onClick={() => setAsks(false)}>{a.keep}</Button>{paper.fits ? <Button onClick={() => end('fit')}>{a.fit}</Button> : paper.way === 'arrive' ? <Button onClick={() => end('anyway')}>{a.anyway}</Button> : null}</>}>
        <p className="sa-why">{paper.fits ? a.fitLine : paper.way === 'arrive' ? a.arriveLine : a.packLine}</p><Off off={told.off} pictures={pictures} />
      </Sheet>
    </div>
  )
}
function Gap({ one }: { one: Told }) { const a = useAgainstT(), d = round3(one.n - one.want); return d ? <span className={d > 0 ? 'text-crit' : undefined}>{fill(d > 0 ? a.over : a.short, { n: formatNumber(Math.abs(d)) })}</span> : <span className="sa-here"><Check aria-hidden="true" />{a.whole}</span> }
const Off = ({ off, pictures }: { off: Told[]; pictures: (row: string) => string }) => <ul className="sa-off">{off.map((one) => <li key={one.row}><Two picture={pictures(one.row)} top={one.words} under={<Gap one={one} />} /><span className="sa-n"><b>{formatNumber(one.n)}</b> / {formatNumber(one.want)}</span></li>)}</ul>
/** How many were scanned, to be typed when there are too many to scan one by one. */
function Count({ one, label, onSet }: { one: Told; label: string; onSet: (n: number) => boolean }) {
  const [typed, setTyped] = useState(formatNumber(one.n)), n = readNumber(typed), put = () => { if (!typed.trim() || !Number.isFinite(n)) setTyped(formatNumber(one.n)); else if (n !== one.n && !onSet(n)) setTyped(formatNumber(one.n)) }
  return <span className="sa-count"><Input aria-label={label} inputMode="decimal" autoComplete="off" value={typed} onChange={(event) => setTyped(event.target.value.replace(/[^\d.,]/g, ''))} onBlur={put} onFocus={(event) => event.target.select()} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} /><span>/ {formatNumber(one.want)}</span></span>
}
