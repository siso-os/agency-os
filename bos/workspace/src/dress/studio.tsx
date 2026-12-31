// origin: siso build. The studio: one slim panel beside the page, and the page itself is what you work on. On the side of Home its cards
// can be taken hold of, and each step is kept as it is made. On the side of the look the page wears what you rest on, and keeps nothing
// until you say so.
import { lazy, Suspense, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { LayoutDashboard, ListOrdered, Palette, Undo2, X } from 'lucide-react'
import { Button, SkeletonText, useToast } from '@siso-blocks/bos/ui'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { go, usePath, words } from '../base/words.ts'
import { Arrange, giveRoom, stepBack, useArrangeWords, useArrangement } from '../home-board/index.ts'
import type { MenuLook } from './menu-lines.ts'
import { menuBack, useMenuSteps } from './menu-steps.ts'
import { pickBack, useStage } from './moment.ts'
import { closeDress, openDress, rolled, useSide, type Side } from './open.ts'
import { useStanding } from './use-standing.ts'
import './studio.css'

const LookSide = lazy(() => import('./look-side.tsx')), MenuSide = lazy(() => import('./menu-side.tsx'))
const SIDES = [['home', LayoutDashboard], ['menu', ListOrdered], ['look', Palette]] as const
const useT = words(
  { name: 'Customize', done: 'Done', close: 'Close', sides: 'What to change', look: 'Look', home: 'Home', menu: 'Menu', away: 'Your Home', awayLine: 'Its cards can be moved, made wider and put away on the page itself.', go: 'Go to Home', day: 'This first page has no cards to arrange.', back: 'Back', keep: 'Keep', keepLook: 'Keep the look' },
  { name: 'Tùy chỉnh', done: 'Xong', close: 'Đóng', sides: 'Phần cần đổi', look: 'Giao diện', home: 'Trang chủ', menu: 'Các mục', away: 'Trang chủ của bạn', awayLine: 'Di chuyển, mở rộng hoặc cất thẻ ngay trên trang.', go: 'Về Trang chủ', day: 'Trang đầu này chưa có thẻ nào để sắp xếp.', back: 'Quay lại', keep: 'Giữ lại', keepLook: 'Giữ giao diện' },
)
/** Drawn anew, it stands where it was rolled to. */
const asRolled = (one: HTMLElement | null) => { if (one) one.scrollTop = rolled.to }
/** `onLogo`: they want to choose one, and the wave starts from here. `onKeep`, `onBack`: what is tried on. */
export default function Studio({ menu, onLogo, onKeep, onBack }: { menu: MenuLook; onLogo: (from: Element) => void; onKeep: () => void; onBack: () => void }) {
  const t = useT(), box = useBox(), stage = useStage(), house = useHouse(), me = useMe(), atHome = (usePath()[0] || 'home') === 'home', side = useSide()
  const back = () => (side === 'look' ? pickBack(box) : side === 'menu' ? menuBack() : stepBack()), top = useStanding(back), tried = stage.is === 'tried'
  // On a desk it is a column of the page, under the bar and inside the same frame, as a talk beside the page is; on a phone it lies at the foot of the window.
  const page = useMemo(() => (typeof matchMedia === 'undefined' || matchMedia('(max-width: 767.98px)').matches ? null : document.querySelector('.ws-page')), [])
  const panel = (
    <aside className="ws-dp" id="ws-dress" aria-labelledby="ws-dp-name" data-side={side}>
      <header><h2 id="ws-dp-name" ref={top} tabIndex={-1}>{t.name}</h2><button type="button" aria-label={t.close} title={t.close} onClick={closeDress}><X aria-hidden="true" /></button></header>
      <nav className="ws-two" aria-label={t.sides}>{SIDES.map(([one, Icon]) => <button key={one} type="button" aria-current={side === one || undefined} onClick={() => { openDress(one) }}><Icon aria-hidden="true" />{t[one]}</button>)}</nav>
      <div className="ws-dp-in" key={side} ref={asRolled} onScroll={(event) => { rolled.to = event.currentTarget.scrollTop }}>
        {side === 'look' ? <Suspense fallback={<SkeletonText lines={6} />}><LookSide boss={me.access === 'owner' && !house.keeps} onLogo={onLogo} /></Suspense>
          : side === 'menu' ? <Suspense fallback={<SkeletonText lines={8} />}><MenuSide look={menu} /></Suspense>
          : atHome ? <HomeSide /> : <section><h3>{t.away}</h3><p>{t.awayLine}</p><Button variant="outline" onClick={() => { go('home') }}>{t.go}</Button></section>}
      </div>
      <footer><Steps side={side} onStep={back} />{tried ? <span><Button variant="ghost" onClick={onBack}>{t.back}</Button><Button onClick={onKeep}>{side === 'look' ? t.keep : t.keepLook}</Button></span> : <Button onClick={closeDress}>{t.done}</Button>}</footer>
    </aside>
  )
  return page ? createPortal(panel, page) : panel
}
/** The tray, and everything at once: as it comes, or for everybody. */
function HomeSide() {
  const t = useT(), a = useArrangeWords(), { board } = useArrangement(), { toast } = useToast(), [tray, setTray] = useState<HTMLElement | null>(null)
  const shared = () => { board?.share?.(); toast({ type: 'success', title: a.shared, description: a.sharedLine }) }
  return <>
    {board ? null : <section><h3>{t.away}</h3><p>{t.day}</p></section>}
    <div ref={setTray} />
    {board?.mine ? <section className="ws-dp-all"><Button variant="ghost" onClick={() => { board.reset(); toast({ type: 'success', title: a.fresh }) }}>{a.again}</Button>{board.share ? <Button variant="ghost" onClick={shared}>{a.share}</Button> : null}</section> : null}
    {/* What Home lets each person arrange besides its cards, drawn by Home itself. */}
    <section className="ws-dp-room" ref={giveRoom} />
    {/* With no cards on the page the line above has said so, and the tray says nothing of its own. */}
    {board ? <Suspense fallback={null}><Arrange tray={tray} /></Suspense> : null}
  </>
}
function Steps({ side, onStep }: { side: Side; onStep: () => void }) {
  const a = useArrangeWords(), { past } = useArrangement(), stage = useStage(), moved = useMenuSteps()
  return <Button variant="ghost" disabled={side === 'home' ? !past.length : side === 'menu' ? !moved : stage.is !== 'tried'} onClick={onStep}><Undo2 aria-hidden="true" />{a.undo}</Button>
}
