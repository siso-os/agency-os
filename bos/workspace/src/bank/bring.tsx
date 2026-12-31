// origin: siso build. Bringing in what the bank says: drop its file, or paste lines. What is clear comes in by itself; what is not is shown
// for one look, and never asked again for that bank.
import { useState, type DragEvent } from 'react'
import { ArrowLeft, Check, ClipboardPaste, FileUp, X } from 'lucide-react'
import { getLocale, intlLocale, Select, StateNotice } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Do, DoFiles } from '../base/do.tsx'
import { newId, type Account } from '../base/model.ts'
import { to } from '../base/words.ts'
import { minor } from '../money/sums.ts'
import { dayKey, dayWords } from '../fields/values.ts'
import { accountOf, bookSure, bringIn, type Brought } from './books.ts'
import { regionalSheet, type Preview } from './region.ts'
import { LayoutErrors, useLayoutWords } from './layout.tsx'
import { written } from './figures.ts'
import { readStatement, type Columns, type Is, type Line, type Read, type ReadHow, type Sheet } from './read.ts'
import { fill, useT } from './said.ts'
import { useLines } from './use-bank.ts'

/** What came of it, for the page that comes after. */
export interface News extends Brought { account: Account; sheet: Sheet; name: string; booked: number }
type Read_ = Extract<Read, { sheets: Sheet[] }>
interface Open { preview?: Preview; name: string; file: Uint8Array | string; said: NonNullable<ReadHow['said']>; read: Read_ }

export function useBring(onNews: (news: News[]) => void) {
  const box = useBox(), [wrong, setWrong] = useState<Extract<Read, { wrong: string }>['wrong']>(), [open, setOpen] = useState<Open[]>([])
  const region = box.source.bankRegion, [layout, choose] = useState(''), [saving, setSaving] = useState(false), [failed, fail] = useState(false)
  const read = (file: Uint8Array | string, said: Open['said'] = {}) => readStatement(file, { currency: box.one('house', 'house')!.currency, today: dayKey(Date.now()), known: box.all('account').flatMap((one) => one.reads ?? []), said })
  const write = (name: string, got: Read_, whose: (sheet: Sheet) => Account): News[] => got.sheets.map((sheet) => { const account = whose(sheet), made = bringIn(box, account, sheet, name, got.columns), now = box.one('account', account.id)!; return { ...made, account: now, sheet, name, booked: now.alone && made.fresh.length ? bookSure(box, now.id, true) : 0 } })
  /** Clear: nothing is in doubt, and every account in it is known. */
  const take = (some: { name: string; file: Uint8Array | string }[]) => {
    fail(false)
    if (region && layout) {
      const first = some[0]!, bytes = typeof first.file === 'string' ? new TextEncoder().encode(first.file) : first.file
      const preview: Preview = some.length === 1 ? region.preview(layout, bytes) : { lines: [], errors: [{ row: 0, reason: 'file' }] }
      const { sheet } = regionalSheet(preview, region.currency, layout, [])
      setOpen([{ ...first, preview, said: {}, read: { sheets: [sheet], asks: [] } }])
      return
    }
    const news: News[] = [], asks: Open[] = []; let bad: typeof wrong
    for (const { name, file } of some) {
      const got = read(file)
      if ('wrong' in got) { bad = got.wrong; continue }
      const seen = !got.columns || box.all('account').some((one) => one.reads?.some((each) => each.look === got.columns!.look))
      if (seen && !got.asks.length && got.sheets.every((one) => accountOf(box, one, got.columns))) news.push(...write(name, got, (one) => accountOf(box, one, got.columns)!)); else asks.push({ name, file, said: {}, read: got })
    }
    setWrong(bad); setOpen(asks); if (news.length) onNews(news)
  }
  return {
    wrong, open: open[0], region, layout, choose, saving, failed,
    async importPreview(whose: Account) {
      const now = open[0]
      if (!region || !now?.preview || saving || whose.currency !== region.currency) return
      const { sheet, errors } = regionalSheet(now.preview, region.currency, layout, box.all('entry').filter(one => one.account === whose.id))
      if (errors.length || !sheet.lines.length) return
      const bankBin = region.binOfGateway(layout)
      if (whose.bankBin && bankBin && whose.bankBin !== bankBin) return
      const account = !box.one('account', whose.id) && bankBin ? { ...whose, bankBin } : whose
      setSaving(true)
      const made = box.together(() => bringIn(box, account, sheet, now.name))
      const state = await box.settled()
      setSaving(false)
      if (state.state === 'refused') { fail(true); return }
      setOpen([])
      onNews([{ ...made, account, sheet, name: now.name, booked: 0 }])
    },
    files: async (list: FileList | null | undefined) => { if (list?.length) take(await Promise.all([...list].map(async (one) => ({ name: one.name, file: region && layout && one.size > region.maxBytes ? new Uint8Array(region.maxBytes + 1) : new Uint8Array(await one.arrayBuffer()) })))) },
    paste: (words: string, name: string) => take([{ name, file: words }]),
    /** Something else was said of the file that is looked at. */
    say: (said: Open['said']) => { const now = open[0]; if (!now) return; const all = { ...now.said, ...said }, got = read(now.file, all); if (!('wrong' in got)) setOpen([{ ...now, said: all, read: got }, ...open.slice(1)]) },
    keep: (whose: Account) => { const now = open[0]; if (!now) return; setOpen(open.slice(1)); onNews(write(now.name, now.read, (sheet) => accountOf(box, sheet, now.read.columns) ?? (sheet === now.read.sheets[0] ? whose : { ...whose, id: newId(), name: `${whose.name} ${sheet.currency}`, currency: sheet.currency }))) },
    drop: () => setOpen(open.slice(1)),
  }
}
export type Bringing = ReturnType<typeof useBring>

