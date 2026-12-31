// origin: siso build. What of Quests waits for somebody, in the list of things to do.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import { to } from '../base/words.ts'
import type { Ask } from '../modules.tsx'
import { giveTreat } from './acts.ts'
import { looksAfter } from './quests.ts'

export const questAsks = (box: Box, lang: Lang): Ask[] => {
  const t = (en: string, viet: string) => (lang === 'vi' ? viet : en)
  return [
    ...box.all('questdone').filter((one) => one.state === 'shown' && one.who !== box.me && looksAfter(box, box.me, one.who)).map((one): Ask => ({
      id: one.id, at: one.at, by: one.who, title: one.name,
      line: `${box.one('person', one.who)?.name ?? ''} · ${t('shows what they did', 'gửi kết quả để bạn xem')}`,
      href: to('quests', 'look'), unseen: true,
    })),
    ...box.all('treat').filter((one) => !one.answer && one.who !== box.me && looksAfter(box, box.me, one.who)).map((one): Ask => ({
      id: one.id, at: one.at, by: one.who, title: one.name,
      line: `${box.one('person', one.who)?.name ?? ''} · ${one.points} ${t('points', 'điểm')}`,
      href: to('quests', 'shop'),
      yes: { label: t('Give it', 'Tặng'), run: () => { giveTreat(box, one, true) } },
      refuse: (why) => { giveTreat(box, one, false, why) },
    })),
  ]
}
