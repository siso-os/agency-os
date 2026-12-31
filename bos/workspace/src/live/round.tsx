// uihub: siso:bos-office-tea
import { Suspense, useSyncExternalStore } from 'react'
import { useMe } from '../base/box.ts'
import { late } from '../base/late.ts'
import { words } from '../base/words.ts'
import { useLive, useTea } from './live.ts'
const kettle = new URL('./kettle.webp', import.meta.url).href
import './round.css'

const Tray = late(() => import('../desk/tea-tray.tsx'), 'large')
export const useTeaWords = words({
  skip: 'Skip', start: 'Put the kettle on', tea: 'Tea', coffee: 'Coffee', joining: 'Count me in', ready: 'It’s ready', tray: 'On the tray',
  how: 'How do you take it?', example: 'Milk, one sugar', save: 'Save', close: 'Close', cancel: 'Cancel round',
  waiting: 'Your mug is on the tray', back: 'Your drink is ready', unavailable: 'No round available just now.', preparing: 'is making',
}, {
  skip: 'Bỏ qua', start: 'Pha gì uống nhé?', tea: 'Trà', coffee: 'Cà phê', joining: 'Cho mình một ly', ready: 'Xong rồi nhé!', tray: 'Trên khay',
  how: 'Bạn uống thế nào?', example: 'Ít đường, thêm sữa', save: 'Lưu', close: 'Đóng', cancel: 'Thôi, để lần sau',
  waiting: 'Ly của bạn đã lên khay', back: 'Có nước rồi, mời bạn!', unavailable: 'Lúc này chưa pha được, thử lại sau nhé.', preparing: 'đang pha',
})
export function Kettle() { return <img className="tr-kettle" src={kettle} alt="" draggable={false} /> }
export function TeaButton({ invite = false }: { invite?: boolean }) {
  const me = useMe(), live = useLive(), round = useTea(), t = useTeaWords()
  if (!live.brew || me.agent || me.left || me.access === 'guest' || me.talent || (invite && (!round || (round.ready && round.host === me.id)))) return null
  const label = round?.ready && round.host === me.id ? t[round.drink] : !round ? t.start : round.ready ? t.back : round.joined ? t.tray : t.joining + ' · ' + t[round.drink]
  return <button type="button" className="tr-open" data-invited={!!round && !round.joined} aria-label={label} onClick={() => {
    live.showTea('tray')
    if (round && !round.joined && !round.ready) void live.brew?.('join', round.id).catch(() => false)
  }}><Kettle /></button>
}
export function TeaRoom() {
  const live = useLive(), round = useTea()
  const panel = useSyncExternalStore(live.hear, () => live.teaPanel)
  return panel || round?.ready ? <Suspense fallback={null}><Tray panel={panel} /></Suspense> : null
}
