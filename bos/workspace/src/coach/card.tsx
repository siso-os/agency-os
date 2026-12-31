// origin: siso build. Coaching on the first page: whose work is there to look at, and for whoever leads nobody their one thing of this week.
import { useMemo } from 'react'
import { useMe } from '../base/box.ts'
import { to, words } from '../base/words.ts'
import { Bare, CardPeople, HomeCard } from '../home/card.tsx'
import { lineOfFocus, sinceOf } from './focus.ts'
import { focusOf } from './may.ts'
import { picksFor } from './pick.ts'
import { useCoach } from './use-coach.ts'

const useT = words(
  { look: 'to look at', from: 'First {who}', right: 'right since then', one: 'thing this week' },
  { look: 'việc cần xem', from: 'Đầu tiên là {who}', right: 'lần làm đúng từ đó', one: 'điều trong tuần này' },
)
export default function CoachCard() {
  const { box, now, beat } = useCoach(), t = useT(), me = useMe()
  const { picks, who } = useMemo(() => { const picks = picksFor(box, box.me, now); return { picks, who: [...new Set(picks.map((one) => one.who))].flatMap((id) => { const one = box.one('person', id); return one ? [one] : [] }) } }, [box, now, beat])
  if (picks.length) return <HomeCard href={to('coach')} icon="Dumbbell:action" hue={262} art={<CardPeople who={who} />} figure={String(picks.length)} says={t.look} line={who[0] ? t.from.replace('{who}', who[0].name) : ''} />
  const focus = focusOf(box, me.id); if (!focus) return null
  const { marks } = sinceOf(box, focus), right = marks.filter(Boolean).length
  return <HomeCard href={to('coach', 'me')} icon="Target:ok" hue={168} art={<Bare id="coach" />} figure={marks.length ? `${right}/${marks.length}` : '1'} says={marks.length ? t.right : t.one} line={lineOfFocus(box, focus)?.words ?? focus.words} />
}
