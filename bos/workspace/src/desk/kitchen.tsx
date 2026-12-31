// uihub: siso:bos-office-tea
import { lazy, Suspense } from 'react'
import { Kettle, TeaButton } from '../live/round.tsx'
import { useT } from './words.ts'
import './kitchen.css'

const Board = lazy(() => import('../kitchen/door.tsx').then(({ KitchenBoard }) => ({ default: KitchenBoard })))

export function KitchenName() {
  const t = useT()
  return <h2><Kettle />{t.kitchen}</h2>
}
export function Kitchen({ active }: { active: boolean }) {
  return <div inert={!active}>
    <div className="ds-stage ds-kitchen">
      <div className="ds-wall" />
      <div className="ds-wood" />
      <div className="ds-light" />
      <div className="ds-board"><Suspense fallback={null}><Board /></Suspense></div>
      <div className="ds-kettle">
        <div className="ds-saucer" />
        <TeaButton />
      </div>
    </div>
    <KitchenName />
  </div>
}
