// origin: siso build. Outreach on the first page: who answered and waits for a word, in their own words; else who is to be written to today.
import { useMemo } from 'react'
import { useNow } from '@siso-blocks/bos'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { calledBy } from '../base/called.ts'
import { Bust } from '../base/bust.tsx'
import { to, words } from '../base/words.ts'
import { HomeCard } from '../home/card.tsx'
import { buildDesk, isClosedBucket } from './queue.ts'

const useT = words(
  { answers: 'answers waiting', answer: 'answer waiting', due: 'to write to today', open: 'in touch', calm: 'Everyone is caught up for now' },
  { answers: 'câu trả lời đang chờ', answer: 'câu trả lời đang chờ', due: 'người cần nhắn hôm nay', open: 'người đang liên hệ', calm: 'Tạm thời đã xử lý hết' },
)
export default function ReachCard() {
  const box = useBox(), { lang } = useHouse(), t = useT(), now = useNow(60_000), rows = useAll('row'), reach = useAll('reach'), chase = useAll('chase'), out = useAll('optout'), threads = useAll('thread'), turns = useAll('turn')
  const { open, said, due } = useMemo(() => { const open = buildDesk(box, now).filter((one) => !isClosedBucket(one.bucket)); return { open, said: open.filter((one) => one.bucket === 'replied'), due: open.filter((one) => one.bucket === 'due') } }, [box, now, rows, reach, chase, out, threads, turns])
  if (!open.length) return null
  const some = said.length ? said : due.length ? due : open, first = some[0]!
  const line = said.length ? `${calledBy(first.name, lang)}: ${first.lastWords}` : due.length ? due.slice(0, 3).map((one) => one.name).join(', ') : t.calm
  return <HomeCard href={to('reach')} icon="Mail:action" hue={230} art={<span className="ws-sc-faces">{some.slice(0, 4).map((one) => <Bust key={one.id} name={one.name} size={52} {...(one.thread?.who.photo ? { src: one.thread.who.photo } : {})} />)}</span>} figure={String(some.length)} says={said.length === 1 ? t.answer : said.length ? t.answers : due.length ? t.due : t.open} line={line} />
}
