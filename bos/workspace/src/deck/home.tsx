// origin: own build. Friday's cards on the first page: three doors in a fan until somebody is hired or the week is let go.
import { useMemo } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useBox, useHeard, useHouse, useMe } from '../base/box.ts'
import { to, words } from '../base/words.ts'
import { HomeCard } from '../home/card.tsx'
import { ClosedDoor } from './card.tsx'
import { deal, mayPick } from './deal.ts'
import './card.css'

const useT = words(
  { one: 'automation ready', more: 'automations ready', wants: 'Turn on one this week.' },
  { one: 'quy tắc sẵn sàng', more: 'quy tắc sẵn sàng', wants: 'Bật một quy tắc tự động tuần này.' },
)
export default function FridayCard() { const box = useBox(), me = useMe(); return me.plain || !mayPick(box) ? null : <Waiting /> }
function Waiting() {
  const box = useBox(), { lang } = useHouse(), t = useT(), now = useNow(600000), beat = useHeard()
  const { cards, decision } = useMemo(() => deal(box, now, lang), [box, now, lang, beat])
  if (decision || !cards.length) return null
  return <HomeCard href={to('deck')} icon="Layers:action" hue={32} art={<span className="fd-fan">{cards.map(({ id }) => <ClosedDoor key={id} />)}</span>} figure={String(cards.length)} says={cards.length === 1 ? t.one : t.more} line={t.wants} />
}
