// origin: siso build. Days off: yours as squares, one for each day of the year's allowance; the ones that wait for an answer; and
// who is away over the next weeks.
import { useState } from 'react'
import { Check, Paperclip, Plus, SlidersHorizontal, Trash2, X as No } from 'lucide-react'
import { Button, DateBox, getLocale, intlLocale, Select, Switch } from '@siso-blocks/bos/ui'
import { EmptyLine, Face, useNow } from '@siso-blocks/bos'
import { PaperScene } from '../base/art.tsx'
import { useAll, useBox, useMe, useOne, usePeople } from '../base/box.ts'
import { newId, type Leave, type Person } from '../base/model.ts'
import { TONE } from '../base/glyph.tsx'
import { Pop } from '../base/pop.tsx'
import { Do } from '../base/do.tsx'
import { count, dayStart, gather, to, words } from '../base/words.ts'
import { fill } from '../profit/say.ts'
import { dayAt, dayKey } from '../fields/values.ts'
import { answers, isAbove, isOwner, manages, waitsWith, works } from '../base/line.ts'
import { CoverPick, WaitsFor } from '../people/who.tsx'
import { Who } from '../agents/face.tsx'
import { USUAL, lasts, standing, tooMany, type Allowed } from './allow.ts'
import { COUNTRIES, holidaySet, holidaysIn, type CountryCode } from './holidays.ts'
import { answerLeave, daysOn, mondayOf, span } from './hours.ts'
import { called } from '../base/called.ts'

