// origin: siso build. One app or key of somebody's: what it did here in their name, newest first, each with its way back, and all of it since a day at once.
import { ArrowLeft, Undo2 } from 'lucide-react'
import { useToast } from '@siso-blocks/bos/ui'
import { Deeds } from '../agents/deed.tsx'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { dayStart, daysTo, gather, to, when, words } from '../base/words.ts'
import { takeBackAll } from '../hands/answer.ts'
import { useApps } from './use-apps.ts'

const useT = words(
  { all: 'Connected apps', none: 'It has changed nothing here.', over: 'It is not connected any more. What it did still stands here.', today: 'Today', back: 'Take back this day', left: 'Taken back, except what somebody has changed since.', gone: 'Taken back' },
  { all: 'Ứng dụng đã kết nối', none: 'Ứng dụng chưa thay đổi gì ở đây.', over: 'Ứng dụng không còn kết nối. Những gì nó đã làm vẫn ở đây.', today: 'Hôm nay', back: 'Rút lại cả ngày này', left: 'Đã rút lại, trừ những gì có người đã sửa từ lúc đó.', gone: 'Đã rút lại' },
)
export default function Did({ id }: { id: string }) {
  const t = useT(), box = useBox(), { toast } = useToast(), { all } = useApps(useHouse().apps), deeds = useAll('deed').filter((one) => one.app?.id === id).sort((a, z) => z.at - a.at), one = all?.find((each) => each.id === id), days = [...gather(deeds, (each) => String(dayStart(each.at)))]
  const undo = (by: string, day: number) => { const how = takeBackAll(box, by, day, id, day + 86_400_000); toast({ title: how.left ? t.left : t.gone }) }
  return <div className="ws-apps ws-apps-one">
    <a data-up="" className="ws-quiet" href={to('settings', 'apps')}><ArrowLeft aria-hidden="true" />{t.all}</a>
    <h3>{one?.name || deeds[0]?.app?.name}</h3>
    {all && !one ? <p>{t.over}</p> : null}
    {deeds.length ? days.map(([day, list]) => <section key={day}><h3>{daysTo(Number(day)) ? when(Number(day)) : t.today}{list.some((each) => each.state === 'done' && each.by === box.me) ? <button type="button" className="ws-quiet" onClick={() => undo(box.me, Number(day))}><Undo2 aria-hidden="true" />{t.back}</button> : null}</h3><Deeds deeds={list} /></section>) : <p className="ws-none">{t.none}</p>}
  </div>
}
