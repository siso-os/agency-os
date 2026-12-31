// origin: siso build. What waits for an answer in Outside: booking requests and customer notices.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import { isOwner } from '../base/line.ts'
import { minor } from '../money/sums.ts'
import { decidePrice } from '../repeats/acts.ts'
import { requestedWay } from '../after/say.ts'
import { to } from '../base/words.ts'
import type { Ask } from '../modules.tsx'
import { answerVisit, askedFor } from './asks.ts'
import { clockIn } from './say.ts'
import { toTell } from '../booking/tell.ts'

export function outsideAsks(box: Box, lang: Lang): Ask[] {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en)
  const told = toTell(box).filter((one) => one.way !== 'stop'), first = told[0]
  return [
    ...box.all('repeat').flatMap((one): Ask[] => {
      const ask = one.proposal
      if (!ask || ask.answer || one.state === 'end' || ask.row !== one.row || !isOwner(box.one('person', box.me))) return []
      const line = one.lines.find((line) => line.id === ask.line)
      return [{
        id: `repeat ${one.id} ${ask.id}`, at: ask.at, need: 'money', unseen: true,
        title: `${t('Change recurring price', 'Đổi giá định kỳ')} · ${one.who}`,
        line: `${line?.words ?? ''} · ${minor(ask.was, one.currency)} → ${minor(ask.price, one.currency)}`, href: to('repeats', one.id),
        ...(one.state === 'on' && line?.price === ask.was ? { yes: { label: t('Approve', 'Duyệt'), run: () => decidePrice(box, one.id, ask.id, true) } } : {}),
        no: { label: t('Decline', 'Từ chối'), run: () => decidePrice(box, one.id, ask.id, false) },
      }]
    }),
    ...box.all('claim').flatMap((one): Ask[] => one.requested && one.state === 'asked' ? [{
      id: `claim ${one.id}`, at: one.at, need: one.requested.way === 'swap' ? 'answer' : 'money',
      title: `${requestedWay(lang, one.requested.way)} · ${one.who}`, line: `${one.requested.count} × ${one.what} · ${one.words}`, href: to('after', 'claim', one.id),
    }] : []),
    ...askedFor(box).map((one): Ask => ({
      id: one.id, at: one.at, title: `${one.name}: ${box.one('offer', one.offer)?.name ?? ''}`,
      line: [clockIn(box, one.start), one.note].filter(Boolean).join('. '),
      href: to('inbox', one.thread),
      yes: { label: t('Yes', 'Đồng ý'), run: () => answerVisit(box, one, true) },
      no: { label: t('No', 'Không'), run: () => answerVisit(box, one, false) },
    })),
    ...(first ? [{
      id: `tell ${first.what} ${first.visit.id}`, need: 'answer' as const,
      at: first.what === 'remind' ? first.visit.at : first.of,
      title: told.length > 1 ? t(`${told.length} customers to tell something`, `${told.length} khách cần được báo`) : t(`Tell ${first.visit.name}`, `Báo cho ${first.visit.name}`),
      line: { remind: t('Their visit is near', 'Sắp đến giờ hẹn'), late: t('We run late', 'Mình đang trễ'), held: t('A time came free', 'Có giờ trống') }[first.what],
      href: to('outside', 'tell'),
    }] : []),
  ]
}
