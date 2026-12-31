// origin: siso build. The board: accounts down, the parts of the day across, and under the name of each part the faces that are on then. A face is dragged
// into a field, or a field is pressed and says who can. A whole day is filled in with one press, and stands only once it was looked at.
import { useMemo, useState, type ReactNode } from 'react'
import { ArrowRight, CheckCheck, ChevronLeft, ChevronRight, Plus, Settings, Sparkles } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { Face } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import { Do } from '../base/do.tsx'
import type { CoverShift, Desk, Lang, Person } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { Pop } from '../base/pop.tsx'
import { go, to } from '../base/words.ts'
import { dayAfter } from '../base/clock.ts'
import { SHORT, sayDay } from '../rota/say.ts'
import { isOwner } from '../base/line.ts'
import { moveSlot, newDesk, setSlot, takePuts } from './acts.ts'
import { boardOf, choices, crewOf, heldBy, suggest, unfit, type Cell, type Put, type Row } from './fields.ts'
import { floorOf } from './floor.ts'
import { leads, mayMake } from './may.ts'
import { batonOf } from './over.ts'
import { ShiftSet } from './set.tsx'
import { mostOf, partBefore, partsOf, shiftsOf, type At } from './shifts.ts'
import { useDrag, type InHand } from './use-drag.ts'
import { useDesk } from './use-now.ts'
import { forLong, put, shiftName, useT, whySays, type T } from './words.ts'

