// origin: siso build. Reports that go out by themselves, and figures that speak up when they cross a line. Nobody is sent a figure they could
// not look up themselves: what each person may see is asked again just before every mail.
import type { Box } from '../base/box.ts'
import { newId, type Card, type Digest, type Lang } from '../base/model.ts'
import { dayIn, HOUR, zoneOf } from '../calendar/times.ts'
import { beginOf, fully } from './days.ts'
import { answerTo, moveOf, refuseAsk, standsNow, tagOf, withFilter, type Answer } from './facts.ts'
import { asFile, bytesToBase64, multiReportCsv, reportXlsx, safeFileName } from './export.ts'
import { span, titleOf } from './names.ts'
import { readyCards, readyPage } from './ready.ts'
import { dueFor } from './when.ts'

const T = (lang: Lang, en: string, vi: string) => (lang === 'vi' ? vi : en)

export interface OutMail { once: string; to: string; head: string; words: string; files?: { name: string; content: string; type?: string }[]; kind: string; about: string; by: string }

function cardsFor(box: Box, digest: Digest, lang: Lang): Card[] {
  if (digest.ready) { const page = readyPage(digest.ready); return page ? readyCards(page, lang) : [] }
  if (digest.card) { const one = box.one('card', digest.card); return one ? [one] : [] }
  return digest.panel ? box.all('card').filter((one) => one.panel === digest.panel).sort((a, z) => a.order - z.order) : []
}

/** One card as a reader of plain mail needs it: what it is, over which days, whether that is more than before, and who or what made most of it. */
function cardLines(box: Box, card: Card, answer: Answer, lang: Lang, now: number): string {
  const l = lang === 'vi' ? 1 : 0, { ask } = card, none = T(lang, 'nothing yet', 'chưa có gì'), several = answer.currencies.length > 1
  const over = answer.stands ? '' : ask.only?.days ? span('day', ask.only.days, l) : ask.step ? span(ask.step, answer.dots.length || 1, l) : ''
  const all = several ? answer.currencies.map((one) => (one.all === null ? none : one.unit.say(one.all))).join(' + ') : answer.all === null ? none : answer.unit.say(answer.all)
  const out = [`${titleOf(box, card, lang)}${over ? `, ${over}` : ''}: ${all}`]
  const move = answer.stands || several ? null : moveOf(box, ask, now, ask.compare === 'year')
  if (move && move.now !== null && move.was) {
    const part = Math.round(((move.now - move.was) / Math.abs(move.was)) * 100), days = ask.only?.days ?? (move.step === 'day' ? 7 : 0)
    const here = days ? span('day', days, l) : fully(move.key, move.step), was = ask.compare === 'year' ? T(lang, 'the same days a year ago', 'cùng kỳ năm trước') : days ? T(lang, `the ${days} days before`, `${days} ngày trước đó`) : T(lang, `the ${move.step} before`, move.step === 'week' ? 'tuần trước đó' : 'tháng trước đó')
    out.push(`  ${here[0]!.toUpperCase()}${here.slice(1)}: ${answer.unit.say(move.now)}, ${part === 0 ? T(lang, `the same as ${was}`, `bằng ${was}`) : T(lang, `${Math.abs(part)}% ${part > 0 ? 'more' : 'less'} than ${was}`, `${part > 0 ? 'tăng' : 'giảm'} ${Math.abs(part)}% so với ${was}`)}`)
  }
  // The largest first, also where a drawing keeps people in the order of the team.
  const parts = [...answer.dots].sort((a, z) => (z.value ?? -Infinity) - (a.value ?? -Infinity))
  if (!ask.step && parts.length > 1 && !several) out.push(...parts.slice(0, 5).map((one) => `  ${one.label || T(lang, 'Nobody named', 'Chưa ghi')}: ${one.value === null ? none : answer.unit.say(one.value)}`), ...(parts.length > 5 ? [`  ${T(lang, `and ${parts.length - 5} more in the file`, `và ${parts.length - 5} mục nữa trong tệp`)}`] : []))
  return out.join('\n')
}

