// origin: siso build. Inbox asks waiting for the current user.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import { to } from '../base/words.ts'
import { worthOf } from '../chat/worth.ts'
import { agree, deedWaits, refuse, writesTo } from '../hands/answer.ts'
import { deedSays } from '../hands/told.ts'
import type { Ask } from '../modules.tsx'
import { isOwner } from '../base/line.ts'
import { failureFor, reason } from './failed.ts'
import { tooLong, turnsOf } from './threads.ts'

export function inboxAsks(box: Box, lang: Lang): Ask[] {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en)
  const house = box.one('house', 'house')
  const late = box.all('thread').filter((one) => tooLong(one, house))
  const free = isOwner(box.one('person', box.me)) ? late.filter((one) => !one.whose).sort((a, z) => (a.since ?? a.at) - (z.since ?? z.at)) : []
  const last = (id: string) => turnsOf(box.all('turn'), id).findLast((one) => one.way === 'in')
  return [
    ...failedAsks(box, lang),
    ...box.all('deed').filter((one) => one.state === 'asks' && writesTo(one) && deedWaits(box, one).includes(box.me)).map((one): Ask => ({
      id: one.id,
      at: one.at,
      by: one.by,
      title: deedSays(box, one, lang),
      line: (one.changes.find((change) => change.of === 'turn')?.now as { words?: string } | undefined)?.words,
      href: to('inbox', writesTo(one)!),
      yes: { label: t('Send', 'Gửi'), run: () => agree(box, one) },
      no: { label: t('No', 'Không'), run: () => refuse(box, one) },
      refuse: (why) => refuse(box, one, why),
      changes: one.changes,
      worth: worthOf(box, one.changes),
    })),
    ...late.filter((one) => one.whose === box.me).map((one): Ask => ({
      id: one.id,
      need: 'answer',
      at: one.since ?? one.at,
      title: `${one.who.name} ${t('waits for you', 'đang chờ bạn')}`,
      line: last(one.id)?.words || undefined,
      href: to('inbox', one.id),
    })),
    // Nobody has them yet, so nobody would hear of it.
    ...(free[0] ? [{
      id: `free ${free[0].id}`,
      need: 'answer' as const,
      at: free[0].since ?? free[0].at,
      title: free.length === 1 ? t(`${free[0].who.name} waits, and nobody has them yet`, `${free[0].who.name} đang chờ, chưa ai nhận`) : t(`${free.length} customers wait, and nobody has them yet`, `${free.length} khách đang chờ, chưa ai nhận`),
      line: free.length === 1 ? last(free[0].id)?.words || undefined : free.slice(0, 4).map((one) => one.who.name).join(', '),
      href: to('inbox', free[0].id),
    }] : []),
  ]
}

type FailedAsk = Ask & { threadId: string }
export function failedAsks(box: Box, lang: Lang): FailedAsk[] {
  const t = (en: string, vi: string) => lang === 'vi' ? vi : en
  return box.all('turn').flatMap((turn): FailedAsk[] => {
    const thread = failureFor(box, turn)
    if (!thread) return []
    const name = thread.who.name, uncertain = turn.error === 'unsure'
    const title = uncertain ? t(`Check delivery to ${name}`, `Kiểm tra tin gửi tới ${name}`) : t(`Your reply to ${name} didn't arrive`, `Chưa gửi được tin cho ${name}`)
    const line = reason(turn, thread, lang)
    return [{ threadId: thread.id, id: 'failed ' + turn.id, at: turn.at, need: 'answer', title, line, unless: line, href: to('inbox', thread.id, 'at', turn.id) }]
  })
}
