// origin: siso build. Something was reached: its sculpted medal or celebration moment appears over the foot of whatever page is open.
import { X } from 'lucide-react'
import { Confetti } from '@siso-blocks/bos'
import { ClaySpot, Moment, TrophyArt } from '../base/art.tsx'
import { useHouse } from '../base/box.ts'
import { to, words } from '../base/words.ts'
import { useHas } from '../modules.tsx'
import { Tree } from './tree.tsx'
import { saysOf } from './trophies.ts'
import { useWins } from './use-news.ts'
import './wins.css'

const useT = words({ here: 'with us', thanks: 'Thank you for staying.', see: 'See all of yours', road: 'See the road', close: 'Close', waits: 'It stands in your cabinet.', week: 'Your week is done', once: 'You did as many days as you meant to.', run: '{n} weeks in a row.', day: 'All of today is done', points: 'It counted itself: +{n}.', sum: '{all} of {all}, and {n} points.', quests: 'See your quests' }, { here: 'bên nhau', thanks: 'Cảm ơn bạn đã ở lại.', see: 'Xem tất cả của bạn', road: 'Xem con đường', close: 'Đóng', waits: 'Nó đã nằm trong tủ của bạn.', week: 'Tuần này đã xong', once: 'Bạn đã làm đủ số ngày đã định.', run: '{n} tuần liền.' , day: 'Hôm nay xong hết', points: 'Tự đếm: +{n} điểm.', sum: 'Đủ {all} trên {all}, được {n} điểm.', quests: 'Xem nhiệm vụ' })
export default function WinNews() {
  const t = useT(), has = useHas(), { lang } = useHouse(), [[one], close] = useWins()
  if (!one) return null
  if (one.is === 'quest') return <aside className="ws-win-news" role="status" data-week={one.all ? '' : undefined} data-small={one.all ? undefined : ''} key={one.done.id}>
    {one.all ? <Confetti pieces={56} /> : null}<Moment name={one.all ? 'goal-reached' : 'approved'} size={one.all ? 64 : 40} playKey={one.done.id} />
    <b>{one.all ? t.day : one.done.name}</b><p>{one.all ? t.sum.replaceAll('{all}', String(one.all.many)).replace('{n}', String(one.all.points)) : t.points.replace('{n}', String(one.done.points))}</p>
    {has('quests') ? <a href={to('quests')} onClick={close}>{t.quests}</a> : null}<button type="button" aria-label={t.close} onClick={close}><X aria-hidden="true" /></button>
  </aside>
  // A trophy is one good second, in the corner of where the work was done. Then it stands in the cabinet.
  if (one.is === 'trophy') { const says = saysOf(one.trophy, lang); return <aside className="ws-win-news" role="status" data-trophy="" data-finish={one.trophy.finish} key={one.trophy.id}>
    <TrophyArt got thing={one.trophy.kind.art} art={<ClaySpot name={one.trophy.kind.art} tier={one.trophy.finish} size={104} />} /><b>{says.name}</b><p>{says.why}. {t.waits}</p>
    <a href={to('wins', 'you')} onClick={close}>{t.see}</a><button type="button" aria-label={t.close} onClick={close}><X aria-hidden="true" /></button>
  </aside> }
  const step = one.is === 'step' ? one.step : undefined
  return <aside className="ws-win-news" role="status" data-week={one.is === 'week' ? '' : undefined} key={step ? step.id : 'week'}>
    <Confetti pieces={step ? 90 : 56} />{one.is === 'week' ? <Moment name="goal-reached" size={64} playKey="week" /> : step ? <Tree step={step.after} size={112} /> : null}
    <b>{step ? `${step.name} ${t.here}` : t.week}</b><p>{step ? step.gives || t.thanks : one.is === 'week' ? one.run > 1 ? t.run.replace('{n}', String(one.run)) : t.once : ''}</p>
    {has('wins') ? <a href={step ? to('wins', 'road') : to('wins', 'you')} onClick={close}>{step ? t.road : t.see}</a> : null}<button type="button" aria-label={t.close} onClick={close}><X aria-hidden="true" /></button>
  </aside>
}
