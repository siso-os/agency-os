// origin: siso build. What waits for an answer in Pay.
import { dateFormat } from '@siso-blocks/ui'
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import { go, to } from '../base/words.ts'
import { minor } from '../money/sums.ts'
import { standsOf } from './due.ts'
import type { Ask } from '../modules.tsx'
import { isOwner } from '../base/line.ts'

// A month's pay that waits for an owner, with what it comes to; and one that was sent back, for whoever proposed it.
export function payAsks(box: Box, lang: Lang): Ask[] {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en)
  const owner = isOwner(box.one('person', box.me))
  const alone = box.all('person').filter((one) => isOwner(one)).length === 1
  const sum = (cents: number) => minor(cents, box.one('house', 'house')!.currency)
  return box.all('payrun').flatMap((one): Ask[] => {
    const name = lang === 'vi' ? `${Number(one.month.slice(5))}/${one.month.slice(0, 4)}` : dateFormat(lang, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${one.month}-01T00:00:00Z`))
    const { due } = standsOf({ agreed: [], open: { state: 'asked', lines: one.lines }, count: one })
    const was = box.all('payrun').filter((run) => run.state === 'yes' && run.month < one.month).sort((a, z) => (a.month === z.month ? z.n - a.n : a.month < z.month ? 1 : -1))[0]
    return one.state === 'asked' && owner && (one.by !== box.me || alone)
      ? [{ id: one.id, at: one.at, by: one.by, title: `${t('Pay for', 'Lương tháng')} ${name}`, line: [sum(due), one.why].filter(Boolean).join(' · '), facts: [[t('People', 'Số người'), String(one.lines.filter((each) => each.due).length)], ...(was ? [[t('The month before', 'Tháng trước'), sum(was.lines.reduce((n, each) => n + each.sum, 0))] as [string, string]] : [])], href: to('pay', one.month), worth: Math.abs(due), yes: { label: t('Look at it', 'Xem'), opens: true, run: () => go('pay', one.month) } }]
      : one.state === 'no' && one.by === box.me
        ? [{ id: `${one.id} no`, at: one.said?.at ?? one.at, by: one.said?.by, title: `${t('Sent back: pay for', 'Bị trả lại: lương tháng')} ${name}`, line: one.said?.why, href: to('pay', one.month) }]
        : []
  })
}