const keyOf = (shift: string, desk: string) => `${shift}.${desk}`
export function Board({ nav, day: asked }: { nav: ReactNode; day?: string }) {
  const box = useBox(), t = useT(), house = useHouse(), { lang } = house, { toast } = useToast(), people = usePeople(), { now, at, beat } = useDesk(), day = asked ?? at.day
  const [puts, setPuts] = useState<{ day: string; puts: Put[]; left: number } | null>(null), [setting, setSetting] = useState(false), shifts = shiftsOf(house), most = mostOf(house)
  const { rows, parts, crew, waits } = useMemo(() => ({ rows: boardOf(box, day, now), parts: partsOf(box, day), crew: crewOf(box, day), waits: new Map(floorOf(box, now).desks.map((one) => [one.desk.id, one.sum])) }), [box, day, now, beat])
  const open = rows.reduce((n, one) => n + one.open, 0), laid = puts?.day === day ? puts : null, planned = new Map(laid?.puts.map((one) => [keyOf(one.shift, one.desk), one])), partOf = (shift: string) => parts.find((one) => one.shift === shift)!
  const refuse = (who: string, why: Parameters<typeof whySays>[1]) => toast({ type: 'error', title: put(t.wrong, { name: called(people.get(who)), why: whySays(t, why) }) })
  const drop = ({ who, from, over }: InHand) => {
    const [shift = '', ...rest] = over!.split('.'), desk = box.one('desk', rest.join('.')), into = partOf(shift); if (!desk || !leads(box, box.me, desk)) return
    const [was, ...had] = from?.split('.') ?? [], why = unfit(box, who, desk, into); if (why && !(why === 'full' && was === shift)) return refuse(who, why)
    if (was) moveSlot(box, { at: partOf(was), desk: had.join('.'), who }, { at: into, desk: desk.id }); else setSlot(box, into, desk.id, who)
  }
  const { held, take } = useDrag(drop), fits = useMemo(() => (held ? new Set(rows.flatMap((row) => parts.filter((one) => { const why = unfit(box, held.who, row.desk, one); return !why || (why === 'full' && held.from?.startsWith(`${one.shift}.`)) }).map((one) => keyOf(one.shift, row.desk.id)))) : null), [box, rows, parts, held?.who, held?.from])
  const make = () => go('cover', 'account', newDesk(box, t).id), owner = isOwner(people.get(box.me))
  if (!rows.length) return <div className="ws-sheet cv-page"><Head title={t.title}>{nav}</Head><Nothing card="birds-change-shifts" under scene="call-floor" title={t.noneTitle} line={t.noneLine}>{mayMake(box, box.me) ? <Button onClick={make}><Plus aria-hidden="true" />{t.newAccount}</Button> : null}</Nothing></div>
  return (
    <div className="ws-sheet cv-page" data-scroll="">
      <Head title={t.title}>{nav}{open && !laid ? <Do icon={<Sparkles aria-hidden="true" />} label={t.suggest} onClick={() => setPuts({ day, ...suggest(box, day, now) })} /> : null}</Head>
      <div className="cv-top">
        <h2 data-open={open || undefined}>{open ? <><b>{open}</b><span>{open === 1 ? t.openOne : t.open}</span></> : <span>{t.all}</span>}</h2>
        <div className="cv-day"><a className="ws-tool" href={to('cover', dayAfter(day, -1))} aria-label={t.before}><ChevronLeft aria-hidden="true" /></a><b>{sayDay(day, SHORT, lang)}</b><a className="ws-tool" href={to('cover', dayAfter(day))} aria-label={t.after}><ChevronRight aria-hidden="true" /></a>{day === at.day ? null : <a className="ws-quiet" href={to('cover')}>{t.today}</a>}{owner ? <button type="button" className="ws-tool" aria-label={t.set} title={t.set} onClick={() => setSetting(true)}><Settings aria-hidden="true" /></button> : null}</div>
      </div>
      <table className="cv-board" data-held={held ? '' : undefined} style={{ '--cv-n': parts.length } as React.CSSProperties}>
        <thead><tr><th scope="col"><span className="sr-only">{t.account}</span></th>{parts.map((one) => <Part key={one.shift} one={one} shift={shifts.find((each) => each.id === one.shift)} now={one.day === at.day && one.shift === at.shift} crew={crew.filter((each) => each.on.some((on) => on.shift === one.shift))} most={most} has={(who) => heldBy(box, one, who).length} take={take} t={t} lang={lang} />)}</tr></thead>
        <tbody>
          {rows.map((row) => <Line key={row.desk.id} row={row} t={t}>{row.cells.map((cell) => { const key = keyOf(cell.at.shift, row.desk.id), here = cell.at.day === at.day && cell.at.shift === at.shift, sum = here ? waits.get(row.desk.id) : undefined, note = sum?.n ? { late: sum.late > 0, words: `${sum.n === 1 ? t.waitOne : put(t.wait, { n: sum.n })}, ${forLong(now - sum.since!, lang)}` } : undefined
            return <td key={key} data-now={here || undefined}><Field name={key} desk={row.desk} cell={cell} plan={planned.get(key)} may={leads(box, box.me, row.desk)} note={note} passed={cell.who && cell.at.from <= now ? batonOf(box, row.desk.id, partBefore(box, cell.at), cell.at) : 'none'} held={held} fits={!fits || fits.has(key)} take={take} t={t} people={people} /></td> })}</Line>)}
        </tbody>
      </table>
      {mayMake(box, box.me) ? <button type="button" className="ws-quiet cv-new" onClick={make}><Plus aria-hidden="true" />{t.newAccount}</button> : null}
      {laid ? <div className="cv-laid" role="status"><span><b>{laid.puts.length === 1 ? t.suggestedOne : put(t.suggested, { n: laid.puts.length })}</b>{laid.left ? <small>{put(t.left, { n: laid.left })}</small> : null}</span><Button variant="ghost" onClick={() => setPuts(null)}>{t.cancel}</Button>{laid.puts.length ? <Button onClick={() => { takePuts(box, laid.puts); setPuts(null) }}>{t.keepAll}</Button> : null}</div> : null}
      {held ? <span className="cv-hand" style={{ insetInlineStart: held.x, insetBlockStart: held.y }} aria-hidden="true"><Who person={people.get(held.who)} size={40} /></span> : null}
      <ShiftSet open={setting} onClose={() => setSetting(false)} />
    </div>
  )
}
type Take = ReturnType<typeof useDrag>['take']
/** One part of the day: its name, its hours, and whoever is on then with how much they have. */
function Part({ one, shift, now, crew, most, has, take, t, lang }: { one: At; shift?: CoverShift; now: boolean; crew: { person: Person }[]; most: number; has: (who: string) => number; take: Take; t: T; lang: Lang }) {
  return <th scope="col" data-now={now || undefined}><span className="cv-part"><b>{shiftName(shift, lang)}</b><small>{shift?.from}–{shift?.until}</small></span>
    <span className="cv-crew">{crew.length ? crew.slice(0, 6).map(({ person }) => { const n = has(person.id), says = person.agent ? person.name : `${person.name}: ${put(t.hasOf, { n, m: most })}`; return <span key={person.id} className="cv-face" title={says} data-full={(!person.agent && n >= most) || undefined} onPointerDown={(event) => take(event, person.id)}><Who person={person} size={32} />{person.agent ? null : <i aria-hidden="true">{Array.from({ length: Math.min(most, 6) }, (_, i) => <s key={i} data-on={i < n || undefined} />)}</i>}<span className="sr-only">{says}</span></span> }) : <small>{t.nobodyOn}</small>}</span></th>
}
const Line = ({ row: { desk }, t, children }: { row: Row; t: T; children: ReactNode }) => <tr><th scope="row"><a className="cv-account" href={to('cover', 'account', desk.id)}><Face name={desk.name || '?'} size={36} /><span><b>{desk.name || '…'}</b><small>{desk.hours.from === desk.hours.until ? t.allDay : `${desk.hours.from}–${desk.hours.until}`}</small></span></a></th>{children}</tr>

