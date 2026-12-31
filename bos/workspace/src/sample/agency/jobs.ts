// origin: siso build. A morning of work for the agents of the made-up agency: some of it goes, one has no money left for it, some is done and shows
// it, one only says so. And one agent whose record is good enough for the next step, and one that stepped back.
import { minorDigits } from '@siso-blocks/bos'
import { dayKey } from '../../fields/values.ts'
import type { Change, Deed, Held, Job, Person, Row } from '../../base/model.ts'
import type { Agency } from './open.ts'

type Work = [id: string, agent: string, by: string, ago: number, state: Job['state'], cost: number, en: string, vi: string, steps: [en: string, vi: string][], at: number, said: [en: string, vi: string] | undefined, more?: Partial<Job>]
const MINUTE = 60_000
const WORK: Work[] = [
  ['captions', 'reel', 'clara', 14, 'running', 60, 'Captions for the three clips of last night', 'Viết lời cho ba clip tối qua', [['Listen to the clips', 'Nghe các clip'], ['Write the captions', 'Viết lời'], ['Lay them in the calendar', 'Xếp vào lịch']], 1, ['The first one is written.', 'Đã viết xong clip đầu.'], { most: 250, kept: 190, read: ['row/ag-task-6', 'person/clara'] }],
  ['sheet', 'cue', 'june', 6, 'running', 35, 'Run sheet for the evening show', 'Kịch bản cho buổi diễn tối', [['Read last week’s sheet', 'Đọc kịch bản tuần trước'], ['Ask who is on', 'Hỏi ai có mặt'], ['Write it down', 'Viết ra']], 1, undefined, { kept: 365, read: ['row/ag-task-1', 'row/ag-task-2'] }],
  ['spring', 'scout', 'viktor', 48, 'running', 420, 'Ten people for the spring brand', 'Tìm mười người cho nhãn hàng mùa xuân', [['Read what the brand asks for', 'Đọc yêu cầu của nhãn hàng'], ['Look for people', 'Tìm người'], ['Say why each fits', 'Nói vì sao hợp'], ['Hand the list in', 'Nộp danh sách']], 2, ['Seven found so far.', 'Đã tìm được bảy người.'], { most: 900, kept: 480, read: ['row/ag-task-3', 'person/viktor', 'row/ag-task-5'] }],
  ['welcome', 'echo', 'rosa', 3, 'waiting', 0, 'Draft a welcome for the new artists', 'Soạn lời chào cho nghệ sĩ mới', [], 0, undefined],
  ['payouts', 'penny', 'bruno', 25, 'asks', 0, 'Go over the payouts of the month', 'Xem lại các khoản chi trả trong tháng', [], 0, undefined, { ask: { words: '', money: { of: 'agent', needs: 900, left: 340 } } }],
  ['dates', 'scout', 'viktor', 130, 'done', 210, 'Put the spring brand’s dates in the list', 'Ghi ngày của nhãn hàng mùa xuân vào danh sách', [['Read the mail', 'Đọc thư'], ['Move the days', 'Đổi ngày']], 2, ['Both days are in the list now.', 'Đã ghi cả hai ngày vào danh sách.'], { read: ['row/ag-task-3'] }],
  ['quiet', 'echo', 'rosa', 190, 'done', 90, 'Which talks have waited longest?', 'Cuộc trò chuyện nào chờ lâu nhất?', [], 0, ['Three have waited more than an hour. The oldest is about a lost password.', 'Có ba cuộc chờ hơn một giờ. Cũ nhất là về quên mật khẩu.']],
  ['clips', 'reel', 'clara', 260, 'done', 640, 'Cut two short clips from the Friday show', 'Cắt hai clip ngắn từ buổi diễn thứ Sáu', [['Watch the show', 'Xem buổi diễn'], ['Cut', 'Cắt']], 2, ['Both are cut.', 'Đã cắt xong cả hai.'], { needs: 'file', most: 600 }],
  ['bills', 'penny', 'bruno', 1500, 'done', 3560, 'Check last month’s bills one by one', 'Kiểm tra từng hoá đơn tháng trước', [['Read the bills', 'Đọc hoá đơn'], ['Compare', 'So sánh']], 2, ['All of them add up, but one: it stands there twice.', 'Tất cả đều khớp, trừ một hoá đơn bị ghi hai lần.'], { needs: 'person' }],
]

