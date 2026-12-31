// origin: siso build. Good lines, by the moment they are said in: whose they are, how often they went out and what came of it, two versions side by side, and
// a word this account never says stops a line before it is kept.
import { useMemo, useState, type ReactNode } from 'react'
import { Lock, Plus, Search, Split } from 'lucide-react'
import { Button, Field, Input, Select, Textarea } from '@siso-blocks/bos/ui'
import { Drawer } from '@siso-blocks/bos/desk'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { newId, type LineSituation, type Saying } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { fold } from '../base/words.ts'
import { desksOf } from './fields.ts'
import { SITUATIONS, betterOf, didOf, pairOf, type Did } from './lines.ts'
import { breaks } from './never.ts'
import { put, useT, whenSays, type T } from './words.ts'

const ZERO: Did = { used: 0, answered: 0, sold: 0 }
/** The places in a line stand out from its words. */
const Said = ({ words }: { words: string }) => <>{words.split(/(\{[^{}]+\})/).map((one, n) => (n % 2 ? <i key={n}>{one.slice(1, -1)}</i> : one))}</>
export function LinesPage({ nav }: { nav: ReactNode }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), sayings = useAll('saying'), turns = useAll('turn'), orders = useAll('order'), [asked, setAsked] = useState(''), [where, setWhere] = useState(''), [open, setOpen] = useState<Partial<Saying> | null>(null), desks = desksOf(box), did = useMemo(() => didOf(box), [box, turns, orders])
  const all = sayings.filter((one) => !one.ready && (one.scope !== 'mine' || one.by === box.me)), said = fold(asked).trim(), shown = all.filter((one) => (!where || !one.desk || one.desk === where) && (!said || fold(`${one.name} ${one.words}`).includes(said)))
  // Two versions stand together, the first one first.
  const heaps = SITUATIONS.map((id) => ({ id, list: shown.filter((one) => (one.situation ?? 'other') === id && !(one.pair && shown.some((each) => each.id === one.pair))).sort((a, z) => (did.get(z.id)?.used ?? 0) - (did.get(a.id)?.used ?? 0) || a.name.localeCompare(z.name)).flatMap((one) => { const other = shown.find((each) => each.pair === one.id); return other ? [one, other] : [one] }) })).filter((one) => one.list.length)
  return (
    <div className="ws-sheet cv-page"><Head title={t.title}>{nav}<Do icon={<Plus aria-hidden="true" />} label={t.newLine} onClick={() => setOpen({ ...(where ? { desk: where } : {}) })} /></Head>
      {all.length ? <>
        <div className="cv-find"><label><Search aria-hidden="true" /><input type="search" value={asked} placeholder={t.findLine} aria-label={t.findLine} onChange={(event) => setAsked(event.target.value)} /></label>{desks.length ? <Select className="ws-box" aria-label={t.forWhom} value={where} onChange={(event) => setWhere(event.target.value)}><option value="">{t.every}</option>{desks.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Select> : null}<p>{t.linesLine}</p></div>
        {heaps.length ? <div className="cv-lines"><div className="cv-lines-head" aria-hidden="true"><span /><span>{t.used}</span><span>{t.answered}</span><span>{t.sold}</span></div>{heaps.map(({ id, list }) => <section key={id}><h3>{whenSays(id, lang)}</h3><ul>{list.map((one) => <Row key={one.id} one={one} other={pairOf(all, one)} did={did} account={box.one('desk', one.desk)?.name} t={t} onOpen={() => setOpen(one)} />)}</ul></section>)}</div> : <p className="ws-none">{t.noLines}</p>}
      </> : <Nothing card="birds-change-shifts" under scene="night-desk" title={t.firstLines} line={t.linesLine}><Button onClick={() => setOpen({})}><Plus aria-hidden="true" />{t.newLine}</Button></Nothing>}
      <Drawer open={!!open} onClose={() => setOpen(null)} title={open?.id ? t.change : open?.pair ? t.second : t.newLine} closeLabel={t.close}>{open ? <Form key={open.id ?? open.pair ?? 'new'} one={open} paired={!!open.id && !!pairOf(all, open as Saying)} onDone={() => setOpen(null)} onSecond={() => setOpen({ desk: open.desk, situation: open.situation, scope: open.scope, name: open.name, pair: open.id })} /> : null}</Drawer>
    </div>
  )
}
function Row({ one, other, did, account, t, onOpen }: { one: Saying; other?: Saying; did: Map<string, Did>; account?: string; t: T; onOpen: () => void }) {
  const own = did.get(one.id) ?? ZERO, best = other ? betterOf({ id: one.id, did: own }, { id: other.id, did: did.get(other.id) ?? ZERO }) : undefined, share = (n: number) => (own.used ? `${Math.round(n / own.used * 100)}%` : '–'), second = !!other && one.pair === other.id
  return <li data-pair={other ? (second ? 'b' : 'a') : undefined}><button type="button" onClick={onOpen}>
    <span>{second ? null : <b>{one.name}{one.scope === 'mine' ? <Lock role="img" aria-label={t.mine} /> : null}{account ? <small>{account}</small> : null}</b>}<span><Said words={one.words} /></span>{other && best ? (best.is === 'one' ? best.id === one.id ? <em data-best=""><Split aria-hidden="true" />{t.better}</em> : null : second ? <em><Split aria-hidden="true" />{best.is === 'same' ? t.same : `${t.versions}. ${put(t.early, { n: best.left })}`}</em> : null) : null}</span>
    <span data-of={t.used}>{own.used || '–'}</span><span data-of={t.answered}>{share(own.answered)}</span><span data-of={t.sold}>{share(own.sold)}</span>
  </button></li>
}
function Form({ one, paired, onDone, onSecond }: { one: Partial<Saying>; paired: boolean; onDone: () => void; onSecond: () => void }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), [name, setName] = useState(one.name ?? ''), [words, setWords] = useState(one.words ?? ''), [desk, setDesk] = useState(one.desk ?? ''), [when, setWhen] = useState<LineSituation>(one.situation ?? 'other'), [mine, setMine] = useState(one.scope === 'mine'), at = box.one('desk', desk), no = at ? breaks(at.never, words) : undefined
  const save = () => {
    const part = { name: name.trim(), words: words.trim(), situation: when, desk: desk || undefined, scope: mine ? 'mine' as const : undefined }; if (!part.name || !part.words || no) return
    if (one.id) box.patch('saying', one.id, part); else box.put('saying', { id: newId(), by: box.me, at: Date.now(), name: part.name, words: part.words, situation: when, ...(desk ? { desk } : {}), ...(mine ? { scope: 'mine' as const } : {}), ...(one.pair ? { pair: one.pair } : {}) })
    onDone()
  }
  return <form className="cv-set" onSubmit={(event) => { event.preventDefault(); save() }}>
    <Field label={t.name}>{(props) => <Input {...props} value={name} maxLength={60} onChange={(event) => setName(event.target.value)} />}</Field>
    <Field label={t.text} help={t.textHint} {...(no ? { error: put(t.never, { account: at!.name, word: no }) } : {})}>{(props) => <Textarea {...props} rows={4} value={words} onChange={(event) => setWords(event.target.value)} />}</Field>
    <Field label={t.when}>{(props) => <Select {...props} className="ws-box" value={when} onChange={(event) => setWhen(event.target.value as LineSituation)}>{SITUATIONS.map((id) => <option key={id} value={id}>{whenSays(id, lang)}</option>)}</Select>}</Field>
    <Field label={t.forWhom}>{(props) => <Select {...props} className="ws-box" value={desk} onChange={(event) => setDesk(event.target.value)}><option value="">{t.every}</option>{desksOf(box).map((each) => <option key={each.id} value={each.id}>{each.name}</option>)}</Select>}</Field>
    {!one.id || one.by === box.me ? <Field label={t.who}>{(props) => <Select {...props} className="ws-box" value={mine ? 'mine' : 'team'} onChange={(event) => setMine(event.target.value === 'mine')}><option value="team">{t.team}</option><option value="mine">{t.mine}</option></Select>}</Field> : null}
    {one.id ? <p className="cv-set-more">{paired ? null : <button type="button" className="ws-quiet" onClick={onSecond}><Split aria-hidden="true" />{t.second}</button>}<button type="button" className="ws-quiet" onClick={() => { box.drop('saying', one.id!); onDone() }}>{t.bin}</button></p> : null}
    <footer className="ds-foot" data-stick=""><Button type="submit" disabled={!name.trim() || !words.trim() || !!no}>{t.save}</Button></footer>
  </form>
}