function Field({ name, desk, cell, plan, may, note, passed, held, fits, take, t, people }: { name: string; desk: Desk; cell: Cell; plan?: Put; may: boolean; note?: { late: boolean; words: string }; passed: ReturnType<typeof batonOf>; held: InHand | null; fits: boolean; take: Take; t: T; people: Map<string, Person> }) {
  const who = plan ? people.get(plan.who) : cell.who, state = plan ? 'plan' : who ? 'has' : cell.open ? 'open' : 'none', over = held?.over === name
  const under = plan ? t[plan.why] : note ? note.words : passed === 'read' ? t.handed : passed === 'sent' ? t.handedSent : ''
  const face = <button type="button" className="cv-field" data-field={name} data-is={state} data-fits={held ? fits : undefined} data-over={over || undefined} data-taken={held?.from === name || undefined} disabled={!may && state !== 'has'} aria-label={`${desk.name}, ${name.split('.')[0]}: ${who?.name ?? (cell.open ? t.needs : t.nobody)}${under ? `, ${under}` : ''}`} onPointerDown={who && may && !plan ? (event) => take(event, who.id, name) : undefined}>
    {who ? <><Who person={who} size={28} /><span><b>{called(who)}</b>{under ? <small data-late={note?.late || undefined}>{passed !== 'none' && !note && !plan ? passed === 'read' ? <CheckCheck aria-hidden="true" /> : <ArrowRight aria-hidden="true" /> : null}{under}</small> : null}</span></> : state === 'open' ? <><Plus aria-hidden="true" /><span><b>{t.needs}</b>{note ? <small data-late={note.late || undefined}>{note.words}</small> : null}</span></> : <span className="cv-none">{cell.need ? t.nobody : t.not}</span>}
  </button>
  return may ? <Pop label={put(t.put, { account: desk.name })} trigger={face}>{(close) => <Pick desk={desk} at={cell.at} now={cell.who} onDone={close} />}</Pop> : face
}
/** Who can, with one press; who cannot, and why. */
function Pick({ desk, at, now, onDone }: { desk: Desk; at: At; now?: Person; onDone: () => void }) {
  const box = useBox(), t = useT(), most = mostOf(useHouse()), all = choices(box, desk, at).filter((one) => one.person.id !== now?.id), can = all.filter((one) => !one.why), not = all.filter((one) => one.why)
  return <div className="cv-pick"><h3>{put(t.put, { account: desk.name })}</h3>
    {can.length ? <ul>{can.map(({ person, has }) => <li key={person.id}><button type="button" onClick={() => { setSlot(box, at, desk.id, person.id); onDone() }}><Who person={person} size={32} /><b>{person.name}</b><small>{person.agent ? person.role : put(t.hasOf, { n: has, m: most })}</small></button></li>)}</ul> : <p>{put(t.left, { n: 1 }).replace(/^.*: /, '').replace(/^./, (one) => one.toUpperCase())}</p>}
    {not.length ? <><h4>{t.cannot}</h4><ul data-not="">{not.map(({ person, why }) => <li key={person.id}><Who person={person} size={24} /><span>{person.name}</span><small>{whySays(t, why!)}</small></li>)}</ul></> : null}
    {now ? <button type="button" className="ws-quiet" onClick={() => { setSlot(box, at, desk.id, undefined); onDone() }}>{put(t.takeOff, { name: called(now) })}</button> : null}
  </div>
}
