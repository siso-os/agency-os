// origin: siso build. Reports that go out by themselves, and figures that speak up when they cross a line. Each is one sentence whose words are picked, right where it stands.
import { useState } from 'react'
import { Bell, Mail, Plus, Trash2 } from 'lucide-react'
import { Button, dateFormat, intlLocale, Switch, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Fill } from '../base/fill.tsx'
import { readNumber } from '../base/number.ts'
import { newId, type Alarm, type BoardFilter, type Digest, type Question } from '../base/model.ts'
import { Head } from '../base/parts.tsx'
import { PickList, type Pickable } from '../base/pop.tsx'
import type { Box } from '../base/box.ts'
import { called } from '../base/called.ts'
import { go, to, words } from '../base/words.ts'
import { Who } from '../agents/face.tsx'
import { wallOf, zoneOf } from '../calendar/times.ts'
import { useSending } from '../send/use-sending.ts'
import { answerTo, gone, refuseAsk } from './facts.ts'
import { useAnswer } from './hooks.ts'
import { overDays, titleOf } from './names.ts'
import { readyPage, visibleReadyPages } from './ready.ts'
import { nextOf, SENT_AT } from './when.ts'

const useT = words(
  {
    title: 'Sent by itself', back: 'Reports', reports: 'Reports', tell: 'Tell me when',
    addReport: 'Send a report', addTell: 'Watch a figure',
    send: 'Send', every: 'every', day: 'day', week: 'week', month: 'month', on: 'on', onThe: 'on the', last: 'last day', at: 'at', to: 'to', with: 'with', csv: 'a CSV file', xlsx: 'an Excel file', filed: 'and',
    tellWho: 'Tell', when: 'when', over: 'goes over', under: 'goes under', here: 'in the app', mail: 'in the app and by mail', bound: 'The line', nobody: 'nobody', you: 'you',
    next: 'Goes next on {when}', off: 'Switched off', now: 'It stands at {now} now', past: 'It stands at {now}, past its line. You were told.', gone: 'What this was about is gone', shut: 'They see only what they may look up themselves.',
    noMail: 'No mail is joined yet, so these wait.', join: 'Join mail', tryIt: 'Send me one now', tried: 'It is on its way to {to}.', none: 'Nothing goes out by itself yet', noneTell: 'No figure is being watched', drop: 'Take it away',
    pick: 'Which report?', how: 'How often?', whichDay: 'Which day?', hour: 'At what hour?', who: 'Who gets it?', file: 'Which file?', figure: 'Which figure?', way: 'Over or under?', place: 'Where?',
    late: 'Money that is late', sales: 'Sales, the last 7 days', orders: 'Orders, the last 7 days', wait: 'The wait for an answer, the last 7 days', waiting: 'Customers waiting for an answer', paid: 'Paid in, the last 30 days',
  },
  {
    title: 'Tự gửi đi', back: 'Báo cáo', reports: 'Báo cáo', tell: 'Báo cho tôi khi',
    addReport: 'Gửi một báo cáo', addTell: 'Theo dõi một con số',
    send: 'Gửi', every: 'mỗi', day: 'ngày', week: 'tuần', month: 'tháng', on: 'vào', onThe: 'vào ngày', last: 'cuối tháng', at: 'lúc', to: 'cho', with: 'kèm', csv: 'tệp CSV', xlsx: 'tệp Excel', filed: 'và',
    tellWho: 'Báo cho', when: 'khi', over: 'vượt trên', under: 'xuống dưới', here: 'trong ứng dụng', mail: 'trong ứng dụng và qua email', bound: 'Mức', nobody: 'chưa có ai', you: 'bạn',
    next: 'Lần tới: {when}', off: 'Đang tắt', now: 'Hiện là {now}', past: 'Hiện là {now}, đã qua mức. Bạn đã được báo.', gone: 'Dữ liệu này không còn nữa', shut: 'Mỗi người chỉ nhận những gì họ được phép xem.',
    noMail: 'Chưa nối email nên các báo cáo này đang chờ.', join: 'Nối email', tryIt: 'Gửi thử cho tôi', tried: 'Đang gửi tới {to}.', none: 'Chưa có gì tự gửi đi', noneTell: 'Chưa theo dõi con số nào', drop: 'Bỏ đi',
    pick: 'Báo cáo nào?', how: 'Bao lâu một lần?', whichDay: 'Ngày nào?', hour: 'Lúc mấy giờ?', who: 'Ai nhận?', file: 'Tệp nào?', figure: 'Con số nào?', way: 'Trên hay dưới?', place: 'Báo ở đâu?',
    late: 'Tiền quá hạn', sales: 'Doanh thu 7 ngày qua', orders: 'Số đơn 7 ngày qua', wait: 'Thời gian chờ trả lời, 7 ngày qua', waiting: 'Khách đang chờ trả lời', paid: 'Tiền đã thu 30 ngày qua',
  },
)
const hours = Array.from({ length: 24 }, (_, one) => ({ id: String(one), label: `${one}:00` }))
/** A Monday, to say the days of a week by. */
const MONDAY = Date.UTC(2024, 0, 1), DAY = 86_400_000
const nice = (value: number) => { const by = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, Math.abs(value)))) - 1); return Math.ceil(value / by) * by }