/** One person's mail, out of what they see themselves (`theirs`) and what the whole business says they may see (`live`). Nothing, when there is not one figure for them. */
export function mailFor(theirs: Box, digest: Digest, who: string, now = Date.now(), live: Pick<Box, 'one' | 'all'> = theirs, day = dayIn(now, zoneOf(theirs))): { head: string; words: string; files: { name: string; content: string; type: string }[]; shown: number } | null {
  const person = live.one('person', who)
  if (!person || person.left || person.agent || !person.email) return null
  const house = theirs.one('house', 'house'), lang = house?.lang ?? 'en', zone = zoneOf(theirs)
  // Whole days only: Monday's mail is about the week that is over, and says the same whether it is read at eight or at noon.
  const over = beginOf(day, zone) - 1, shown: { card: Card; title: string; answer: Answer }[] = []
  for (const one of cardsFor(theirs, digest, lang)) {
    const ask = withFilter(one.ask, digest.filter), card = { ...one, ask }
    if (refuseAsk(live, who, ask) || refuseAsk(theirs, who, ask)) continue
    const answer = answerTo(theirs, ask, standsNow(ask) ? now : over)
    if (answer) shown.push({ card, title: titleOf(theirs, card, lang), answer })
  }
  if (!shown.length) return null
  const until = fully(dayIn(over, zone), 'day'), file = digest.file === 'xlsx' ? { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', content: bytesToBase64(reportXlsx(shown, lang, now)) } : { type: 'text/csv', content: bytesToBase64(new TextEncoder().encode(asFile(multiReportCsv(shown, lang)))) }
  return {
    head: `${digest.name}, ${until}`,
    words: [`${digest.name}${house?.name ? `, ${house.name}` : ''}`, T(lang, `Up to and with ${until}. All of it is in the file.`, `Tính đến hết ${until}. Đầy đủ trong tệp đính kèm.`), '', ...shown.map(({ card, answer }) => `${cardLines(theirs, card, answer, lang, standsNow(card.ask) ? now : over)}\n`)].join('\n').trimEnd(),
    files: [{ name: safeFileName(`${digest.name}-${day}`, digest.file), ...file }],
    shown: shown.length,
  }
}

export interface Reporting {
  now?: number
  /** The business as one person sees it. */
  viewOf: (who: string) => Box | null
  enqueue: (mail: OutMail) => Promise<unknown> | unknown
  /** Mail is joined and may go now. Until then a report waits: it is not lost. */
  goes?: boolean
  /** How each alarm's figures stood when they were last looked at, so that one is worked out again only when something under it moved. */
  looked?: Map<string, string>
}

export async function runDigests(box: Box, { now = Date.now(), viewOf, enqueue, goes = true }: Reporting): Promise<number> {
  if (!goes) return 0
  let sent = 0
  for (const digest of box.all('digest')) {
    const day = dueFor(digest, now, zoneOf(box))
    if (!day) continue
    for (const who of digest.to) {
      const theirs = viewOf(who), built = theirs && mailFor(theirs, digest, who, now, box, day)
      if (!built) continue
      await enqueue({ once: `digest.${digest.id}.${day}.${who}`, to: box.one('person', who)!.email!, head: built.head, words: built.words, files: built.files, kind: 'report', about: digest.id, by: digest.by })
      sent += 1
    }
    box.patch('digest', digest.id, { last: day })
  }
  return sent
}

/** A figure that dances about its line does not ring all day. */
const CALM = 6 * HOUR
const figureIn = (answer: Answer, currency?: string) => { const of = currency ? answer.currencies.find((one) => one.currency === currency) : undefined; return of ? { value: of.all, unit: of.unit } : { value: currency && answer.currencies.length ? null : answer.all, unit: answer.unit } }

/** Each figure that is over or under its line, told once until it was back on the good side. */
export async function checkAlarms(box: Box, { now = Date.now(), viewOf, enqueue, looked }: Reporting): Promise<number> {
  const lang = box.one('house', 'house')?.lang ?? 'en'
  let told = 0
  for (const alarm of box.all('alarm')) {
    if (!alarm.on) continue
    const tag = `${alarm.at} ${tagOf(box, alarm.ask, now)}`
    if (looked?.get(alarm.id) === tag) continue
    looked?.set(alarm.id, tag)
    // Whoever made it may have left, or may no longer see this: then the first of those it tells who does.
    const seen = (who: string) => { const theirs = refuseAsk(box, who, alarm.ask) ? null : viewOf(who), answer = theirs && answerTo(theirs, alarm.ask, now); return answer ? figureIn(answer, alarm.currency) : null }
    const judge = [alarm.by, ...alarm.to].map(seen).find((one) => one !== null)
    if (!judge || judge.value === null) continue
    const { value, unit } = judge, past = alarm.way === 'over' ? value > alarm.bound : value < alarm.bound
    if (!past) { if (alarm.crossed) box.patch('alarm', alarm.id, { crossed: false }); continue }
    if (alarm.crossed) continue
    if (alarm.firedAt && now - alarm.firedAt < CALM) { looked?.delete(alarm.id); continue }
    const line = alarm.way === 'over' ? T(lang, 'over', 'trên') : T(lang, 'under', 'dưới'), words = `${alarm.name}: ${unit.say(value)}, ${line} ${unit.say(alarm.bound)}`
    // It speaks of the whole, so it is only for those who see the whole.
    const whom = alarm.to.flatMap((id) => { const person = box.one('person', id); return person && !person.left && seen(id)?.value === value ? [person] : [] })
    for (const { id, email } of alarm.mail ? whom : []) if (email) await enqueue({ once: `alarm.${alarm.id}.${alarm.firedAt ?? 0}.${id}`, to: email, head: words, words, kind: 'alarm', about: alarm.id, by: alarm.by })
    box.together(() => {
      for (const { id } of whom) box.put('notice', { id: newId(), to: id, by: alarm.by, at: now, words, on: { of: 'alarm', id: alarm.id } })
      box.patch('alarm', alarm.id, { crossed: true, firedAt: now, firedValue: value })
    })
    told += 1
  }
  return told
}

export const runReports = async (box: Box, how: Reporting): Promise<number> => (await runDigests(box, how)) + (await checkAlarms(box, how))
