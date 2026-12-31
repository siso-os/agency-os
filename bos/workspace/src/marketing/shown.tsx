// origin: siso build. A post or the words of a product inside the queue of yeses: what would go out as it reads, with its picture and its pages, so nobody
// says yes to a title.
import { useAll, useBox, useHouse } from '../base/box.ts'
import { Ground } from '../base/art.tsx'
import type { Copy, Pitch } from '../base/model.ts'
import { minor } from '../money/sums.ts'
import { goodAt, goodsOf } from '../till/goods.ts'
import { foundIn, othersOf, placeOf } from './copy/batch.ts'
import { Beside, Finds } from './copy/parts.tsx'
import './copy/copy.css'
import { hourOf } from './dates.ts'
import { groundFor } from './ground.ts'
import { usePicture } from '../files/use-kept.ts'
import { Mark } from './mark.tsx'
import './marketing.css'
import { SPEC, cleanBreaks, priceTag, withPrice } from './post.ts'
import { usePostWords } from './said.ts'

export function Shown({ id }: { id: string }) {
  const box = useBox(), pitch = box.one('pitch', id), copy = box.one('copy', id)
  return pitch ? <Post one={pitch} /> : copy ? <Words one={copy} /> : null
}
function Post({ one }: { one: Pitch }) {
  const t = usePostWords(), box = useBox(), house = useHouse(), outlets = useAll('outlet'), good = one.good ? goodAt(box, one.good) : undefined, picture = usePicture(good?.picture), pages = one.to.flatMap((each) => outlets.find((outlet) => outlet.id === each.outlet) ?? [])
  return (
    <div className="ws-mk-shown" data-two="">
      <p>{withPrice(cleanBreaks(one.words), good?.price === undefined ? priceTag(house.lang) : minor(good.price, house.currency, true))}</p>
      {good && picture ? <img src={picture} alt={good.name} /> : <span className="ws-mk-shown-cover" aria-hidden="true"><Ground name={groundFor('post', one.id)} quiet still /></span>}
      <dl>{pages.length ? <><dt>{t.where}</dt><dd>{pages.map((page) => <span key={page.id}><Mark net={page.net} />{SPEC[page.net].name}, {page.name}</span>)}</dd></> : null}{one.when ? <><dt>{t.when}</dt><dd>{hourOf(one.when)}</dd></> : null}</dl>
    </div>
  )
}
function Words({ one }: { one: Copy }) { const box = useBox(), at = placeOf(box, one.good); return at ? <div className="ws-mk-text"><Beside at={at} draft={one} /><Finds found={foundIn(box, one, othersOf(box, goodsOf(box)))} /></div> : null }