/** A report that begins to go out, every Monday to whoever asked; and then it is there to be changed. */
export function sendIt(box: Box, target: Pick<Digest, 'panel' | 'ready' | 'card'>, name: string, filter?: BoardFilter) {
  const id = box.put('digest', { id: newId(), name, ...target, ...(filter && Object.values(filter).some(Boolean) ? { filter } : {}), every: 'week', onDay: 1, hour: SENT_AT, to: [box.me], file: 'xlsx', on: true, by: box.me, at: Date.now() }).id
  go('numbers', 'send', id)
}
/** A figure that begins to be watched, a little above where it stands. */
export function watchIt(box: Box, ask: Question, name: string, card?: string) {
  const answer = answerTo(box, ask), { currency } = answer?.unit ?? {}
  const id = box.put('alarm', { id: newId(), name, ask, ...(card ? { card } : {}), way: 'over', bound: nice((answer?.all ?? 0) * 1.1) || 1, ...(currency ? { currency } : {}), to: [box.me], on: true, by: box.me, at: Date.now() }).id
  go('numbers', 'send', id)
}

function People({ ids, onChange }: { ids: string[]; onChange: (ids: string[]) => void }) {
  const box = useBox(), t = useT(), staff = useAll('person').filter((one) => !one.agent && !one.left && one.access !== 'guest')
  const said = ids.map((id) => (id === box.me ? t.you : called(box.one('person', id)))).filter(Boolean).join(', ') || t.nobody
  return <Fill label={t.who} said={said}>{() => <PickList label={t.who} items={staff.map((one): Pickable => ({ id: one.id, label: one.name, mark: <Who person={one} size={24} /> }))} chosen={ids} onPick={(id) => onChange(ids.includes(id) ? ids.filter((one) => one !== id) : [...ids, id])} />}</Fill>
}

