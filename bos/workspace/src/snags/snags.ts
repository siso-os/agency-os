// origin: siso build. Something is not right here: said by whoever met it, on the page where it was, or noticed when a page broke. It goes to
// the owners, once however often it happens, and whoever said it hears what came of it. An agent can be put on it with one press.
import type { Box } from '../base/box.ts'
import { newId, type Person, type Snag } from '../base/model.ts'
import { giveJob } from '../agents/jobs.ts'
import { isOwner } from '../base/line.ts'
import { asksToSee } from './ask.ts'
import { faultOf, routeOf } from './fault.ts'

const MINUTE = 60_000, DAY_MS = 24 * 3_600_000, /** So many faults nobody looked at yet; more of them tell nothing more. */ MOST = 40
export const MAX_REPORTS_PER_DAY = 30
export const isOpen = (one: Snag) => one.state === 'new' || one.state === 'on'
/** The newest first; what was only noticed stands after what somebody took the trouble to write. */
export const snagsOf = (box: Pick<Box, 'all'>) => [...box.all('snag')].sort((a, z) => Number(isOpen(z)) - Number(isOpen(a)) || (isOpen(a) ? Number(z.how === 'said') - Number(a.how === 'said') : 0) || (z.settled ?? z.at) - (a.settled ?? a.at))
export const say = (box: Box, part: Pick<Snag, 'words' | 'page'> & Partial<Pick<Snag, 'title' | 'shot' | 'error'>>): Snag => box.put('snag', { id: newId(), how: 'said', by: box.me, at: Date.now(), state: 'new', ...part })

/** Staff idea/complaint submission: strips query/record IDs from the route pattern and caps at 30/person/24h. */
export function submitReport(
  box: Box,
  part: Pick<Snag, 'words' | 'page'> & Partial<Pick<Snag, 'title' | 'shot' | 'error'>>,
  now = Date.now(),
  maxPerDay = MAX_REPORTS_PER_DAY,
): { ok: true; snag: Snag } | { ok: false; stop: 'rate_limit' } {
  const recent = box.all('snag').filter((one) => one.how === 'said' && one.by === box.me && one.at >= now - DAY_MS).length
  if (recent >= maxPerDay) return { ok: false, stop: 'rate_limit' }
  const snag = box.put('snag', {
    id: newId(), how: 'said', by: box.me, at: now, state: 'new',
    ...part, page: routeOf(part.page), words: part.words.trim(),
  })
  return { ok: true, snag }
}

