// uihub: siso:bos-my-desk
import type { Thanks } from '../base/model.ts'
import { usePeople } from '../base/box.ts'

/** The first seven leaves follow the leader. Extra stems fan out from the soil. */
export function Plant({ cards, pick }: { cards: Thanks[]; pick: (card: Thanks) => void }) {
  const people = usePeople()
  const n = cards.length, branches = Math.min(5, Math.ceil(n / 7))
  const leaves = cards.map((card, i) => {
    const branch = i % branches, row = Math.floor(i / branches), total = Math.ceil((n - branch) / branches)
    const spread = (branch - (branches - 1) / 2) * (branches === 2 ? 38 : 18)
    const size = branches === 1 ? 46 : branches < 4 ? 33 : 24
    const y = (26 + (row + 1) * Math.min(18, 126 / total)) * (1 - Math.abs(spread) / 200)
    const x = 70 + spread * Math.min(1, y / 75)
    const side = (row + branch) % 2 ? 1 : -1
    return { card, x, y, side, size, last: row === total - 1 }
  })
  return <span className="ds-plant">
    {!n ? <span className="ds-seed"><i /></span> : <svg viewBox="0 0 140 200" aria-hidden="true">
      {leaves.filter(one => one.last).map(({ x, y, card }) => <path key={card.id}
        d={`M70 200 Q${x} 157 ${x} ${200 - y}`} stroke="var(--ds-fern)" strokeWidth={branches > 2 ? 2.5 : 4} fill="none" />)}
    </svg>}
    {leaves.map(({ card, x, y, size, side }, i) => {
      const name = [people.get(card.by)?.name, card.words].filter(Boolean).join(' · ')
      return <button type="button" key={card.id} title={name} aria-label={name} onClick={() => pick(card)}
        style={{ bottom: y / 2 + '%', left: (side < 0 ? x - size : x) / 1.4 + '%', width: size / 1.4 + '%', height: size / 2 + '%', transform: 'scaleX(' + side + ') rotate(' + (i % 3 * 9 - 4) + 'deg)' }}>
        <i /><b />
      </button>
    })}
  </span>
}