export function jobsOf({ t, now, held, currency }: Agency): Held {
  const id = (name: string) => `ag-job-${name}`, month = dayKey(now).slice(0, 7), rows = (held.row ?? []).filter((one) => one.id.startsWith('ag-task-')), digits = minorDigits(currency), scale = 10 ** digits, sum = (cents: number) => new Intl.NumberFormat(t('en-GB', 'vi-VN'), { style: 'currency', currency, maximumFractionDigits: digits && cents % scale ? digits : 0 }).format(cents / scale)
  const name = (who: string) => held.person?.find((one) => one.id === who)?.name ?? who
  const job = WORK.map(([own, agent, by, ago, state, cost, en, vi, steps, at, said, more = {}]): Job => {
    const began = now - ago * MINUTE, title = t(en, vi), { ask } = more
    return { id: id(own), agent, by, title, state, cost, at: state === 'done' ? began + Math.min(ago - 1, 20) * MINUTE : began, steps: steps.map(([a, z], n) => ({ id: `${own}-${n}`, words: t(a, z), state: n < at ? 'done' : n === at && state === 'running' ? 'now' : 'todo' })), lines: [{ id: `${own}-a`, by, at: began, words: title }, ...(said ? [{ id: `${own}-b`, by: agent, at: began + Math.min(ago - 1, 20) * MINUTE, words: t(...said) }] : [])], ...(cost ? { months: { [month]: cost } } : {}), ...more,
      ...(ask?.money ? { ask: { ...ask, words: t(`“${title}” may cost up to ${sum(ask.money.needs)}, and ${name(agent)} has ${sum(ask.money.left)} left this month. Shall it go on all the same?`, `“${title}” có thể tốn đến ${sum(ask.money.needs)}, mà tháng này ${name(agent)} chỉ còn ${sum(ask.money.left)}. Vẫn cho làm chứ?`) } } : {}) }
  })
  // Each moved the day of one task by a day; the last of them is how it stands.
  const deed = (n: number, by: string, ago: number, more: Partial<Deed> = {}): Deed[] => {
    const now_ = rows[n % Math.max(1, rows.length)]; if (!now_) return []
    const due = Object.entries(now_.values).find(([, value]) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)); if (!due) return []
    const day = new Date(`${due[1] as string}T12:00:00`); day.setDate(day.getDate() - 1 - Math.floor(n / rows.length))
    const was: Row = { ...now_, values: { ...now_.values, [due[0]]: dayKey(day.getTime()) } }, at = now - ago * MINUTE, change: Change = { id: `ag-c-${by}-${n}`, of: 'row', item: now_.id, was, now: now_, by, at }
    return [{ id: `ag-deed-${by}-${n}`, by, at, tool: 'put_rows', state: 'done', changes: [change], told: t('Written down.', 'Đã ghi.'), ...more }]
  }
  const yes = (by: string, ago: number) => ({ said: { by, at: now - ago * MINUTE } })
  const good = Array.from({ length: 20 }, (_, n) => deed(n, 'scout', 600 + n * 190, yes('dara', 595 + n * 190))).flat()
  const people = (held.person ?? []).flatMap((one): Person[] => (one.id === 'scout' ? [{ ...one, may: { ...one.may, rows: 'asks' }, trust: { on: now - 30 * 86_400_000 } }] : one.id === 'penny' ? [{ ...one, may: { ...one.may, rows: 'asks' }, trust: { on: now - 30 * 86_400_000, sums: { money: 20_000 }, since: { rows: now - 1300 * MINUTE }, back: { rows: { at: now - 1300 * MINUTE, deed: 'ag-deed-penny-8', from: 'alone' } } } }] : []))
  return {
    job, person: people, house: held.house!.map((one) => ({ ...one, ai: { ...one.ai, most: 15_000, holds: true as const } })),
    deed: [...deed(2, 'scout', 118, { job: id('dates'), ...yes('dara', 117) }), ...deed(4, 'scout', 116, { job: id('dates'), ...yes('dara', 115) }).map((one) => ({ ...one, id: 'ag-deed-scout-b' })), ...deed(8, 'penny', 1400, { job: id('bills'), state: 'back', ...yes('bruno', 1310) }), ...good.filter((one) => !['ag-deed-scout-2'].includes(one.id)), ...deed(22, 'scout', 5000, yes('dara', 4990))],
  }
}
