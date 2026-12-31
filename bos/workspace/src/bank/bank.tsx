// origin: siso build. The bank inside Money: bring in what the bank says, say what each line is, and be done. First everything that is sure at
// once, then one line at a time, and then nothing.
import { useState } from 'react'
import { Check, FileUp, ListChecks, Radio, Repeat, Scale, Undo2 } from 'lucide-react'
import { useToast } from '@siso-blocks/bos/ui'
import { Scenery } from '../base/art.tsx'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { Do, DoFiles } from '../base/do.tsx'
import { useStrip } from '../base/use-strip.ts'
import { go, to } from '../base/words.ts'
import { dayKey, dayWords } from '../fields/values.ts'
import { always, bookSure, bringIn, doneUntil, eachOnce, linesOf, proofOf, takeBack, type Asked } from './books.ts'
import { Adds, Bring, twinsOf, useBring, type News } from './bring.tsx'
import { isOwner } from '../base/line.ts'
import { FeedPage } from './feed-page.tsx'
import { Ask, LinePage, type Last } from './line.tsx'
import { Lines } from './lines.tsx'
import { ProofPage } from './proof.tsx'
import { Rules } from './rules.tsx'
import { StatementPanel } from './statement-view.tsx'
import { actsWords, cannotSays } from './say.ts'
import { fill, useT } from './said.ts'
import { useLines, useSum, useWaiting } from './use-bank.ts'
import { useT as useLogin } from '../logins/say.ts'
import { Locked } from '../logins/sure.tsx'
import './bank.css'