export function Bring({ by, first }: { by: Bringing; first?: boolean }) {
  const t = useT(), w = useLayoutWords(), [over, setOver] = useState(false), [pastes, setPastes] = useState(false), [words, setWords] = useState('')
  const drag = (event: DragEvent) => { event.preventDefault(); setOver(event.type === 'dragover') }
  if (by.open) return <Look key={by.open.name} open={by.open} by={by} />
  return (
    <div className="ws-bank-bring">
      {first ? null : <a data-up="" className="ws-quiet" href={to('money', 'bank')}><ArrowLeft aria-hidden="true" />{t.back}</a>}
      {by.region ? <label>{w.layout} <Select className="ws-box" value={by.layout} onChange={e => by.choose(e.target.value)}>
        <option value="">{w.other}</option>{by.region.layouts.map(name => <option key={name}>{name}</option>)}
      </Select></label> : null}
      <section className="ws-bank-drop" data-over={over || undefined} onDragOver={drag} onDragLeave={drag} onDrop={(event) => { event.stopPropagation(); drag(event); void by.files(event.dataTransfer.files) }}>
        <FileUp aria-hidden="true" /><h2>{first ? t.firstTitle : t.drop}</h2>{first ? <p>{t.firstWhy}</p> : null}
        <DoFiles icon={<FileUp aria-hidden="true" />} label={t.choose} multiple={!by.layout} accept={by.layout ? '.csv,.xls,.xlsx' : ".csv,.txt,.tsv,.ofx,.qfx,.qbo,.qif,.xml,.sta,.mt940,.940,.asc,.dat,text/*,application/xml"} onFiles={(files) => { void by.files(files) }} /><small>{by.layout ? 'CSV, XLS, XLSX' : t.kinds}</small>
      </section>
      {by.wrong ? <StateNotice kind="error" title={t[by.wrong]} /> : null}
      {pastes ? <form className="ws-bank-paste" onSubmit={(event) => { event.preventDefault(); by.paste(words, t.pasted) }}><textarea className="ws-box" autoFocus rows={7} value={words} placeholder={t.pasteHint} aria-label={t.paste} onChange={(event) => setWords(event.target.value)} /><button type="submit" className="ws-do" data-quiet="" disabled={!words.trim()}><Check aria-hidden="true" />{t.read}</button></form> : <button type="button" className="ws-quiet" onClick={() => setPastes(true)}><ClipboardPaste aria-hidden="true" />{t.paste}</button>}
    </div>
  )
}

