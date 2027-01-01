// origin: siso build. One thing an agent did, or wants to do: a line in its day, and a page with before beside after. One press says
// yes, no, or takes it back.
import { wayWords } from '../order-rules/words.ts'
import { sumOf } from '../order-rules/order.ts'
import { useState, type CSSProperties, type ReactNode } from 'react'
import { colourOf } from '@siso-blocks/bos'
import { ArrowLeft, ArrowRight, Banknote, CalendarDays, Check, ChevronRight, FileText, MessageCircle, Send, SlidersHorizontal, Table2, Trash2, Undo2, UsersRound, X } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import type { Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import { Glyph } from '../base/glyph.tsx'
import { nameOf } from '../base/links.ts'
import type { Bill, Change, Day, Deed, Doc, Entry, Gate, Letter, Message, Order, Pair, Payment, Person, Reach, Row, Rule, Table, Tone, Turn } from '../base/model.ts'
import { clock, count, daysTo, go, to, when, words } from '../base/words.ts'
import { through } from '../apps/names.ts'
import { WaitsFor } from '../people/who.tsx'
import { ASYNC_DEED_THRESHOLD, agree, agreeFast, deedWaits, isSent, isShut, letGo, mayAnswer, refuse, takeBack } from '../hands/answer.ts'
import { goesWith, proposed } from '../bank/say.ts'
import { calledIn, dressedIn, setsUp } from '../hands/foresee.ts'
import { putOn } from '../settings/pour.ts'
import { paper } from '../hands/paper.ts'
import { parted, partOf } from '../hands/goods.ts'
import { fieldsChanged, linesOf, runsOf, type Line } from '../hands/lines.ts'
import { about, countsOf, deedSays, heapsOf, howOf, piecesOf } from '../hands/told.ts'
import { Ground, Tag } from '../base/parts.tsx'
import { billSum, lineSum, minor } from '../money/sums.ts'
import { Flow, useSayRule } from '../rules/say.tsx'
import { Value } from '../tables/fields.tsx'
import { dayWords, empty } from '../fields/values.ts'
import { rich } from '../talk/said.tsx'
import { isFresh } from '../yes/gate.ts'
import { rightsSay, turnSays } from '../yes/held.ts'
import { HeldBy, NoWhy, Yeses } from '../yes/parts.tsx'
import { shutSays, takeSays } from '../yes/door.ts'
import { gateSays } from '../yes/say.ts'
import { AgentFace, Who } from './face.tsx'
import { deedMood } from './jobs.ts'
import { besides, SetUp } from './setup.tsx'
import { late } from '../base/late.ts'
import './hands.css'

const LetterSeen = late(() => import('../print/seen.tsx'))

const useT = words(
  { back: 'Take it back', undone: 'taken back', asks: 'needs a yes', no: 'No', yes: 'Yes', all: 'Agents', refused: 'said no', agreed: 'said yes', took: 'took it back', moved: 'Somebody has changed it since, so it stays as it is.', some: 'Taken back, except what somebody has changed since.', word: 'Add a word, if you like', part: 'Part of', was: 'Before', now: 'After', done: 'Done', open: 'Open it', none: 'empty', due: 'Due', draft: 'Draft', sent: 'Sent', paid: 'Paid', void: 'Void', left: 'Nothing was done: too much has changed since it asked.', held: 'Approvals', why: 'Why? It helps whoever has to say yes.', stale: 'Somebody has changed it since it was asked, so it cannot go ahead as it is.', stays: '{n} would stay, because somebody has changed it since|{n} would stay, because somebody has changed them since', stayed: '{n} was left as it is, because somebody had changed it since|{n} were left as they are, because somebody had changed them since', put: '{n} put back', look: 'Brand colour', running: 'Running' },
  { back: 'Rút lại', undone: 'đã rút lại', asks: 'cần duyệt', no: 'Không', yes: 'Duyệt', all: 'Trợ lý', refused: 'từ chối', agreed: 'đã duyệt', took: 'đã rút lại', moved: 'Có người đã sửa từ lúc đó, nên giữ nguyên.', some: 'Đã rút lại, trừ những gì có người đã sửa từ lúc đó.', word: 'Thêm một lời, nếu muốn', part: 'Thuộc việc', was: 'Trước', now: 'Sau', done: 'Đã xong', open: 'Mở', none: 'trống', due: 'Hạn', draft: 'Nháp', sent: 'Đã gửi', paid: 'Đã trả', void: 'Đã huỷ', left: 'Chưa làm gì: đã có quá nhiều thay đổi từ lúc hỏi.', held: 'Duyệt', why: 'Vì sao? Người duyệt sẽ dễ quyết hơn.', stale: 'Có người đã sửa từ lúc hỏi, nên không thể làm như cũ.', stays: '{n} mục sẽ giữ nguyên vì có người đã sửa từ lúc đó', stayed: '{n} mục được giữ nguyên vì có người đã sửa từ lúc đó', put: 'Đã rút lại {n} mục', look: 'Màu thương hiệu', running: 'Đang chạy' },
)
export const REACH_ICON: Record<Reach, [typeof Check, Tone]> = { rows: [Table2, 'info'], pages: [FileText, 'action'], talk: [MessageCircle, 'ok'], customers: [Send, 'info'], days: [CalendarDays, 'warn'], money: [Banknote, 'ok'], setup: [SlidersHorizontal, 'action'], people: [UsersRound, 'info'], delete: [Trash2, 'crit'] }
const STATE: Record<Deed['state'], Tone> = { asks: 'warn', done: 'ok', no: 'crit', back: 'neutral' }

export function Says({ changes, todo, called }: { changes: Change[]; todo?: boolean; called?: string }) { const box = useBox(), lang = useHouse().lang; return <>{piecesOf(box, changes, lang, todo, called).map((one, n) => (one.name ? <b key={n}>{one.words}</b> : <span key={n}>{one.words}</span>))}</> }
const Turned = ({ was, now }: { was: ReactNode; now: ReactNode }) => <span className="ws-turned">{was ? <><span data-was="">{was}</span><ArrowRight aria-hidden="true" /></> : null}{now}</span>
const plus = (lines: Line[]) => [lines.filter((one) => one.how === '+').length, lines.filter((one) => one.how === '-').length] as const
/** How much a page grew and shrank, as five small blocks. */
function Grew({ lines }: { lines: Line[] }) { const [came, went] = plus(lines), all = came + went || 1, green = went ? Math.min(4, Math.max(came ? 1 : 0, Math.round(came / all * 5))) : 5; return <span className="ws-grew"><b>+{came}</b>{went ? <b data-less="">−{went}</b> : null}<i aria-hidden="true">{[0, 1, 2, 3, 4].map((n) => <i key={n} data-less={n >= green || undefined} />)}</i></span> }

/** What came of it, small enough to stand in a line. */
export function Bits({ changes, named }: { changes: Change[]; /** With what the field is called. */ named?: boolean }) {
  const box = useBox(), t = useT(), one = changes[0]!, how = howOf(one)
  const dress = dressedIn(changes)
  // A colour that is still to be found in a logo has none to show.
  if (dress) {
    const label = typeof dress.look === 'string' && dress.look && !dress.look.startsWith('#') ? `${dress.look.charAt(0).toUpperCase()}${dress.look.slice(1)}` : t.look
    return dress.logo?.rough === 'colour' ? null : <span className="ws-tag ws-swatch-tag" title={dress.look}><span className="ws-swatch" style={{ '--one': colourOf(dress.look) } as CSSProperties} aria-hidden="true" />{label}</span>
  }
  if (setsUp(changes)) return <span className="ws-touched">{countsOf(changes, box.one('house', 'house')!.lang).join(', ')}</span>
  if (changes.length > 1) { const names = [...new Set(changes.filter((each) => each.of === 'row' && howOf(each) === 'changed').flatMap((each) => fieldsChanged(box, each).map(({ field }) => field.name)))]; return names.length ? <span className="ws-touched">{names.slice(0, 3).join(', ')}</span> : null }
  if (one.of === 'row' && how === 'changed') return <>{fieldsChanged(box, one).filter(({ field }) => !['long', 'picture', 'file'].includes(field.type)).slice(0, 2).map(({ table, field }, _n, all) => <span key={field.id} className="ws-bit">{named || all.length > 1 ? <small>{field.name}</small> : null}<Turned was={empty((one.was as Row).values[field.id]) ? null : <Value table={table} row={one.was as Row} field={field} plain />} now={<Value table={table} row={one.now as Row} field={field} plain />} /></span>)}</>
  if (one.of === 'doc' && how !== 'gone') return <Grew lines={linesOf(paper(box, (one.was as Doc | null)?.body ?? []), paper(box, (one.now as Doc).body))} />
  if ((one.of === 'message' || one.of === 'later') && how === 'new') return <span className="ws-touched">“{(one.now as Message).words.replace(/@\[(\w+):([^\]]+)\]/g, (_, of: string, id: string) => `@${nameOf(box)(of, id)}`).replace(/[*`]/g, '').split('\n')[0]}”</span>
  if (one.of === 'turn' && one.now) return <span className="ws-touched">“{(one.now as Turn).words.split('\n')[0]}”</span>
  if (one.of === 'bill' && one.now) return <span className="ws-touched">{minor(billSum(one.now as Bill).all, (one.now as Bill).currency, (one.now as Bill).currency === box.one('house', 'house')?.currency)}</span>
  if (one.of === 'order' || one.of === 'payment') return <span className="ws-touched">{turnSays(box, { changes: [one] })}</span>
  if (one.of === 'person' && one.now) return <span className="ws-touched"><Turned was={one.was ? rightsSay(box, (one.was as Person).access) : null} now={rightsSay(box, (one.now as Person).access)} /></span>
  if (one.of === 'day' && one.now) { const at = (one.now as Day).start; return <span className="ws-touched">{when(at)}{daysTo(at) ? ` ${clock(at)}` : ''}</span> }
  return null
}

function useBack(): (deeds: Deed[]) => void {
  const box = useBox(), t = useT(), { toast } = useToast()
  return (deeds) => { const how = deeds.map((one) => takeBack(box, one)); if (how.some((one) => one !== 'back')) toast({ title: how.every((one) => one === 'moved') ? t.moved : t.some }) }
}
/** A line of an agent's day. Several small things in a row are one line that opens. */
export function DeedLine({ run, face }: { run: Deed[]; face?: boolean }) {
  const box = useBox(), t = useT(), people = usePeople(), back = useBack(), [open, setOpen] = useState(false)
  const last = run[0]!, first = run.at(-1)!, many = run.length > 1, changes = many ? run.flatMap((one) => one.changes) : last.changes, agent = people.get(last.by), reach = heapsOf(box, last.changes)[0]?.reach ?? 'rows', [Icon] = REACH_ICON[reach], todo = last.state === 'asks' || last.state === 'no'
  const body = <><span><Says changes={changes} todo={todo} called={many ? undefined : last.called} /></span><Bits changes={changes} /></>
  return (
    <li className="ws-deed" data-state={last.state} data-open={open || undefined}>
      <div>
        {face ? <AgentFace person={agent} size={30} /> : <i data-reach={reach} aria-hidden="true"><Icon /></i>}
        {many ? <button type="button" className="ws-deed-says" aria-expanded={open} onClick={() => setOpen(!open)}>{body}<ChevronRight aria-hidden="true" /></button> : <a className="ws-deed-says" href={to('agents', last.id)}>{body}</a>}
        {last.state === 'done' && run.every(isSent) ? null : last.state === 'done' ? <button type="button" className="ws-quiet ws-deed-back" onClick={() => back(run)}><Undo2 aria-hidden="true" /><span>{t.back}</span></button> : <span className="ws-tag" style={{ '--ct': `var(--sys-${STATE[last.state] === 'neutral' ? 'surface-sunken' : `${STATE[last.state]}-tint`})`, '--ci': STATE[last.state] === 'neutral' ? 'var(--sys-ink-muted)' : `var(--sys-${STATE[last.state]}-ink)` } as Record<string, string>}>{last.state === 'asks' ? t.asks : last.state === 'no' ? `${called(people.get(last.said?.by ?? ''))} ${t.refused}` : t.undone}</span>}
        <time>{when(last.at) === when(first.at) || daysTo(last.at) ? clock(last.at) : `${clock(first.at)}–${clock(last.at)}`}</time>
      </div>
      {open ? <ul>{run.map((one) => <li key={one.id}><a href={to('agents', one.id)}><b>{about(box, one.changes[0]!).name}</b><Bits changes={one.changes} /></a><button type="button" className="ws-quiet ws-deed-back" aria-label={`${t.back}: ${deedSays(box, one, 'en')}`} onClick={() => back([one])}><Undo2 aria-hidden="true" /></button></li>)}</ul> : null}
    </li>
  )
}
export function Deeds({ deeds, face, most = 60 }: { deeds: Deed[]; face?: boolean; most?: number }) { const box = useBox(); return <ul className="ws-deeds">{runsOf(box, deeds).slice(0, most).map((run) => <DeedLine key={run.at(-1)!.id} run={run} face={face} />)}</ul> }

/** The thing itself: what was there, and what is there now. */
function Shown({ change, one, all = [change] }: { change: Change; all?: Change[]; /** The only one on the page: said in full. */ one: boolean }) {
  const box = useBox(), t = useT(), people = useAll('person'), sayRule = useSayRule(), how = howOf(change), item = (change.now ?? change.was) as unknown
  if (change.of === 'row') {
    const row = item as Row, table = box.one('table', row.table), fields = how === 'changed' ? fieldsChanged(box, change) : (table?.fields ?? []).filter((field) => field.type !== 'sum' && field.id !== table!.fields[0]?.id && !empty(row.values[field.id])).slice(0, one ? 20 : 4).map((field) => ({ table: table!, field }))
    return <dl className="ws-pairs" data-how={how}>{how === 'changed' && one ? <div aria-hidden="true"><dt /><dd>{t.was}</dd><dd>{t.now}</dd></div> : null}{fields.map(({ table: of, field }) => <div key={field.id}><dt>{field.name}</dt>{how === 'changed' ? <dd data-was="">{empty((change.was as Row).values[field.id]) ? <span className="ws-faint">{t.none}</span> : <Value table={of} row={change.was as Row} field={field} plain />}</dd> : null}<dd>{empty(row.values[field.id]) && how !== 'gone' ? <span className="ws-faint">{t.none}</span> : <Value table={of} row={row} field={field} plain />}</dd></div>)}</dl>
  }
  if (change.of === 'doc') return <Leaf doc={item as Doc} lines={how === 'changed' ? linesOf(paper(box, (change.was as Doc).body), paper(box, (change.now as Doc).body)) : paper(box, (item as Doc).body).split('\n').map((said) => ({ how: ' ', words: said }))} />
  if (change.of === 'thread') return null
  if (change.of === 'pair') { const note = (change.now as Pair | null)?.steps.at(-1)?.note; return note ? <p>{note}</p> : null }
  if (change.of === 'letter' && item) return <LetterSeen letter={item as Letter} />
  if (change.of === 'message' || change.of === 'later' || change.of === 'turn') { const message = item as Message, by = people.find((each) => each.id === message.by); return <div className="ws-speech">{by?.agent ? <AgentFace person={by} size={34} /> : <Who person={by} size={34} />}<p>{rich(message.words, people)}</p></div> }
  if (change.of === 'bill') { const bill = item as Bill, had = change.was as Bill | null, state = (which: Bill['state']) => <Tag choice={{ id: which, label: t[which], tone: which === 'paid' ? 'ok' : which === 'sent' ? 'info' : 'neutral' }} dot />; return <div className="ws-slip"><header><b>{bill.who}</b><small>{bill.number}</small></header><ul>{bill.lines.map((line) => <li key={line.id}><span>{line.words}{line.count === 1 ? '' : ` × ${line.count}`}</span><span>{minor(lineSum(line), bill.currency)}</span></li>)}</ul><footer><span>{t.due} {dayWords(bill.due, true)}</span><b>{minor(billSum(bill).all, bill.currency)}</b></footer>{had && had.state !== bill.state ? <Turned was={state(had.state)} now={state(bill.state)} /> : null}</div> }
  if (change.of === 'order') { const order = item as Order, sum = sumOf(order); return <div className="ws-slip"><header><b>{order.who}</b><small>{order.number}</small></header><ul>{order.lines.map((line, n) => <li key={line.id}><span>{line.words}{line.count === 1 ? '' : ` × ${line.count}`}</span><span>{minor(sum.lines[n]!.all, order.currency)}</span></li>)}</ul><footer><span>{dayWords(order.day)}</span><b>{minor(sum.all, order.currency)}</b></footer></div> }
  if (change.of === 'payment') { const one = item as Payment; return <div className="ws-slip"><header><b>{about(box, change).name}</b><small>{one.why}</small></header><footer><span>{wayWords(box.one('house', 'house')!.lang)[one.way]}</span><b>{one.dir === 'back' ? '−' : ''}{minor(one.amount, one.currency)}</b></footer></div> }
  if (change.of === 'entry') { const line = item as Entry, { lang } = box.one('house', 'house')!, money = (all.find((each) => each.of === 'account' && each.item === line.account)?.now as { currency: string } | undefined)?.currency ?? box.one('account', line.account)?.currency ?? ''; return <div className="ws-slip"><header><b>{line.who || line.words}</b><small>{line.who ? line.words : ''}</small></header><footer><span>{line.did ? proposed(box, line, all, lang) : dayWords(line.on, true)}</span><b>{line.cents < 0 ? '−' : ''}{minor(Math.abs(line.cents), money, money === box.one('house', 'house')!.currency)}</b></footer></div> }
  if (change.of === 'day') { const day = item as Day, had = change.was as Day | null; return <div className="ws-moved">{had && had.start !== day.start ? <><DayCard day={had} was /><ArrowRight aria-hidden="true" /></> : null}<DayCard day={day} /></div> }
  if (change.of === 'person') return <p className="ws-tags"><Turned was={change.was ? <span className="ws-tag">{rightsSay(box, (change.was as Person).access)}</span> : null} now={<span className="ws-tag">{rightsSay(box, (item as Person).access)}</span>} /></p>
  if (change.of === 'gate') { const { lang } = box.one('house', 'house')!; return <div className="ws-moved">{change.was && change.now ? <><p>{gateSays(box, change.was as Gate, lang)}</p><ArrowRight aria-hidden="true" /></> : null}<p>{gateSays(box, item as Gate, lang)}</p></div> }
  if (change.of === 'rule') { const rule = item as Rule; return <div className="ws-rule-seen"><Flow rule={rule} /><p>{sayRule(rule)}</p></div> }
  if (change.of === 'table') { const now = (change.now as Table | null)?.fields ?? [], was = (change.was as Table | null)?.fields ?? [], came = now.filter((field) => !was.some((each) => each.id === field.id)), went = was.filter((field) => !now.some((each) => each.id === field.id)); return <p className="ws-tags">{came.map((field) => <span key={field.id} className="ws-tag" style={{ '--ct': 'var(--sys-ok-tint)', '--ci': 'var(--sys-ok-ink)' } as Record<string, string>}>+ {field.name}</span>)}{went.map((field) => <span key={field.id} className="ws-tag" data-was="" style={{ '--ct': 'var(--sys-crit-tint)', '--ci': 'var(--sys-crit-ink)' } as Record<string, string>}>− {field.name}</span>)}</p> }
  return null
}
const DayCard = ({ day, was }: { day: Day; was?: boolean }) => <div className="ws-day-card" data-was={was || undefined}><b>{new Date(day.start).getDate()}</b><span><strong>{day.title}</strong><small>{when(day.start)}{day.all ? '' : ` · ${clock(day.start)}–${clock(day.end)}`}{day.place ? ` · ${day.place}` : ''}</small></span></div>
/** A page as paper: what stayed, what went and what came. Far from any change it is folded away. */
function Leaf({ doc, lines }: { doc: Doc; lines: Line[] }) {
  const box = useBox(), changed = lines.some((one) => one.how !== ' '), near = (n: number) => !changed || lines.slice(Math.max(0, n - 2), n + 3).some((one) => one.how !== ' ')
  return <article className="ws-leaf-seen">{doc.cover && !changed ? <Ground cover={doc.cover} at={doc.coverAt} deep /> : null}<div>{changed ? null : <h2>{doc.title}</h2>}{lines.map((one, n) => {
    if (!near(n)) return near(n - 1) ? <hr key={n} /> : null
    const said = one.words.replace(/@\[\w+:[^\]]+\]\(([^)]*)\)/g, '@$1').replace(/\*+|^\s+/g, ''), how = one.how === '+' ? 'came' : one.how === '-' ? 'went' : undefined, [, kind, id] = /^::(view|page) (\S+)/.exec(said) ?? [], there = kind === 'view' ? box.one('table', id) : box.one('doc', id)
    if (kind) return <p key={n} data-how={how} data-here=""><Glyph icon={there?.icon} size={16} />{there ? 'title' in there ? there.title : there.name : id}</p>
    return <p key={n} data-how={how} data-head={/^#+ /.test(said) || undefined} data-quote={said.startsWith('> ') || undefined}>{said.replace(/^#+ |^> |^(! \w+ \w+ \| )/, '').replace(/^- /, '•  ').replace(/^\[x\] /, '☑  ').replace(/^\[ \] /, '☐  ') || ' '}</p>
  })}</div></article>
}

/** So many lines of a statement show what it is; the bank's own page has them all. */
const LINES = 20
/** Every change of it, before beside after. */
export function Changes({ changes, all = changes, one = changes.length === 1 }: { changes: Change[]; /** The whole deed: a statement's line reads its account there. */ all?: Change[]; one?: boolean }) {
  const box = useBox(), lines = changes.filter((each) => each.of === 'entry')
  return <ul className="ws-changes" data-one={one || undefined}>{changes.filter((each) => each.of !== 'entry' || lines.indexOf(each) < LINES).map((change) => { const it = about(box, change); return <li key={change.id} data-how={howOf(change)}>{one ? null : it.href ? <a href={it.href}>{it.name}</a> : <b>{it.name}</b>}<Shown change={change} one={one} all={all} /></li> })}{lines.length > LINES ? <li>+ {lines.length - LINES}</li> : null}</ul>
}
/** One that waits, with its answer beside it. */
export function DeedAsk({ deed, first = true }: { deed: Deed; first?: boolean }) {
  const box = useBox(), t = useT(), { toast } = useToast()
  const running = deed.progress?.state === 'running'
  const accept = () => {
    if (isShut(box, deed)) { toast({ type: 'info', title: shutSays(false, vi(box) ? 'vi' : 'en') }); return }
    if (deed.changes.length > ASYNC_DEED_THRESHOLD && !deed.undoes) {
      void agreeFast(box, deed).then((how) => { if (how === 'read') go('yes', deed.id); else if (how === 'moved') toast({ title: t.left }) })
      return
    }
    const how = agree(box, deed)
    if (how === 'read') go('yes', deed.id)
    else if (how === 'moved') toast({ title: t.left })
  }
  return <li><AgentFace person={box.one('person', deed.by)} size={40} state="asking" /><div><b><a href={to('agents', deed.id)}><Says changes={deed.changes} called={deed.called} todo /></a></b>{deed.why || deed.app ? <p>{[through(deed.app?.name, box.one('house', 'house')!.lang), deed.why].filter(Boolean).join(' · ').replace(/^./, (one) => one.toUpperCase())}</p> : null}<small className="ws-ask-bits"><Bits changes={deed.changes} /></small></div>{running ? <footer><span className="ws-tag" data-testid="deed-progress" style={{ '--ct': 'var(--sys-info-tint)', '--ci': 'var(--sys-info-ink)' } as Record<string, string>}>{t.running} {deed.progress!.done}/{deed.progress!.total}</span></footer> : mayAnswer(box, box.me, deed) ? <footer><button type="button" className="ws-quiet" onClick={() => refuse(box, deed)}><X aria-hidden="true" />{t.no}</button><Button size="sm" variant={first ? 'default' : 'outline'} onClick={accept}><Check aria-hidden="true" />{t.yes}</Button></footer> : <WaitsFor who={deedWaits(box, deed)} />}</li>
}
/** Many things in one go: which of them a way back would leave alone, or has left alone, by name. */
function Stays({ deed }: { deed: Deed }) {
  const box = useBox(), t = useT(), over = deed.state === 'back', left = over ? deed.left ?? [] : deed.state === 'done' && !isSent(deed) ? parted(box, deed).left.map(partOf) : [], those = [...new Set(left.map((one) => one.split('/').slice(0, 2).join('/')))], says = (n: number, line: string) => count(n, line.replaceAll('{n} ', ''))
  if (deed.changes.length < 2 || (!over && !those.length)) return null
  return <section className="ws-deed-stays">{over ? <b><Undo2 aria-hidden="true" />{t.put.replace('{n}', String(deed.changes.length - those.filter((one) => !left.some((each) => each !== one && each.startsWith(`${one}/`))).length))}</b> : null}{those.length ? <><p>{vi(box) ? (over ? t.stayed : t.stays).replace('{n}', String(those.length)) : says(those.length, over ? t.stayed : t.stays)}</p><ul>{those.map((one) => { const change = deed.changes.find((each) => `${each.of}/${each.item}` === one), it = change && about(box, change), who = people(box, change); return it ? <li key={one}>{it.href ? <a href={it.href}>{it.name}</a> : it.name}{who ? <small>{who}</small> : null}</li> : null })}</ul></> : null}</section>
}
const vi = (box: Box) => box.one('house', 'house')!.lang === 'vi'
/** Whoever has it now. */
const people = (box: Box, change?: Change) => { const by = change && (box.one(change.of, change.item) as { by?: string } | undefined)?.by; return by ? box.one('person', by)?.name ?? '' : '' }
export function DeedPage({ deed }: { deed: Deed }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), people = usePeople(), back = useBack(), { toast } = useToast(), [said, setSaid] = useState(''), agent = people.get(deed.by), job = box.one('job', deed.job), open = deed.state === 'asks', mine = mayAnswer(box, box.me, deed), one = deed.changes.length === 1, whole = setsUp(deed.changes) || !!dressedIn(deed.changes), told = goesWith(deed.changes), rest = (whole ? besides(deed) : deed.changes).filter((each) => each.of === 'entry' || !told.has(`${each.of}/${each.item}`)), by = people.get(deed.said?.by ?? ''), own = open && !!deed.gates && deed.by === box.me, shut = isShut(box, deed), fresh = !shut && (!open || !deed.gates || isFresh(box, deed)), agreed = [...new Set([...(deed.yes ?? []).map((each) => each.by), ...(deed.said ? [deed.said.by] : [])])].map((id) => called(people.get(id))).join(', '), land = calledIn(deed.changes) ? 'home' : 'tables', at = whole ? to(land) : one ? about(box, deed.changes[0]!).href : undefined
  const running = open && deed.progress?.state === 'running'
  const say = (yes: boolean) => { const words = said.trim() || undefined; if (!yes) refuse(box, deed, words); else if (deed.changes.length > ASYNC_DEED_THRESHOLD && !deed.undoes) { void agreeFast(box, deed, words).then((how) => { if (how === 'read') go('yes', deed.id); else if (how === 'moved') toast({ title: t.left }) }) } else { const how = agree(box, deed, words); if (how === 'read') go('yes', deed.id); else if (how === 'moved') toast({ title: t.left }); else if (whole) go(land) } }
  return (
    <div className="ws-sheet ws-deed-page" data-state={deed.state} data-whole={whole || undefined}>
      <header>
        <a data-up="" className="ws-quiet" href={deed.gates ? to('yes') : deed.app ? to('settings', 'apps', deed.app.id) : to('agents', deed.by)}><ArrowLeft aria-hidden="true" />{deed.gates ? t.held : deed.app?.name ?? agent?.name ?? t.all}</a>
        <div><Who person={agent} size={40} state={deedMood(deed.state)} /><h1><Says changes={deed.changes} called={deed.called} todo={open || deed.state === 'no'} /></h1></div>
        {deed.why ? <blockquote>{deed.why}</blockquote> : null}
        <p>{deed.gates || deed.app ? <span>{agent?.name}{deed.app ? ` ${through(deed.app.name, lang)}` : ''}</span> : null}<time>{when(deed.at).replace(/^./, (first) => first.toUpperCase())}{daysTo(deed.at) ? ` ${clock(deed.at)}` : ''}</time>{job ? <span>{t.part} <a href={to('agents', job.id)}>{job.title}</a></span> : null}{by && deed.state !== 'asks' ? <span className="ws-deed-by" data-state={deed.state}><Who person={by} size={20} />{deed.state === 'done' ? agreed : called(by)} {deed.state === 'no' ? t.refused : deed.state === 'back' ? t.took : t.agreed}{deed.said?.words ? `: “${deed.said.words}”` : ''}</span> : null}{deed.gates ? <HeldBy deed={deed} /> : null}</p>
        {own && !deed.why ? <input className="ws-box ws-deed-why" placeholder={t.why} aria-label={t.why} onBlur={(event) => { const why = event.target.value.trim(); if (why) box.patch('deed', deed.id, { why }) }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} /> : null}
      </header>
      {whole ? <SetUp deed={deed} /> : null}
      <Stays deed={deed} />
      {rest.length ? <Changes changes={rest} all={deed.changes} one={one} /> : null}
      {fresh ? null : <p className="ws-deed-stale">{shut ? shutSays(own, lang) : t.stale}</p>}
      {own && !shut ? <p>{takeSays(lang)}</p> : null}
      {running ? <div className="ws-verdict" data-testid="deed-progress"><span>{t.running} {deed.progress!.done}/{deed.progress!.total}</span></div>
        : open && deed.gates && (!mine || !fresh) ? <div className="ws-verdict"><Yeses deed={deed} />{mine ? <NoWhy deed={deed} /> : <WaitsFor who={deedWaits(box, deed)} size={28} />}{own ? <Button variant="outline" onClick={() => letGo(box, deed)}><Undo2 aria-hidden="true" />{t.back}</Button> : null}</div>
        : open ? mine ? <form className="ws-verdict" onSubmit={(event) => { event.preventDefault(); putOn(deed, (event.nativeEvent as SubmitEvent).submitter, () => say(true)) }}><Yeses deed={deed} /><input value={said} placeholder={t.word} aria-label={t.word} onChange={(event) => setSaid(event.target.value)} />{deed.gates && !said.trim() ? <NoWhy deed={deed} /> : <Button type="button" variant="outline" onClick={() => say(false)}><X aria-hidden="true" />{t.no}</Button>}<Button type="submit"><Check aria-hidden="true" />{t.yes}</Button></form> : <p className="ws-verdict"><WaitsFor who={deedWaits(box, deed)} size={28} /></p>
        : deed.state === 'done' ? <div className="ws-verdict"><span><Check aria-hidden="true" />{t.done}</span>{at ? <Button variant="ghost" render={<a href={at} />} nativeButton={false}>{t.open}</Button> : null}{isSent(deed) || deed.undoes ? null : <Button variant="outline" onClick={(event) => putOn(deed, event.currentTarget, () => back([deed]))}><Undo2 aria-hidden="true" />{t.back}</Button>}</div> : null}
    </div>
  )
}