function Going({ one, fresh }: { one: Digest; fresh: boolean }) {
  const box = useBox(), t = useT(), { toast } = useToast(), { lang } = useHouse(), panels = useAll('panel'), card = box.one('card', one.card), zone = zoneOf(box), l = lang
  const now = box.source.reportNow
  const put = (part: Partial<Digest>) => box.patch('digest', one.id, { ...part, at: Date.now() })
  const which: Pickable[] = [...visibleReadyPages(box).map((page) => ({ id: `ready:${page.id}`, label: page.name[l] })), ...panels.map((each) => ({ id: `panel:${each.id}`, label: each.name })), ...(card ? [{ id: `card:${card.id}`, label: titleOf(box, card, l) }] : [])]
  const id = one.ready ? `ready:${one.ready}` : one.panel ? `panel:${one.panel}` : `card:${one.card}`, here = which.find((each) => each.id === id), day = one.onDay ?? 1
  const days: Pickable[] = one.every === 'week' ? Array.from({ length: 7 }, (_, n) => ({ id: String(n + 1), label: dateFormat(l, { weekday: 'long', timeZone: 'UTC' }).format(MONDAY + n * DAY) })) : [...Array.from({ length: 28 }, (_, n) => ({ id: String(n + 1), label: String(n + 1) })), { id: '31', label: t.last }]
  return (
    <li data-fresh={fresh || undefined} data-off={one.on ? undefined : ''} ref={fresh ? arrive : undefined}>
      <Mail aria-hidden="true" />
      <div>
        <p>
          {t.send}{' '}<Fill label={t.pick} said={here?.label ?? '…'} items={which} chosen={[id]} onPick={(next) => { const cut = next.indexOf(':'), of = next.slice(0, cut), key = next.slice(cut + 1); put({ ready: undefined, panel: undefined, card: undefined, [of]: key, name: which.find((each) => each.id === next)!.label }) }} />{' '}
          {t.every}{' '}<Fill label={t.how} said={t[one.every]} items={(['day', 'week', 'month'] as const).map((each) => ({ id: each, label: t[each] }))} chosen={[one.every]} onPick={(every) => put({ every: every as Digest['every'], onDay: every === 'day' ? undefined : 1 })} />{' '}
          {one.every === 'day' ? null : <>{one.every === 'week' ? t.on : t.onThe}{' '}<Fill label={t.whichDay} said={days.find((each) => each.id === String(day))?.label ?? day} items={days} chosen={[String(day)]} onPick={(next) => put({ onDay: Number(next) })} />{' '}</>}
          {t.at}{' '}<Fill label={t.hour} said={`${one.hour ?? SENT_AT}:00`} items={hours} chosen={[String(one.hour ?? SENT_AT)]} onPick={(next) => put({ hour: Number(next) })} />{' '}
          {t.to}{' '}<People ids={one.to} onChange={(ids) => put({ to: ids })} />{' '}
          {t.with}{' '}<Fill label={t.file} said={t[one.file]} items={[{ id: 'xlsx', label: t.xlsx }, { id: 'csv', label: t.csv }]} chosen={[one.file]} onPick={(file) => put({ file: file as Digest['file'] })} />
        </p>
        <small>{here || one.card ? (one.on ? t.next.replace('{when}', dateFormat(l, { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit', timeZone: zone }).format(nextOf(one, Date.now(), zone))) : t.off) : t.gone}{now && (here || one.card) ? <button type="button" onClick={() => { void now(one.id).then((mail) => { toast({ type: 'success', title: t.tried.replace('{to}', mail) }) }, (error: unknown) => { toast({ type: 'error', title: error instanceof Error ? error.message : String(error) }) }) }}>{t.tryIt}</button> : null}</small>
      </div>
      <Switch checked={one.on} onCheckedChange={(on) => put({ on })} hideLabel label={one.name} />
      <button type="button" className="ws-out" aria-label={`${t.drop}: ${one.name}`} onClick={() => box.drop('digest', one.id)}><Trash2 aria-hidden="true" /></button>
    </li>
  )
}

/** Figures most people want to hear of, each asked in the way that makes sense to watch. */
const LIKELY: { id: 'late' | 'sales' | 'orders' | 'wait' | 'waiting' | 'paid'; ask: Question }[] = [
  { id: 'late', ask: { of: 'money', figure: 'late' } }, { id: 'sales', ask: { of: 'orders', figure: 'total', only: { days: 7 } } }, { id: 'orders', ask: { of: 'orders', figure: 'many', only: { days: 7 } } },
  { id: 'paid', ask: { of: 'payments', figure: 'in', only: { days: 30 } } }, { id: 'waiting', ask: { of: 'customers', figure: 'waiting' } }, { id: 'wait', ask: { of: 'customers', figure: 'wait', only: { days: 7 } } },
]
const same = (a: Question, b: Question) => JSON.stringify(a) === JSON.stringify(b)

function Watched({ one, fresh }: { one: Alarm; fresh: boolean }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), cards = useAll('card'), lost = gone(box, one.ask), answer = useAnswer(one.ask, !lost)
  const put = (part: Partial<Alarm>) => box.patch('alarm', one.id, { ...part, crossed: false, firedAt: undefined, at: Date.now() })
  const all = [...LIKELY.map((each) => ({ id: each.id as string, ask: each.ask, label: t[each.id], card: undefined as string | undefined })), ...cards.filter((each) => !gone(box, each.ask)).map((each) => ({ id: each.id, ask: each.ask, label: `${titleOf(box, each, lang)}${overDays(each.ask, lang)}`, card: each.id }))].filter((each) => !refuseAsk(box, box.me, each.ask))
  const here = all.find((each) => (one.card ? each.id === one.card : same(each.ask, one.ask))), of = answer?.currencies.find((each) => each.currency === one.currency), value = of ? of.all : answer?.all ?? null, unit = of?.unit ?? answer?.unit
  return (
    <li data-fresh={fresh || undefined} data-off={one.on ? undefined : ''} ref={fresh ? arrive : undefined}>
      <Bell aria-hidden="true" />
      <div>
        <p>
          {t.tellWho}{' '}<People ids={one.to} onChange={(ids) => put({ to: ids })} />{' '}
          {t.when}{' '}<Fill label={t.figure} said={here?.label ?? one.name} items={all.map(({ id, label }) => ({ id, label }))} chosen={here ? [here.id] : []} onPick={(id) => { const next = all.find((each) => each.id === id)!, is = answerTo(box, next.ask); put({ name: next.label, ask: next.ask, card: next.card, currency: is?.unit.currency, bound: nice((is?.all ?? 0) * (one.way === 'over' ? 1.1 : 0.9)) || 1 }) }} />{' '}
          <Fill label={t.way} said={t[one.way]} items={(['over', 'under'] as const).map((each) => ({ id: each, label: t[each] }))} chosen={[one.way]} onPick={(way) => put({ way: way as Alarm['way'] })} />{' '}
          <Bound key={`${one.bound}`} value={one.bound} label={t.bound} onChange={(bound) => put({ bound })} />{one.currency ? ` ${one.currency}` : ''}{', '}
          <Fill label={t.place} said={one.mail ? t.mail : t.here} items={[{ id: '', label: t.here }, { id: 'mail', label: t.mail }]} chosen={[one.mail ? 'mail' : '']} onPick={(id) => put({ mail: !!id })} />
        </p>
        <small data-past={one.crossed || undefined}>{lost ? t.gone : !one.on ? t.off : value === null || !unit ? '' : (one.crossed ? t.past : t.now).replace('{now}', unit.say(value))}</small>
      </div>
      <Switch checked={one.on} onCheckedChange={(on) => put({ on })} hideLabel label={one.name} />
      <button type="button" className="ws-out" aria-label={`${t.drop}: ${one.name}`} onClick={() => box.drop('alarm', one.id)}><Trash2 aria-hidden="true" /></button>
    </li>
  )
}
/** It counts once it is written to its end: the 5 of 5,000 would ring at once. */
function Bound({ value, label, onChange }: { value: number; label: string; onChange: (value: number) => void }) {
  const { lang } = useHouse(), plain = value.toLocaleString(intlLocale(lang), { maximumFractionDigits: 2 }), [said, setSaid] = useState(plain)
  const done = () => { const next = readNumber(said, intlLocale(lang)); if (said.trim() && Number.isFinite(next) && next !== value) onChange(next); else setSaid(plain) }
  return <input inputMode="decimal" className="ws-fill ws-num-bound" aria-label={label} style={{ inlineSize: `calc(${Math.max(2, said.length)}ch + 24px)` }} value={said} onFocus={(event) => event.currentTarget.select()} onChange={(event) => setSaid(event.target.value)} onBlur={done} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} />
}
const arrive = (at: HTMLElement | null) => { at?.scrollIntoView({ block: 'center' }) }

export function SentPage({ id }: { id?: string }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), digests = [...useAll('digest')].sort((a, z) => a.id.localeCompare(z.id)), alarms = [...useAll('alarm')].sort((a, z) => a.id.localeCompare(z.id)), { now: sending } = useSending()
  const first = visibleReadyPages(box)[0], likely = LIKELY.find((one) => !refuseAsk(box, box.me, one.ask) && !alarms.some((each) => same(each.ask, one.ask))) ?? LIKELY[0]!
  const report = first ? () => sendIt(box, { ready: first.id }, readyPage(first.id)!.name[lang]) : undefined, watch = () => watchIt(box, likely.ask, t[likely.id])
  const deaf = !!sending && !sending.ways.find((one) => one.id === 'email')?.joined && (digests.length > 0 || alarms.some((one) => one.mail))
  return (
    <div className="ws-sheet ws-num-sent">
      <Head title={t.title} line={t.shut} />
      {deaf ? <p className="ws-num-deaf">{t.noMail} <a href={to('settings', 'ways')}>{t.join}</a></p> : null}
      <section>
        <header><h2>{t.reports}</h2>{digests.length && report ? <Button variant="outline" size="sm" onClick={report}><Plus aria-hidden="true" />{t.addReport}</Button> : null}</header>
        {digests.length ? <ul>{digests.map((one) => <Going key={one.id} one={one} fresh={one.id === id} />)}</ul> : <p className="ws-num-hush">{t.none}{report ? <Button variant="outline" size="sm" onClick={report}><Mail aria-hidden="true" />{t.addReport}</Button> : null}</p>}
      </section>
      <section>
        <header><h2>{t.tell}</h2>{alarms.length ? <Button variant="outline" size="sm" onClick={watch}><Plus aria-hidden="true" />{t.addTell}</Button> : null}</header>
        {alarms.length ? <ul>{alarms.map((one) => <Watched key={one.id} one={one} fresh={one.id === id} />)}</ul> : <p className="ws-num-hush">{t.noneTell}<Button variant="outline" size="sm" onClick={watch}><Bell aria-hidden="true" />{t.addTell}</Button></p>}
      </section>
    </div>
  )
}
