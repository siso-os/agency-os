// origin: siso build. Above the line you answer on: the answers of the help centre that fit what they wrote. One press puts it into the line, to be read over and sent.
import { LifeBuoy } from 'lucide-react'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { isOn } from '../own/block.ts'
import { asAnswer, fitsThem, hrefOf } from './pages.ts'
import { useHelpT } from './words.ts'

export default function FromHelp({ words, onPick }: { words: string; onPick: (words: string) => void }) {
  const box = useBox(), t = useHelpT(), house = useHouse(); void useAll('helppage')
  const { lang, hits } = isOn(house, 'help') ? fitsThem(box, words) : { lang: house.lang, hits: [] }, at = box.source.rules ? location.origin : undefined
  return hits.length ? <p className="ws-from-help"><LifeBuoy aria-hidden="true" /><span>{t.fits}</span>{hits.map((one) => <button key={one.page.id} type="button" onClick={() => onPick(asAnswer(one, at && `${at}${hrefOf(house, lang, one.page.slug)}`))}>{one.doc.title}</button>)}</p> : null
}
