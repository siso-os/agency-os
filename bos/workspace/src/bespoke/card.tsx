// origin: siso build. What is being made to order, on the first page, by its pictures.
import { to, words } from '../base/words.ts'
import { Bare, HomeCard, put, shots } from '../home/card.tsx'
import { faceOf } from './parts.tsx'
import { isWork, newestFirst } from './piece.ts'
import { usePieces } from './use.ts'

const useT = words(
  { work: 'being made', late: '{n} past their day', lateOne: '1 is past its day', asked: '{n} new wishes', askedOne: '1 new wish', ready: '{n} ready to hand over', fine: 'All in time' },
  { work: 'món đang làm', late: '{n} món quá hẹn', lateOne: '1 món quá hẹn', asked: '{n} yêu cầu mới', askedOne: '1 yêu cầu mới', ready: '{n} món chờ giao', fine: 'Món nào cũng kịp hẹn' },
)
export default function BespokeCard() {
  const { all, today } = usePieces(), t = useT(), work = all.filter(isWork), asked = all.filter((one) => one.state === 'asked').length, ready = all.filter((one) => one.state === 'ready').length, late = work.filter((one) => one.day && one.day < today).length
  if (!all.length) return null
  const newest = [...work, ...all.filter((one) => !isWork(one) && one.state !== 'off')].sort((a, z) => (newestFirst(z)[0]?.at ?? z.at) - (newestFirst(a)[0]?.at ?? a.at)), looks = newest.flatMap((one) => { const face = faceOf(one); return face && 'src' in face ? [face.src] : [] })
  return <HomeCard href={to('bespoke')} icon={late ? 'Scissors:crit' : 'Scissors:action'} hue={320} art={shots(looks) ?? <Bare id="bespoke" />} figure={String(work.length)} says={t.work} line={late ? (late === 1 ? t.lateOne : put(t.late, late)) : asked ? (asked === 1 ? t.askedOne : put(t.asked, asked)) : ready ? put(t.ready, ready) : t.fine} />
}
