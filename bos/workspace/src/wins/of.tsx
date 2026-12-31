// origin: siso build. On somebody's page: the last thank-you cards to them, each with who said it and what for, and the way to say one. On
// one's own it stands in the narrow column and shows the newest.
import { useState } from 'react'
import { PersonPart } from '@siso-blocks/bos'
import { formatNumber } from '@siso-blocks/bos/ui'
import { Heart } from 'lucide-react'
import { useAll, useBox } from '../base/box.ts'
import type { Person } from '../base/model.ts'
import { fill } from '../base/money-say.ts'
import { to, words } from '../base/words.ts'
import { useHas } from '../modules.tsx'
import { ThanksCard } from './thanks.tsx'
import './wins.css'

const useT = words({ title: 'Thank-yous', say: 'Say thanks', all: 'All {n}', first: 'The first one will stand here.' }, { title: 'Lời cảm ơn', say: 'Nói cảm ơn', all: 'Tất cả {n}', first: 'Lời cảm ơn đầu tiên sẽ ở đây.' })
export default function Thanked({ person }: { person: Person }) {
  const t = useT(), mine = useBox().me === person.id, has = useHas(), [all, setAll] = useState(false), first = mine ? 1 : 3
  const cards = useAll('thanks').filter((one) => one.to.includes(person.id)).sort((a, z) => z.at - a.at)
  const say = !mine && has('wins') ? <a href={to('wins', 'new', person.id)}><Heart aria-hidden="true" />{t.say}</a> : null
  if (!cards.length && !say) return null
  return (
    <PersonPart id="thanks" title={t.title} end={say}>
      {cards.length ? <div className="ws-person-thx">{cards.slice(0, all ? undefined : first).map((one) => <ThanksCard key={one.id} one={one} />)}</div> : <p className="ws-none">{t.first}</p>}
      {!all && cards.length > first ? <button type="button" className="ws-quiet ws-few" onClick={() => setAll(true)}>{fill(t.all, { n: formatNumber(cards.length) })}</button> : null}
    </PersonPart>
  )
}
