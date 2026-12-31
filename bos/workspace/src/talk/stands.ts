// origin: siso build. How something carried in a message stands now, in one word, so that the message can say what became of it since.
import type { Box } from '../base/box.ts'
import { claimSays, visitSays } from '../after/far.ts'
import type { Bill, ClaimState, Deed, ErrandState, Job, Lang, Message, Tone } from '../base/model.ts'
import { doneIn } from '../checks/rounds.ts'
import { optionOf, doneOf } from '../fields/values.ts'

type On = NonNullable<Message['carries']>
const PLACE = { docs: 'doc', tables: 'row', calendar: 'day', money: 'bill', checks: 'round', agents: 'job', numbers: 'card', screens: 'screen' } as const
const VIEWS = ['month', 'week', 'day', 'people', 'list', 'new', 'find']
/** "#/money/b7" somewhere in the words. */
export function carriedIn(words: string): On | undefined {
  const after = /#\/after\/(claim|visit)\/([^/\s.,!?;:)]+)/.exec(words); if (after) return { of: after[1] === 'claim' ? 'claim' : 'errand', id: after[2]! }
  const met = /#\/(docs|tables|calendar|money|checks|agents|numbers|screens)\/([^/\s]+)(?:\/(?:row\/)?([^/\s]+))?/.exec(words); if (!met) return
  const of = PLACE[met[1] as keyof typeof PLACE], [first, second] = [met[2]!, met[3]].map((one) => one?.replace(/[.,!?;:)]+$/, ''))
  if (of === 'row') return second ? { of, id: second } : undefined
  if (of === 'card') return first === 'card' && second ? { of, id: second } : undefined
  if (of === 'round') return second ? { of, id: `${first}.${second}` } : undefined
  return of === 'day' && VIEWS.includes(first!) ? undefined : { of, id: first! }
}
const BILL: Record<Bill['state'], [en: string, vi: string, tone: Tone]> = { draft: ['Draft', 'Nháp', 'neutral'], sent: ['Sent', 'Đã gửi', 'info'], paid: ['Paid', 'Đã trả', 'ok'], void: ['Cancelled', 'Đã huỷ', 'neutral'] }
const JOB: Record<Job['state'], [en: string, vi: string, tone: Tone]> = { waiting: ['About to start', 'Sắp bắt đầu', 'neutral'], running: ['Working on it', 'Đang làm', 'action'], asks: ['Needs a yes', 'Cần đồng ý', 'warn'], done: ['Done', 'Đã xong', 'ok'], stopped: ['Stopped', 'Đã dừng', 'neutral'] }
const DEED: Record<Deed['state'], [en: string, vi: string, tone: Tone]> = { asks: ['Needs a yes', 'Cần đồng ý', 'warn'], done: ['Done', 'Đã xong', 'ok'], no: ['Not done', 'Không làm', 'neutral'], back: ['Taken back', 'Đã hoàn tác', 'neutral'] }
export interface Stand { key: string; /** When it came to stand so. */ at: number }
export function stands(box: Pick<Box, 'one'>, on: On): Stand | undefined {
  if (on.of === 'row') { const row = box.one('row', on.id), table = row && box.one('table', row.table), field = table && (doneOf(table)?.field ?? table.fields.find((one) => one.type === 'choice')); return field && row?.values[field.id] ? { key: String(row.values[field.id]), at: row.at } : undefined }
  if (on.of === 'bill') { const one = box.one('bill', on.id); return one && { key: one.way === 'out' && one.state === 'sent' ? (one.yes ? 'agreed' : 'open') : one.state, at: one.yes?.at ?? one.at } }
  if (on.of === 'job') { const one = box.one('job', on.id); return one && { key: one.state, at: one.at } }
  if (on.of === 'deed') { const one = box.one('deed', on.id); return one && { key: one.state, at: one.said?.at ?? one.at } }
  if (on.of === 'claim' || on.of === 'errand') { const one = box.one(on.of, on.id); return one && { key: one.state, at: ('trail' in one ? one.trail : one.steps).at(-1)?.at ?? one.at } }
  if (on.of === 'round') { const one = box.one('round', on.id); return one && { key: `${doneIn(one)}/${one.steps.length}`, at: one.done ?? one.at } }
}
export function called(box: Pick<Box, 'one'>, on: On, key: string, lang: Lang): { label: string; tone: Tone } | undefined {
  const pick = (from?: readonly [string, string, Tone]) => from && { label: from[lang === 'vi' ? 1 : 0], tone: from[2] }
  if (on.of === 'row') { const row = box.one('row', on.id), table = row && box.one('table', row.table), option = table?.fields.filter((one) => one.type === 'choice').map((field) => optionOf(field, key)).find(Boolean); return option && { label: option.label, tone: option.tone } }
  if (on.of === 'bill') return pick(key === 'open' ? ['To agree', 'Chờ duyệt', 'warn'] : key === 'agreed' ? ['Agreed', 'Đã duyệt', 'info'] : BILL[key as Bill['state']])
  if (on.of === 'job') return pick(JOB[key as Job['state']])
  if (on.of === 'deed') return pick(DEED[key as Deed['state']])
  if (on.of === 'claim') return claimSays(lang, key as ClaimState)
  if (on.of === 'errand') return visitSays(lang, key as ErrandState)
  if (on.of === 'round') { const [done, all] = key.split('/'); return { label: key, tone: done === all ? 'ok' : 'neutral' } }
}