const ROLES: [is: Is, words: 'colNone' | 'colDay' | 'colWords' | 'colWho' | 'colAmount' | 'colIn' | 'colOut' | 'colSide' | 'colAfter' | 'colMark' | 'colIban' | 'colOwn' | 'colState' | 'colMoney' | 'colFee' | 'colGross'][] = [['', 'colNone'], ['day', 'colDay'], ['words', 'colWords'], ['who', 'colWho'], ['amount', 'colAmount'], ['in', 'colIn'], ['out', 'colOut'], ['side', 'colSide'], ['after', 'colAfter'], ['fee', 'colFee'], ['gross', 'colGross'], ['money', 'colMoney'], ['mark', 'colMark'], ['iban', 'colIban'], ['own', 'colOwn'], ['state', 'colState']]
/** The two ways a day like 03/04 can be read, in full words. */
function doubtful(read: Read_, today: string) {
  const at = read.columns?.is.indexOf('day') ?? -1, cells = at < 0 ? [] : read.table!.rows.slice(read.table!.head + 1).map((row) => row[at] ?? ''), cell = cells.find((one) => { const three = written(one, today)?.three; return !!three && Number(three[0]) !== Number(three[1]) })
  return cell
}
function Look({ open: { read, name, preview }, by }: { open: Open; by: Bringing }) {
  const box = useBox(), t = useT(), w = useLayoutWords(), house = useHouse(), lines = useLines(), accounts = useAll('account'), sheet = read.sheets[0]!, bin = by.region?.binOfGateway(by.layout), here = accounts.filter((one) => one.currency === sheet.currency && (!preview || !bin || !one.bankBin || one.bankBin === bin)), found = accountOf(box, sheet, read.columns), tail = sheet.account?.replace(/\W/g, '').slice(-4)
  const [whose, setWhose] = useState(found?.id ?? (here.length ? undefined : '')), [called, setCalled] = useState(tail ? `${t.account} ${tail}` : accounts.length ? '' : t.newDefault), [open, setOpen] = useState(read.asks.includes('columns')), today = dayKey(Date.now()), cell = read.asks.includes('days') || by.open?.said.order ? doubtful(read, today) : undefined
  const money = (cents: number) => minor(cents, sheet.currency, sheet.currency === house.currency, true), many = sheet.lines.length, days = sheet.lines.map((one) => one.on).sort(), sum = (way: 1 | -1) => sheet.lines.reduce((n, one) => (one.cents * way > 0 ? n + Math.abs(one.cents) : n), 0)
  const day = (order: 'dmy' | 'mdy') => { const three = written(cell!, today)!.three!.map(Number) as [number, number, number], [a, z, y] = three, [d, m] = order === 'dmy' ? [a, z] : [z, a]; return m > 12 ? '' : new Intl.DateTimeFormat(intlLocale(getLocale()), { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(Date.UTC(y < 100 ? 2000 + y : y, m - 1, d)) }
  const entries = useAll('entry'), errors = preview ? regionalSheet(preview, sheet.currency, by.layout, entries.filter(one => one.account === whose)).errors : []
  const ready = !errors.length && !by.saving && (!!whose || (whose === '' && !!called.trim())) && many > 0 && (!read.asks.includes('days') || !!by.open?.said.order)
  const keep = () => { const there = accounts.find((one) => one.id === whose); const send = preview ? by.importPreview : by.keep; void send(there ?? { id: newId(), name: called.trim(), ...(sheet.account ? { number: sheet.account } : {}), currency: sheet.currency, by: box.me, at: Date.now() }) }
  return (
    <form className="ws-bank-look" onSubmit={(event) => { event.preventDefault(); if (ready) keep() }}>
      <header><h2>{t.look}</h2>{read.columns ? <p>{t.lookWhy}</p> : null}</header>
      {errors.length ? <LayoutErrors errors={errors} /> : by.failed ? <p role="alert">{w.refused}</p> : null}
      <section><p className="ws-bank-sums"><b>{name}</b><span>{many ? days[0] === days.at(-1) ? `${lines(many)}, ${dayWords(days[0])}` : fill(t.sumUp, { n: lines(many), from: dayWords(days[0]), until: dayWords(days.at(-1)) }) : t.empty}</span><span><b>{money(sum(1))}</b> {t.cameIn}</span><span><b>{money(sum(-1))}</b> {t.wentOut}</span></p><Adds sheet={sheet} money={money} /></section>
      {read.columns && read.table && open ? <Table_ read={read} onIs={(is) => by.say({ is })} /> : !many ? null : <ul className="ws-bank-few">{sheet.lines.slice(0, 4).map((one, n) => <li key={n}><span>{dayWords(one.on)}</span><b>{[one.who, one.words].filter(Boolean).join(' · ')}</b><span data-way={one.cents > 0 ? 'in' : 'out'}>{one.cents < 0 ? '−' : '+'}{money(Math.abs(one.cents))}</span></li>)}{read.columns && read.table ? <li><button type="button" className="ws-quiet" onClick={() => setOpen(true)}>{t.change}</button>{read.columns.is.includes('amount') ? <button type="button" className="ws-quiet" aria-pressed={!!by.open?.said.turned} onClick={() => by.say({ turned: !by.open?.said.turned })}>{t.swap}</button> : null}</li> : null}</ul>}
      {cell ? <section role="group" aria-label={fill(t.dayOr, { cell })}><h3>{fill(t.dayOr, { cell })}</h3><div className="ws-layers">{(['dmy', 'mdy'] as const).filter((one) => day(one)).map((one) => <button key={one} type="button" aria-pressed={by.open?.said.order === one} onClick={() => by.say({ order: one })}>{day(one)}</button>)}</div></section> : null}
      {found ? null : <section role="group" aria-label={t.whose}><h3>{t.whose}</h3>{here.length ? <div className="ws-layers">{here.map((one) => <button key={one.id} type="button" aria-pressed={whose === one.id} onClick={() => setWhose(one.id)}>{one.name}</button>)}<button type="button" aria-pressed={whose === ''} onClick={() => setWhose('')}>{t.other}</button></div> : null}{whose !== '' ? null : <input className="ws-box" value={called} placeholder={t.newName} aria-label={t.newName} onChange={(event) => setCalled(event.target.value)} />}</section>}
      <footer><Do icon={<Check aria-hidden="true" />} label={fill(t.in, { n: lines(many) })} type="submit" onClick={undefined} disabled={!ready} /><button type="button" className="ws-do" data-quiet="" disabled={by.saving} onClick={by.drop}><X aria-hidden="true" />{t.stopIt}</button></footer>
    </form>
  )
}
/** Do the balances in the file prove that nothing is missing? A file without any says nothing here. */
export function Adds({ sheet, money }: { sheet: Pick<Sheet, 'gaps' | 'proved' | 'left'>; money: (cents: number) => string }) {
  const t = useT(), gap = sheet.gaps[0]
  return <>{gap ? <p className="ws-bank-warn">{fill(t.misses, { from: dayWords(gap.from), until: dayWords(gap.until), sum: money(Math.abs(gap.cents)) })}</p> : sheet.proved ? <p className="ws-bank-good"><Check aria-hidden="true" />{t.adds}</p> : null}{sheet.left.length ? <details className="ws-bank-left"><summary>{t.leftOut}: {sheet.left.length}</summary><ul>{sheet.left.slice(0, 20).map((one) => <li key={one.row}>{one.text}</li>)}</ul></details> : null}</>
}
function Table_({ read, onIs }: { read: Read_; onIs: (is: Columns['is']) => void }) {
  const t = useT(), { is } = read.columns!, { rows, head } = read.table!, from = Math.max(0, head), shown = rows.slice(from, from + 6)
  return <div className="ws-bank-table"><table><thead><tr>{is.map((one, n) => <th key={n}><Select className="ws-box" value={one} aria-label={`${t.column} ${head >= 0 ? (rows[head]?.[n] ?? '') : n + 1}`} data-is={one || undefined} onChange={(event) => onIs(is.map((each, m) => (m === n ? event.target.value as Is : each === event.target.value && each !== 'words' ? '' : each)))}>{ROLES.map(([id, words]) => <option key={id} value={id}>{t[words]}</option>)}</Select></th>)}</tr></thead><tbody>{shown.map((row, n) => <tr key={n} data-head={(head >= 0 && n === 0) || undefined}>{is.map((_, m) => <td key={m}>{row[m]}</td>)}</tr>)}</tbody></table></div>
}
/** The same line twice in one file counts once: only somebody who knows can say that it happened twice. */
export const twinsOf = (news: News): Line[] => news.sheet.twins