export default function Bank({ path: [at, id, more] }: { path: string[] }) {
  const t = useT(), entries = useAll('entry'), [news, setNews] = useState<News[]>([]), by = useBring((all) => { setNews(all); go('money', 'bank') }), [over, setOver] = useState(false)
  const lock = useLogin(), bare = !entries.length, feeds = !!useBox().source.feeds && isOwner(useMe()), bringing = !!by.open || at === 'in' || (bare && !(at === 'feed' && feeds))
  return (
    <div className="ws-bank" data-over={over || undefined} onDragOver={(event) => { event.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(event) => { event.preventDefault(); setOver(false); void by.files(event.dataTransfer.files) }}>
      {by.open || at === 'line' || bare ? null : <Pages at={at} feeds={feeds} />}
      {bringing ? <Locked title={lock.bring} line={lock.bringLine}><Bring by={by} first={bare} /></Locked> : at === 'line' && id ? <LinePage key={id} id={id} /> : at === 'lines' ? <Lines statement={id} /> : at === 'rules' ? <Rules /> : at === 'statement' ? <StatementPanel /> : at === 'feed' && feeds ? <Locked title={t.feedTitle} line={lock.bringLine}><FeedPage /></Locked> : at === 'proof' ? <ProofPage account={id} day={more} /> : <Home news={news} onNews={setNews} files={by.files} wrong={by.wrong && t[by.wrong]} />}
    </div>
  )
}

/** The pages of the bank, in a strip that scrolls by itself on a phone, and beside it bringing a statement in. */
function Pages({ at, feeds }: { at?: string; feeds: boolean }) {
  const t = useT(), strip = useStrip<HTMLElement>(at)
  return (
    <div className="ws-bank-top">
      <nav ref={strip} className="ws-bank-nav" data-strip="" aria-label={t.bank}><a className="ws-quiet" href={to('money', 'bank', 'lines')} aria-current={at === 'lines' ? 'page' : undefined}><ListChecks aria-hidden="true" />{t.lines}</a><a className="ws-quiet" href={to('money', 'bank', 'rules')} aria-current={at === 'rules' ? 'page' : undefined}><Repeat aria-hidden="true" />{t.rules}</a><a className="ws-quiet" href={to('money', 'bank', 'proof')} aria-current={at === 'proof' ? 'page' : undefined}><Scale aria-hidden="true" />{t.proof}</a><a className="ws-quiet" href={to('money', 'bank', 'statement')} aria-current={at === 'statement' ? 'page' : undefined}><Scale aria-hidden="true" />{t.statement}</a>{feeds ? <a className="ws-quiet" href={to('money', 'bank', 'feed')} aria-current={at === 'feed' ? 'page' : undefined}><Radio aria-hidden="true" />{t.feed}</a> : null}</nav>
      {at ? null : <a data-bring="" className="ws-quiet" aria-label={t.bring} href={to('money', 'bank', 'in')}><FileUp aria-hidden="true" />{t.bring}</a>}
    </div>
  )
}

function Home({ news, onNews, files, wrong }: { news: News[]; onNews: (news: News[]) => void; files: (list: FileList | null) => void; wrong?: string }) {
  const waits = useWaiting(), [singly, setSingly] = useState(false), [later, setLater] = useState<string[]>([]), [last, setLast] = useState<Last>(), [many, setMany] = useState(0), box = useBox(), t = useT(), { lang } = useHouse(), { toast } = useToast()
  const known = waits.filter((one) => one.guesses[0]?.sure), sure = eachOnce(known), rest = [...known, ...waits.filter((one) => !one.guesses[0]?.sure)].filter((one) => !later.includes(one.entry.id)), top = rest[0], together = sure.length > 1 && !singly
  const told = (one: Last) => { setLast(one); setMany(0); if (news.length) onNews([]) }
  const back = () => { if (!last) return; if (last.habit) { const rule = box.one('habit', last.habit); if (rule) box.drop('habit', rule.id); setLast({ entry: last.entry, words: rule?.heap ?? last.words, ...(rule ? { heap: rule.heap, sign: rule.words } : {}) }); return } const stop = takeBack(box, last.entry, t.notThis); if (stop) toast({ type: 'error', title: cannotSays(stop, lang) }); setLater(later.filter((one) => one !== last.entry)); setLast(undefined) }
  return <>
    {news.length ? <Came news={news} onNews={onNews} /> : null}
    {last ? <Said last={last} onBack={back} onAlways={() => { const rule = always(box, { words: last.sign!, way: box.one('entry', last.entry)!.cents > 0 ? 'in' : 'out', heap: last.heap! }); setLast({ ...last, sign: undefined, habit: rule.id, words: fill(t.alwaysDone, { words: last.sign!, heap: last.heap! }) }) }} /> : null}
    {many ? <p className="ws-bank-strip" role="status"><Check aria-hidden="true" /><span>{fill(t.manyBooked, { n: many })}</span><a className="ws-quiet" href={to('money', 'bank', 'lines')}>{t.see}</a></p> : null}
    {together ? <Sure some={sure} after={waits.length - known.length} onYes={() => { setMany(bookSure(box, undefined, false, sure)); setLast(undefined); onNews([]) }} onSingly={() => setSingly(true)} />
      : top ? <><Left left={rest.length} of={linesOf(box).length} /><Ask key={top.entry.id} asked={top} left={rest.length} onBooked={told} onLater={() => setLater([...later, top.entry.id])} onBack={last ? back : undefined} /></>
        : <Done later={waits.length} onLater={() => setLater([])} files={files} />}
    {wrong ? <p className="ws-bank-warn" role="alert">{wrong}</p> : null}
  </>
}
function Left({ left, of }: { left: number; of: number }) { const t = useT(); return <div className="ws-bank-left-bar"><i aria-hidden="true"><span style={{ inlineSize: `${Math.round((100 * (of - left)) / Math.max(of, 1))}%` }} /></i><small>{fill(t.left, { n: left })}</small></div> }

/** What came of a file: how much is new, and whether anything is missing in it. */
function Came({ news, onNews }: { news: News[]; onNews: (news: News[]) => void }) {
  const box = useBox(), t = useT(), lines = useLines(), sum = useSum()
  return <section className="ws-bank-came" role="status">{news.map((one, n) => { const twins = twinsOf(one); return <div key={n}>
    <p><b>{one.fresh.length ? fill(t.came, { n: lines(one.fresh.length) }) : t.cameNone}</b>{one.fresh.length && one.known ? ` ${fill(t.known, { n: lines(one.known) })}` : ''}{one.booked ? ` ${fill(t.manyBooked, { n: one.booked })}` : ''}</p>
    <Adds sheet={one.sheet} money={(cents) => sum.plain(cents, one.account.id)} />
    {twins.length && one.fresh.length ? <p>{fill(t.twins, { n: lines(twins.length) })} <button type="button" className="ws-quiet" onClick={() => { bringIn(box, one.account, { ...one.sheet, lines: twins }, one.name, undefined, twins); onNews(news.map((each) => (each === one ? { ...one, sheet: { ...one.sheet, twins: [] } } : each))) }}>{t.twinsYes}</button></p> : null}
  </div> })}</section>
}
/** The one yes that was just said, with the two things somebody may want to say next. */
function Said({ last, onBack, onAlways }: { last: Last; onBack: () => void; onAlways: () => void }) {
  const t = useT()
  return <p className="ws-bank-strip" role="status"><Check aria-hidden="true" /><span>{last.words}</span>{last.sign && last.heap ? <button type="button" className="ws-do" data-quiet="" onClick={onAlways}><Repeat aria-hidden="true" />{fill(t.always, { words: last.sign, heap: last.heap })}</button> : null}<button type="button" className="ws-quiet" aria-keyshortcuts="U" onClick={onBack}><Undo2 aria-hidden="true" />{t.takeBack}</button></p>
}
const FEW = 6
function Sure({ some, after, onYes, onSingly }: { some: Asked[]; after: number; onYes: () => void; onSingly: () => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), sum = useSum(), [all, setAll] = useState(false), shown = all ? some : some.slice(0, FEW)
  return (
    <section className="ws-bank-sure">
      <header><h2>{fill(t.sureTitle, { n: some.length })}</h2><p>{t.sureWhy}{after ? ` ${fill(t.restAfter, { n: after })}` : ''}</p></header>
      <footer><Do icon={<Check aria-hidden="true" />} label={fill(t.yesAll, { n: some.length })} onClick={onYes} /><button type="button" className="ws-do" data-quiet="" onClick={onSingly}>{t.oneByOne}</button></footer>
      <ul className="ws-bank-few">{shown.map(({ entry, guesses: [top] }) => <li key={entry.id}><span>{dayWords(entry.on)}</span><b>{actsWords(box, top!.acts, lang)}<small>{[entry.who, entry.words].filter(Boolean).join(' · ')}</small></b><span data-way={entry.cents > 0 ? 'in' : 'out'}>{sum.of(entry)}</span></li>)}{some.length > shown.length ? <li><button type="button" className="ws-quiet" onClick={() => setAll(true)}>{fill(t.more, { n: some.length - shown.length })}</button></li> : null}</ul>
    </section>
  )
}
function Done({ later, onLater, files }: { later: number; onLater: () => void; files: (list: FileList | null) => void }) {
  const box = useBox(), t = useT(), lines = useLines(), sum = useSum(), accounts = [...useAll('account')].sort((a, z) => a.at - z.at), until = doneUntil(box) ?? dayKey(Date.now())
  const proofs = accounts.map((one) => ({ account: one, proof: proofOf(box, one, linesOf(box, one.id).at(-1)?.on ?? until) }))
  return (
    <section className="ws-bank-done" data-later={later || undefined}>
      {later ? null : <Scenery name="all-done" width={344} />}<h2>{later ? fill(t.put, { n: lines(later) }) : fill(t.doneTitle, { day: dayWords(until, true) })}</h2>
      {later ? <Do icon={<ListChecks aria-hidden="true" />} label={t.takeNow} onClick={onLater} /> : <>{proofs.map(({ account, proof }) => <p key={account.id}>{accounts.length > 1 ? <b>{account.name} </b> : null}{proof.diff ? fill(t.differ, { sum: sum.plain(proof.diff, account.id) }) : t.same} <a href={to('money', 'bank', 'proof', account.id)}>{t.lookAt}</a></p>)}
        <DoFiles icon={<FileUp aria-hidden="true" />} label={t.bring} multiple onFiles={files} /></>}
    </section>
  )
}
