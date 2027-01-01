// origin: siso build. What whoever writes has bought from us, beside the talk: where it stands, what it came to and how it looks.
import { useHouse } from '../base/box.ts'
import type { Thread } from '../base/model.ts'
import { to, when, words } from '../base/words.ts'
import { useHas } from '../modules.tsx'
import { minor } from '../money/sums.ts'
import { linesOf, standing, standWords } from '../order-rules/door.ts'
import { Things, usePictures } from '../orders/api.ts'
import { useHad } from './had.ts'

const MOST = 3
const useT = words({ had: 'Bought from us', asks: 'This talk is about it', all: 'See all {n}' }, { had: 'Đã mua', asks: 'Đang nói về đơn này', all: 'Xem tất cả {n}' })
export function Bought({ thread }: { thread: Thread }) {
  const t = useT(), { lang } = useHouse(), has = useHas(), pictures = usePictures(), all = useHad(thread)
  if (!all.length || !has('orders')) return null
  return (
    <section className="ws-had">
      <h3>{t.had}</h3>
      <ul>{all.slice(0, MOST).map(({ one, asked }) => <li key={`${one.of}:${one.id}`} data-asked={asked || undefined}>
        <a href={one.of === 'order' ? to('orders', one.id) : to('orders', 'bills', one.id)}>
          {asked ? <em>{t.asks}</em> : null}
          <span className="ws-had-top"><b>{one.number}</b><span>{minor(one.pot.worth, one.pot.currency)}</span></span>
          <small>{[one.pot.order ? standWords(standing(one.pot.order), lang).label : '', when(one.at)].filter(Boolean).join(' · ')}</small>
          <Things lines={linesOf(one)} pictures={pictures} />
        </a>
      </li>)}</ul>
      {all.length > MOST ? <a className="ws-had-all" href={to('customers', thread.row!)}>{t.all.replace('{n}', String(all.length))}</a> : null}
    </section>
  )
}