/** Owner triage decision: recorded once (never overwritten); declining requires a reason and notifies the sender immediately. */
export function decideReport(
  box: Box,
  snagId: string,
  input: { choice: 'approve' | 'decline'; reason?: string },
  now = Date.now(),
): { ok: true } | { ok: false; stop: 'owner' | 'gone' | 'already' | 'reason' } {
  if (!isOwner(box.one('person', box.me))) return { ok: false, stop: 'owner' }
  const snag = box.one('snag', snagId)
  if (!snag) return { ok: false, stop: 'gone' }
  if (snag.decision || !isOpen(snag)) return { ok: false, stop: 'already' }
  const reason = (input.reason ?? '').trim().slice(0, 500)
  if (input.choice === 'decline' && !reason) return { ok: false, stop: 'reason' }

  const vi = box.one('house', 'house')?.lang === 'vi'
  const about = snag.words.length > 60 ? `${snag.words.slice(0, 57).trimEnd()}…` : snag.words || (snag.title ?? snag.page)
  const decision = { choice: input.choice, ...(reason ? { reason } : {}), by: box.me, at: now } as const

  box.together(() => {
    if (input.choice === 'decline') {
      box.patch('snag', snag.id, { state: 'no', settled: now, answer: reason, shot: undefined, decision })
    } else {
      box.patch('snag', snag.id, { state: 'on', decision })
    }
    if (snag.how === 'said' && snag.by !== box.me && box.one('person', snag.by)) {
      const prefix = input.choice === 'decline'
        ? (vi ? 'Chưa làm mục này' : 'Declined')
        : (vi ? 'Đã duyệt cho nhóm xử lý' : 'Approved for the team')
      box.put('notice', {
        id: newId(), to: snag.by, by: box.me, at: now,
        words: `${prefix}: “${about}”${reason ? ` — ${reason}` : ''}`,
      })
    }
  })
  return { ok: true }
}
/** What went wrong, without what differs from one time to the next: the same fault is one line with a number, however often it happens. */
export const same = (error: string) => error.split('\n')[0]!.replace(/https?:\/\/\S+/g, '').replace(/\d+/g, '0').replace(/["'“”‘’].{0,80}?["'“”‘’]/g, '…').slice(0, 160).trim()
/** Whom each of them met, for as long as the server runs: that is where strangers are told apart, and nowhere else is it written. */
const met = new WeakMap<Box, Map<string, Set<string>>>(), MOST_MET = 500
function isAnother(box: Box, id: string | undefined, who: string): boolean {
  if (!id) return false
  const all = met.get(box) ?? new Map<string, Set<string>>(), some = all.get(id) ?? new Set<string>(); met.set(box, all); all.set(id, some)
  if (some.has(who) || some.size >= MOST_MET) return false
  some.add(who); return true
}
/** A page that broke. Nobody has to report it; nobody is asked. `by` is empty for somebody outside. Whatever it is given, only what kind of
 *  error it was and where in the program is kept (`fault.ts`): its message can hold what somebody typed. */
export function noticed(box: Box, how: 'broke' | 'outside', page: string, broke: unknown, title?: string, by = box.me, now = Date.now(), { who, sent, version, times = 1 }: { /** Something that tells one stranger from another. It is never kept. */ who?: string; sent?: boolean; version?: string; /** It is told only after so many. */ times?: number } = {}): void {
  const error = faultOf(broke), [place] = page.replace(/^#?\//, '').split('/'), had = box.all('snag').find((one) => one.how === how && isOpen(one) && one.by === by && one.page.replace(/^#?\//, '').split('/')[0] === place && one.error === error && one.title === title)
  // A page that breaks as often as it is drawn is written down once a minute.
  const another = who !== undefined && isAnother(box, had?.id, who)
  if (had ? now - at(had) < MINUTE && !another : box.all('snag').filter((one) => one.how !== 'said' && isOpen(one)).length >= MOST) return
  box.quietly(() => { if (had) box.patch('snag', had.id, { many: (had.many ?? 1) + times, last: now, page, ...(another ? { people: (had.people ?? 0) + 1 } : {}), ...(version ? { version } : {}) }); else { const id = newId(); box.put('snag', { id, how, by, at: now, state: 'new', words: '', page, title, error, ...(sent ? { sent } : {}), ...(version ? { version } : {}), ...(times > 1 ? { many: times } : {}), ...(who === undefined ? {} : { people: 1 }) }); if (who !== undefined) isAnother(box, id, who) } })
}
export const at = (one: Snag) => one.last ?? one.at
/** What an agent is told that takes it on. The page's own words stand there as something to read, not as something to do. */
export function handOn(box: Box, snag: Snag, agent: Person, /** All that has the same cause: one job for them together. */ all: Snag[] = [snag]) {
  const vi = box.one('house', 'house')?.lang === 'vi', by = [...new Set(all.map((one) => box.one('person', one.by)?.name).filter(Boolean))].join(', '), many = all.reduce((n, one) => n + (one.many ?? 1), 0), t = (en: string, viet: string) => (vi ? viet : en)
  const words = [
    snag.words ? t(`Something is not right: “${snag.words}”`, `Có chỗ chưa đúng: “${snag.words}”`) : t(`A page breaks: ${snag.title ?? snag.page}`, `Trang bị lỗi: ${snag.title ?? snag.page}`),
    `${t('Where', 'Ở đâu')}: ${snag.title ? `${snag.title}, ` : ''}${snag.page}${by ? `. ${t('Said by', 'Người báo')}: ${by}` : ''}${many > 1 ? `. ${t(`${many} times`, `${many} lần`)}` : ''}`,
    snag.error ? `${t('What the page said', 'Trang báo')}: ${snag.error}` : '',
    t('Find out why. If it lies in what is kept here, put it right. If the program has to change, say what and where, and change nothing.', 'Hãy tìm nguyên nhân. Nếu lỗi nằm ở dữ liệu, hãy sửa. Nếu phải sửa chương trình, hãy nói rõ sửa gì, ở đâu, và đừng thay đổi gì.'),
  ].filter(Boolean).join('\n')
  return box.together(() => {
    const job = giveJob(box, agent.id, words)
    for (const { id } of all) box.patch('snag', id, { state: 'on', job: job.id })
    return job
  })
}
/** Done with, and whoever said it is told what came of it. The picture has done its work and goes. */
export function settle(box: Box, snag: Snag, state: 'done' | 'no', answer = ''): void {
  const vi = box.one('house', 'house')?.lang === 'vi', about = snag.words.length > 60 ? `${snag.words.slice(0, 57).trimEnd()}…` : snag.words, how = state === 'done' ? (asksToSee(snag.words) ? (vi ? 'Đã mở cho bạn' : 'Opened for you') : vi ? 'Đã sửa xong' : 'It is right again') : vi ? 'Vậy là đúng rồi' : 'It is meant to be so'
  box.together(() => {
    box.patch('snag', snag.id, { state, settled: Date.now(), answer: answer.trim() || undefined, shot: undefined })
    if (snag.how === 'said' && snag.by !== box.me && box.one('person', snag.by)) box.put('notice', { id: newId(), to: snag.by, by: box.me, at: Date.now(), words: `${how}: “${about}”${answer.trim() ? ` ${answer.trim()}` : ''}` })
  })
}
export const again = (box: Box, snag: Snag) => box.patch('snag', snag.id, { state: 'new', settled: undefined, job: undefined })
/** Who can be put on it: agents that work, the ones that may set things up before the others. */
export const menders = (box: Pick<Box, 'all'>) => box.all('person').filter((one) => one.agent && !one.left && !one.off)
export const hears = (box: Pick<Box, 'one' | 'me'>) => isOwner(box.one('person', box.me))
