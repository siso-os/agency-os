// origin: siso build. A board as it would stand, for a business that is only being looked at: its figures, and under them its drawings.
import { useBox } from '../base/box.ts'
import { CardFace } from './card.tsx'
import { cardsOf } from './start.ts'

export default function Glimpse({ panel }: { panel: string }) {
  const box = useBox(), cards = cardsOf(box.all('card'), panel), one = (some: typeof cards) => <ul className="ws-num-glimpse" style={{ '--of': some.length === 4 && some[0]!.as !== 'number' ? 2 : Math.min(4, some.length) } as object}>{some.map((card) => <li key={card.id}><CardFace card={card} still /></li>)}</ul>, drawn = cards.filter((card) => card.as !== 'number')
  return <>{one(cards.filter((card) => card.as === 'number'))}{drawn.length ? one(drawn) : null}</>
}
