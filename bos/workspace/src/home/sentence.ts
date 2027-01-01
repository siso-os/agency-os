// origin: siso build. The one thing to do now, in a whole sentence, and why it stands first. The modules say what they ask in a few words for a row of a
// list; here the same is said the way one colleague tells it another. Pure.
import { byWhen, daysLate, isWholeDay } from '../base/by-when.ts'
import { lastOf } from '../base/need.ts'
import { clock, dayStart } from '../base/words.ts'
import { called, namesThem } from '../base/called.ts'
import type { Box } from '../base/box.ts'
import type { Need } from '../needs.ts'
import { lineOf } from './heaps.ts'

type Lang = 'en' | 'vi'
const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR
const stop = (words: string) => (/[.?!…]$/.test(words.trim()) ? words.trim() : `${words.trim()}.`)
const first = (box: Box, id: string | undefined, lang: Lang) => (id && id !== box.me ? called(box.one('person', id), lang) || undefined : undefined)
/** "3 days", "2 hours": how long something has waited, in the largest whole unit. */
export function long(ms: number, lang: Lang): string {
  const [n, one, many, vi] = ms >= DAY ? [ms / DAY, 'day', 'days', 'ngày'] as const : ms >= HOUR ? [ms / HOUR, 'hour', 'hours', 'giờ'] as const : [Math.max(1, ms / MINUTE), 'minute', 'minutes', 'phút'] as const, whole = Math.floor(n)
  return lang === 'vi' ? `${whole} ${vi}` : `${whole} ${whole === 1 ? one : many}`
}
/** What it says. A module that needs another turn of words gets its line here. */
export function sentenceOf(box: Box, one: Need, lang: Lang): string {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en), by = one.by && one.by !== box.me ? box.one('person', one.by) : undefined, who = called(by, lang) || undefined
  // Home already sets the amount below this sentence. Use the same split as the compact row.
  const { words: title, line } = lineOf(box, one)
  if (one.task) return one.rank === 'late' ? t(`“${title}” is not done yet.`, `“${title}” vẫn chưa xong.`) : t(`“${title}” is for today.`, `“${title}” cần làm hôm nay.`)
  if (one.of === 'checks' && !who) return t(`Go through “${title}”.`, `Làm “${title}”.`)
  if (one.of === 'docs') return one.id.startsWith('look ') ? t(`“${title}” has to be looked at again.`, `“${title}” cần được xem lại.`) : t(`Read “${title}”.`, `Đọc “${title}”.`)
  if (one.of === 'posts') return one.id.startsWith('held ') ? t(`“${title}” does not go out: its price has changed.`, `“${title}” chưa được đăng vì giá đã đổi.`) : t(`${who ?? 'Somebody'} wants to post “${title}”.`, `${who ?? 'Có người'} muốn đăng “${title}”.`)
  if (one.of === 'words') return t(`The words for ${title} wait for your yes.`, `Mô tả của ${title} chờ bạn duyệt.`)
  // Their name stands in it already, or nobody asks.
  if (!by || !who || namesThem(title, by, lang)) return stop(title)
  if (one.of === 'time') return box.one('leave', one.id) ? t(`${who} asks for days off${line ? `: ${stop(line)}` : '.'}`, `${who} xin nghỉ${line ? `: ${stop(line)}` : '.'}`) : t(`${who} has sent you a week of work.`, `${who} đã gửi một tuần làm việc.`)
  if (one.of === 'calendar') return t(`${who} invited you to “${title}”${line ? `. ${stop(line)}` : '.'}`, `${who} đã mời bạn tham gia “${title}”${line ? `. ${stop(line)}` : '.'}`)
  if (one.of === 'snags') return t(`${who} says something is not right: “${title}”.`, `${who} báo có chỗ chưa đúng: “${title}”.`)
  if (one.of === 'quests') return box.one('treat', one.id) ? t(`${who} would like “${title}”.`, `${who} muốn đổi lấy “${title}”.`) : t(`${who} shows you what they did: “${title}”.`, `${who} gửi bạn xem: “${title}”.`)
  if (/\?$/.test(title)) return t(`${who} asks: ${title}`, `${who} hỏi: ${title}`)
  return t(`${who} needs your word: ${stop(title)}`, `${who} đang chờ bạn duyệt: ${stop(title)}`)
}
/** Why it stands first, from what is known of it and of the one after it. Nothing, where all that could be said would be a guess. */
export function whyFirst(box: Box, one: Need, next: Need | undefined, lang: Lang, now = Date.now()): string {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en), who = first(box, one.by, lang), waited = Number.isFinite(one.at) && one.at > 0 ? now - one.at : NaN, known = waited >= MINUTE
  if (one.rank === 'harm') return t('It is about a person, so it comes before everything else.', 'Việc này liên quan đến một người, nên đứng trước mọi việc khác.')
  if (one.rank === 'loss') return stop(one.line ?? t('All of it can be lost.', 'Có thể mất hết.'))
  if (one.unless || (one.rank === 'money' && one.unless === '')) return one.unless
  if (one.rank === 'money') return t('It costs money for as long as it stands still.', 'Để càng lâu càng mất tiền.')
  if (one.rank === 'answer') {
    const last = lastOf(one, now, box.me)
    if (last !== undefined) return daysLate(last, now) ? t(`It is ${byWhen(last, now, lang)}.`, `Đã ${byWhen(last, now, lang)}.`) : isWholeDay(last) ? t('It has to be answered today.', 'Cần trả lời trong hôm nay.') : t(`It has to be answered by ${clock(last)}.`, `Cần trả lời trước ${clock(last)}.`)
    if (!known) return t(`${who ?? 'Somebody'} is waiting for your answer.`, `${who ?? 'Có người'} đang chờ bạn trả lời.`)
    const time = long(waited, lang), longest = next?.rank === 'answer' ? t(', longer than anybody else', ', lâu hơn mọi người khác') : ''
    return who ? t(`${who} has waited ${time}${longest}.`, `${who} đã chờ ${time}${longest}.`) : t(`It has waited ${time}${longest}.`, `Đã chờ ${time}${longest}.`)
  }
  if (one.rank === 'late') { const days = Math.round((dayStart(now) - dayStart(one.until ?? one.at)) / DAY); return days > 0 ? t(`It is ${long(days * DAY, lang)} late.`, `Đã trễ ${long(days * DAY, lang)}.`) : t('It should be done by now.', 'Đáng lẽ đã xong rồi.') }
  return t('Nobody is held up by it, and nothing else is more pressing.', 'Không ai phải chờ việc này, và không có gì gấp hơn.')
}
