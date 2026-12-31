// origin: siso build. The months that are running, on the first page: the bars of the customers who need a look first, and how many run over.
import { useHouse } from '../base/box.ts'
import { to, words } from '../base/words.ts'
import { Bare, HomeCard, put } from '../home/card.tsx'
import { isOn } from './deal.ts'
import { Bar } from './parts.tsx'
import { monthSays } from './say.ts'
import { useDeals } from './use.ts'
import './retainer.css'

const useT = words(
  { with: 'by the month', over: '{n} run over', overOne: '{n} runs over', send: '{n} months to send', sendOne: 'Send {n} their {m}', fine: 'Every month fits so far' },
  { with: 'khách theo tháng', over: '{n} khách vượt mức', overOne: '{n} vượt mức', send: '{n} tháng cần gửi', sendOne: 'Gửi {m} cho {n}', fine: 'Đến giờ tháng nào cũng đủ' },
)
export default function RetainerCard() {
  const { lines, today } = useDeals(), t = useT(), { lang } = useHouse(), on = lines.filter((line) => !line.ended && isOn(line.one, today)); if (!on.length) return null
  const over = on.filter((line) => line.pace.is === 'over' || line.pace.is === 'will'), send = on.flatMap((line) => line.waits.flatMap((wait) => (wait.is === 'month' ? [{ who: line.one.who, month: wait.month }] : []))), bars = on.flatMap((line) => (line.tally && line.tally.term.unit !== 'care' ? [{ ...line, tally: line.tally }] : [])).slice(0, 3)
  const line = over.length ? (over.length === 1 ? t.overOne.replace('{n}', over[0]!.one.who) : put(t.over, over.length)) : send.length ? (send.length === 1 ? t.sendOne.replace('{n}', send[0]!.who).replace('{m}', monthSays(lang, send[0]!.month)) : put(t.send, send.length)) : t.fine
  return <HomeCard href={to('retainer')} icon={over.some((one) => one.pace.is === 'over') ? 'Handshake:crit' : over.length ? 'Handshake:warn' : 'Handshake:action'} hue={150} art={bars.length ? <span className="ws-ret-card">{bars.map((one) => <Bar key={one.one.id} tally={one.tally} pace={one.pace} today={today} />)}</span> : <Bare id="retainer" />} figure={String(on.length)} says={t.with} line={line} />
}
