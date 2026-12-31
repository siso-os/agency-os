// origin: own build. News on the first page: the three newest, only once subjects are picked.
import { ArrowRight, Newspaper } from 'lucide-react'
import { useNow } from '@siso-blocks/bos'
import { to, words } from '../base/words.ts'
import { Story } from './story.tsx'
import { useNews } from './use-news.ts'
import { outsideOf } from './view.ts'

const useT = words({ title: 'News', all: 'All news' }, { title: 'Tin tức', all: 'Xem hết' })
export default function NewsHere() {
  const t = useT(), now = useNow(60_000), { box, read, mark, stories } = useNews(), three = stories.length ? outsideOf(box, now) : []
  return three.length ? <section className="ws-nw-here" aria-labelledby="ws-nw-here"><h2 id="ws-nw-here"><Newspaper aria-hidden="true" />{t.title}<a href={to('briefingnews')}>{t.all}<ArrowRight aria-hidden="true" /></a></h2>
    <ul>{three.map((one) => <Story key={one.id} one={one} now={now} small read={read.has(one.id)} onRead={(is) => mark([one], is)} />)}</ul></section> : null
}