const WEEKS = 8
const useT = words(
  { left: 'days left this year', taken: 'taken or agreed', asked: 'waiting', ask: 'Ask for days off', from: 'First day', until: 'Last day', holiday: 'Holiday', sick: 'Sick', other: 'Something else', note: 'Anything they should know', send: 'Ask', book: 'Take them', waits: 'Waiting for your answer', yes: 'Yes', no: 'No', yours: 'Yours', days: 'day|days', none: 'Nothing planned. Take some.', away: 'Who is away', state_asked: 'Waiting', state_yes: 'Agreed', state_no: 'Not this time', bin: 'Take it back', short: 'That is {n} more than you have left. You can ask all the same: whoever answers sees it.', more: 'Ask for {n} more', whole: 'All day', am: 'Morning', pm: 'Afternoon', over: '{n} more than they have left', leftOf: '{n} left', leftAll: '{n} left of {all}', all: 'Everybody’s days', rule: 'How days off are counted', c_all: '{n} a year', c_more: '{n} more for {y} years here', c_more1: '1 more for {y} years here', c_part: '{m} of 12 months in this first year', c_own: 'Agreed with you', c_theirs: 'Agreed by itself', c_earned: '{n} earned so far', c_carry: '+{n} carried over', c_carryUntil: 'use by {d}', r_days: 'Days a year', r_per: 'One more for every so many years', r_none: 'None', r_part: 'Whoever joins in the middle of a year gets the months they work', r_country: 'Public holidays', r_earn: 'Earned month by month over the year', r_carry: 'Carryover limit (days)', r_carryUntil: 'Carryover expires (MM-DD)', keep: 'Keep', since: 'At work since', own: 'Days a year, only for them', byRule: 'As for everybody', also: 'Away too:', order: 'It ends before it begins.', noWork: 'Those days are free already.', saidYes: 'said yes to your days off', saidNo: 'said no to your days off', full: 'Everybody is here.', sickNote: 'Sick note (private)', sickHint: 'Only you, whoever approves leave, and owners can see it.', sickSee: 'Sick note', pubNext: 'Upcoming public holidays' },
  { left: 'ngày còn lại trong năm', taken: 'đã nghỉ hoặc đã duyệt', asked: 'đang chờ', ask: 'Xin nghỉ', from: 'Ngày đầu', until: 'Ngày cuối', holiday: 'Nghỉ phép', sick: 'Nghỉ ốm', other: 'Lý do khác', note: 'Điều cần biết', send: 'Gửi', book: 'Nghỉ', waits: 'Chờ bạn trả lời', yes: 'Duyệt', no: 'Không', yours: 'Của bạn', days: 'ngày', none: 'Chưa có kế hoạch nào.', away: 'Ai vắng mặt', state_asked: 'Đang chờ', state_yes: 'Đã duyệt', state_no: 'Chưa được', bin: 'Rút lại', short: 'Nhiều hơn {n} ngày so với số còn lại. Bạn vẫn có thể xin: người duyệt sẽ thấy.', more: 'Xin thêm {n} ngày', whole: 'Cả ngày', am: 'Buổi sáng', pm: 'Buổi chiều', over: 'Nhiều hơn {n} ngày so với số còn lại', leftOf: 'Còn {n} ngày', leftAll: 'Còn {n} trên {all}', all: 'Ngày nghỉ của mọi người', rule: 'Cách tính ngày nghỉ', c_all: '{n} ngày một năm', c_more: 'Thêm {n} ngày cho {y} năm làm việc', c_more1: 'Thêm 1 ngày cho {y} năm làm việc', c_part: '{m} trên 12 tháng trong năm đầu', c_own: 'Thoả thuận riêng với bạn', c_theirs: 'Thoả thuận riêng', c_earned: 'đã tích luỹ {n} ngày', c_carry: '+{n} ngày chuyển sang', c_carryUntil: 'dùng trước {d}', r_days: 'Số ngày một năm', r_per: 'Thêm một ngày sau mỗi bao nhiêu năm', r_none: 'Không', r_part: 'Ai vào giữa năm thì tính theo số tháng làm việc', r_country: 'Ngày lễ quốc gia', r_earn: 'Tích luỹ từng tháng trong năm', r_carry: 'Giới hạn chuyển sang năm sau (ngày)', r_carryUntil: 'Hạn dùng phép chuyển (MM-DD)', keep: 'Lưu', since: 'Vào làm từ', own: 'Số ngày một năm, chỉ cho người này', byRule: 'Như mọi người', also: 'Cũng vắng:', order: 'Ngày cuối trước ngày đầu.', noWork: 'Những ngày đó vốn đã nghỉ.', saidYes: 'đã duyệt đơn nghỉ của bạn', saidNo: 'chưa duyệt đơn nghỉ của bạn', full: 'Mọi người đều có mặt.', sickNote: 'Giấy khám bệnh (riêng tư)', sickHint: 'Chỉ bạn, người duyệt phép và chủ mới xem được.', sickSee: 'Giấy khám bệnh', pubNext: 'Ngày lễ sắp tới' },
)
const TINT = { holiday: 'action', sick: 'crit', other: 'warn' } as const
export function AskOff() { const t = useT(); return <Pop label={t.ask} align="end" trigger={<Do icon={<Plus aria-hidden="true" />} label={t.ask} />}>{(close) => <AskForm onDone={close} />}</Pop> }
export function DaysOff() {
  const box = useBox(), t = useT(), me = useMe(), people = usePeople(), leaves = useAll('leave'), now = useNow(60_000), house = useOne('house', 'house')!, works = house.work?.days, today = dayKey(now), sum = standing(box, me.id, today), lang = intlLocale(getLocale())
  const year = Number(today.slice(0, 4)), pubSet = holidaySet(house.off?.country, [year, year + 1]), upcoming = [...holidaysIn(house.off?.country, year), ...holidaysIn(house.off?.country, year + 1)].filter((one) => one.day >= today).slice(0, 4)
  const mine = leaves.filter((one) => one.who === me.id).sort((a, z) => z.from.localeCompare(a.from)), waits = leaves.filter((one) => one.state === 'asked' && waitsWith(box, me.id, one.who, 'off')).sort((a, z) => a.at - z.at)
  const answer = (one: Leave, state: 'yes' | 'no') => answerLeave(box, one, state === 'yes', state === 'yes' ? t.saidYes : t.saidNo)
  const length = (one: Leave) => count(lasts(one, works, undefined, pubSet), t.days), dates = (one: Leave) => `${span(dayAt(one.from), dayAt(one.until))}${one.half ? `, ${t[one.half].toLocaleLowerCase(lang)}` : ''}`
  const start = mondayOf(now), end = daysOn(start, WEEKS * 7), across = (at: number) => Math.max(0, Math.min(100, Math.round((dayStart(at) - start) / 86_400_000) / (WEEKS * 7) * 100)), away = [...gather(leaves.filter((one) => one.state !== 'no' && dayAt(one.until) >= start && dayAt(one.from) < end), (one) => one.who)]
  return (
    <>
      <section className="ws-off-left">
        <div><strong>{half(sum.left)}</strong><span>{t.left}</span></div>
        <div className="ws-squares" role="img" aria-label={`${half(sum.taken)} ${t.taken}, ${half(sum.asked)} ${t.asked}, ${half(sum.left)} ${t.left}`}>{Array.from({ length: Math.min(60, Math.ceil(Math.max(sum.days + sum.carried, sum.taken + sum.asked))) }, (_, n) => <i key={n} data-is={n < sum.taken ? 'taken' : n < sum.taken + sum.asked ? 'asked' : undefined} />)}<small>{[countSays(t, sum, true), sum.carried ? `${fill(t.c_carry, { n: half(sum.carried) })}${sum.carryUntil ? ` (${fill(t.c_carryUntil, { d: sum.carryUntil })})` : ''}` : ''].filter(Boolean).join(' · ')}</small></div>
      </section>
      {upcoming.length ? <section className="ws-block"><h2>{t.pubNext}</h2><ul className="ws-rows">{upcoming.map((one) => <li key={one.day}><b>{span(dayAt(one.day), dayAt(one.day))}</b><span>{house.lang === 'vi' ? one.vi : one.en}</span><span /><span /></li>)}</ul></section> : null}
      {waits.length ? <section className="ws-block"><h2>{t.waits}</h2><ul className="ws-asks ws-off-asks">{waits.map((one) => { const who = people.get(one.who), many = one.over ? tooMany(box, one) : 0, rest = one.kind === 'holiday' ? standing(box, one.who, today, one.id).left : undefined, others = leaves.filter((other) => other.id !== one.id && other.state === 'yes' && other.from <= one.until && other.until >= one.from).map((other) => called(people.get(other.who), box.one('house', 'house')?.lang)).filter(Boolean); return <li key={one.id}><Face name={who?.name ?? '?'} src={who?.photo} size={44} /><div><b>{who?.name}</b><span>{dates(one)} · {length(one)} · {t[one.kind]}{rest === undefined || many ? '' : ` · ${fill(t.leftOf, { n: half(rest) })}`}</span>{many ? <span className="ws-tag" data-dot="" style={TONE.warn}>{fill(t.over, { n: half(many) })}</span> : null}{one.note ? <p>{one.note}</p> : null}{one.noteFile ? <a className="ws-quiet" href={to('files', one.noteFile)}><Paperclip aria-hidden="true" />{t.sickSee}</a> : null}{others.length ? <small>{t.also} {others.join(', ')}</small> : null}</div><footer><button type="button" className="ws-quiet" onClick={() => answer(one, 'no')}><No aria-hidden="true" />{t.no}</button><Button size="sm" variant="outline" onClick={() => answer(one, 'yes')}><Check aria-hidden="true" />{t.yes}</Button></footer></li> })}</ul></section> : null}
      <section className="ws-block"><h2>{t.away}</h2>
        {away.length ? <div className="ws-away">
          <ol aria-hidden="true">{Array.from({ length: WEEKS }, (_, n) => <li key={n}>{new Intl.DateTimeFormat(lang, { day: 'numeric', month: 'short' }).format(daysOn(start, n * 7))}</li>)}</ol>
          <ul>{away.map(([id, list]) => { const who = people.get(id); return <li key={id}><span><Face name={who?.name ?? '?'} src={who?.photo} size={26} />{called(who, box.one('house', 'house')?.lang)}</span><div>{list.map((one) => { const from = across(dayAt(one.from)); return <i key={one.id} data-asked={one.state === 'asked' || undefined} title={`${dates(one)}, ${t[one.kind]}`} style={{ ...TONE[TINT[one.kind]], insetInlineStart: `${from}%`, inlineSize: `${across(daysOn(dayAt(one.until), 1)) - from}%` }}>{t[one.kind]}</i> })}</div></li> })}</ul>
          <b aria-hidden="true" style={{ '--at': across(now) / 100 } as Record<string, number>} />
        </div> : <p className="ws-none">{t.full}</p>}</section>
      <section className="ws-block"><h2>{t.yours}</h2>{mine.length ? <ul className="ws-rows">{mine.map((one) => <li key={one.id}><b>{dates(one)}</b><span>{length(one)} · {t[one.kind]}{one.note ? ` · ${one.note}` : ''}{one.noteFile ? <> · <a href={to('files', one.noteFile)}>{t.sickSee}</a></> : null}</span>{one.state === 'asked' ? <WaitsFor who={answers(box, me.id, 'off')} /> : <span className="ws-tag" data-dot="" style={TONE[one.state === 'yes' ? 'ok' : 'crit']}>{t[`state_${one.state}`]}</span>}{one.state === 'asked' || (one.state === 'yes' && dayAt(one.from) > now) ? <button type="button" className="ws-quiet" aria-label={`${t.bin}, ${dates(one)}`} onClick={() => box.drop('leave', one.id)}><Trash2 aria-hidden="true" /></button> : <span />}</li>)}</ul> : <EmptyLine picture={house.icons === 'line' ? undefined : <PaperScene small name="owl-hangs-watch" />}>{t.none}</EmptyLine>}</section>
      <Everybody today={today} />
    </>
  )
}
function AskForm({ onDone }: { onDone: () => void }) {
  const box = useBox(), t = useT(), me = useMe(), house = useOne('house', 'house'), works = house?.work?.days, leads = manages(box, me.id) || isOwner(me), [cover, setCover] = useState<string>(), first = dayKey(daysOn(mondayOf(Date.now()), 7)), [from, setFrom] = useState(first), [until, setUntil] = useState(dayKey(daysOn(dayAt(first), 4))), [kind, setKind] = useState<Leave['kind']>('holiday'), [part, setPart] = useState<Leave['half']>(), [sickFile, setSickFile] = useState<File | null>(null)
  const pubSet = holidaySet(house?.off?.country, [Number(from.slice(0, 4)), Number(until.slice(0, 4))])
  const want = { id: '', who: me.id, from, until, kind, ...(part && from === until ? { half: part } : {}) }, days = lasts(want, works, undefined, pubSet), wrong = until < from ? t.order : days ? '' : t.noWork, many = isOwner(me) ? 0 : tooMany(box, want)
  const send = async (note: string) => {
    const id = newId(); let noteFile: string | undefined
    if (kind === 'sick' && sickFile) {
      noteFile = newId()
      await box.source.keepFile?.(noteFile, sickFile)
      box.put('file', { id: noteFile, name: sickFile.name, type: sickFile.type || 'application/octet-stream', size: sickFile.size, folder: null, of: `leave/${id}`, by: me.id, at: Date.now() })
    }
    box.put('leave', { ...want, id, note: note || undefined, ...(noteFile ? { noteFile } : {}), cover, ...(many ? { over: true as const } : {}), ...(isOwner(me) ? { state: 'yes', by: me.id } : { state: 'asked' }), at: Date.now() })
  }
  return (
    <form className="ws-field-form ws-ask-off" onSubmit={(event) => { event.preventDefault(); if (wrong) return; const note = String(new FormData(event.currentTarget).get('note') ?? '').trim(); void send(note).then(onDone) }}>
      <div className="ws-two">{(['holiday', 'sick', 'other'] as const).map((one) => <button key={one} type="button" aria-pressed={kind === one} onClick={() => setKind(one)}>{t[one]}</button>)}</div>
      <div><label>{t.from}<DateBox required className="ws-box" value={from} onChange={(event) => { setFrom(event.target.value); if (event.target.value > until) setUntil(event.target.value) }} /></label><label>{t.until}<DateBox required className="ws-box" value={until} min={from} onChange={(event) => setUntil(event.target.value)} /></label></div>
      {from === until ? <div className="ws-two">{([undefined, 'am', 'pm'] as const).map((one) => <button key={one ?? 'all'} type="button" aria-pressed={part === one} onClick={() => setPart(one)}>{one ? t[one] : t.whole}</button>)}</div> : null}
      {leads ? <CoverPick who={me.id} value={cover} onPick={setCover} /> : null}
      {kind === 'sick' ? <label>{t.sickNote}<input type="file" className="ws-box" accept="image/*,.pdf" onChange={(event) => setSickFile(event.target.files?.[0] ?? null)} /><small>{t.sickHint}</small></label> : null}
      <textarea name="note" rows={2} className="ws-box" placeholder={t.note} aria-label={t.note} />
      {many && !wrong ? <p>{fill(t.short, { n: half(many) })}</p> : null}
      <footer><b>{wrong || count(days, t.days)}</b><Button size="sm" type="submit" variant={many ? 'outline' : 'default'} disabled={!!wrong}>{isOwner(me) ? t.book : many ? fill(t.more, { n: half(many) }) : t.send}</Button></footer>
    </form>
  )
}
const half = (n: number) => new Intl.NumberFormat(intlLocale(getLocale()), { maximumFractionDigits: 1 }).format(n)
/** How somebody's days came to be: "12 a year · 1 more for 6 years here". */
function countSays(t: ReturnType<typeof useT>, one: Allowed, mine: boolean): string {
  return [one.own ? (mine ? t.c_own : t.c_theirs) : fill(t.c_all, { n: half(one.base) }), one.more ? fill(one.more === 1 ? t.c_more1 : t.c_more, { n: one.more, y: one.years }) : '', one.months < 12 ? fill(t.c_part, { m: one.months }) : '', one.earnedMonths !== undefined ? fill(t.c_earned, { n: half(one.days) }) : ''].filter(Boolean).join(' · ')
}
/** What everybody has left, for the owners and for whoever leads them; and for the owners the rule it is counted by. */
function Everybody({ today }: { today: string }) {
  const box = useBox(), t = useT(), me = useMe(), owner = isOwner(me), all = useAll('person').filter((one) => works(one) && one.id !== me.id && (owner || isAbove(box, me.id, one.id)))
  if (!all.length) return null
  return <section className="ws-block"><h2 className="ws-off-head">{t.all}{owner ? <Pop label={t.rule} align="end" trigger={<button type="button" className="ws-quiet"><SlidersHorizontal aria-hidden="true" />{t.rule}</button>}>{(close) => <Rule onDone={close} />}</Pop> : null}</h2>
    <ul className="ws-off-all">{all.map((one) => { const sum = standing(box, one.id, today), row = <><Who person={one} size={40} /><span><b>{one.name}</b><small>{countSays(t, sum, false)}</small></span><strong data-less={sum.left < 0 || undefined}>{fill(t.leftAll, { n: half(sum.left), all: half(sum.days + sum.carried) })}</strong></>; return <li key={one.id}>{owner ? <Pop label={one.name} align="end" trigger={<button type="button">{row}</button>}>{(close) => <Theirs person={one} onDone={close} />}</Pop> : <div>{row}</div>}</li> })}</ul></section>
}
const whole = (text: string, most: number) => { const n = Math.round(Number(text.replace(',', '.')) * 2) / 2; return text.trim() && Number.isFinite(n) && n >= 0 && n <= most ? n : undefined }
function Rule({ onDone }: { onDone: () => void }) {
  const box = useBox(), t = useT(), house = useOne('house', 'house'), had = house?.off ?? USUAL, [days, setDays] = useState(String(had.days)), [per, setPer] = useState(had.per ? String(had.per) : ''), [part, setPart] = useState(!!had.part), [country, setCountry] = useState<CountryCode | ''>(had.country ?? ''), [earn, setEarn] = useState(had.earn === 'month'), [carryMost, setCarryMost] = useState(had.carry ? String(had.carry.most) : ''), [carryUntil, setCarryUntil] = useState(had.carry?.until ?? ''), many = whole(days, 366), years = Math.floor(whole(per, 60) ?? 0), carryN = whole(carryMost, 60)
  return <form className="ws-field-form ws-ask-off" onSubmit={(event) => { event.preventDefault(); if (many === undefined) return; const until = /^\d{2}-\d{2}$/.test(carryUntil.trim()) ? carryUntil.trim() : undefined; box.patch('house', 'house', { off: { days: many, ...(years ? { per: years } : {}), ...(part ? { part: true } : {}), ...(country ? { country } : {}), ...(earn ? { earn: 'month' as const } : {}), ...(carryN ? { carry: { most: carryN, ...(until ? { until } : {}) } } : {}) } }); onDone() }}>
    <label>{t.r_days}<input className="ws-box" inputMode="decimal" value={days} onChange={(event) => setDays(event.target.value)} /></label>
    <label>{t.r_per}<input className="ws-box" inputMode="numeric" value={per} placeholder={t.r_none} onChange={(event) => setPer(event.target.value)} /></label>
    <label>{t.r_country}<Select className="ws-box" value={country} onChange={(event) => setCountry(event.target.value as CountryCode | '')}><option value="">{t.r_none}</option>{COUNTRIES.map((one) => <option key={one.id} value={one.id}>{house?.lang === 'vi' ? one.vi : one.en}</option>)}</Select></label>
    <Switch label={t.r_part} checked={part} onCheckedChange={setPart} />
    <Switch label={t.r_earn} checked={earn} onCheckedChange={setEarn} />
    <label>{t.r_carry}<input className="ws-box" inputMode="decimal" value={carryMost} placeholder={t.r_none} onChange={(event) => setCarryMost(event.target.value)} /></label>
    {carryN ? <label>{t.r_carryUntil}<input className="ws-box" value={carryUntil} placeholder="03-31" maxLength={5} onChange={(event) => setCarryUntil(event.target.value)} /></label> : null}
    <footer><span /><Button size="sm" type="submit" disabled={many === undefined}>{t.keep}</Button></footer></form>
}
function Theirs({ person, onDone }: { person: Person; onDone: () => void }) {
  const box = useBox(), t = useT(), [since, setSince] = useState(person.since?.slice(0, 10) ?? ''), [own, setOwn] = useState(person.daysOff === undefined ? '' : String(person.daysOff))
  return <form className="ws-field-form ws-ask-off" onSubmit={(event) => { event.preventDefault(); box.patch('person', person.id, { since: since || undefined, daysOff: whole(own, 366) }); onDone() }}>
    <label>{t.since}<DateBox className="ws-box" value={since} onChange={(event) => setSince(event.target.value)} /></label>
    <label>{t.own}<input className="ws-box" inputMode="decimal" value={own} placeholder={t.byRule} onChange={(event) => setOwn(event.target.value)} /></label>
    <footer><span /><Button size="sm" type="submit">{t.keep}</Button></footer></form>
}
