// origin: siso build. Stands beside every page of the app and is not seen until somebody holds a logo over it. Then the page says what
// will happen, takes the logo where it is let go of, and asks: keep it, or back.
import { lazy, Suspense, useRef, type Ref } from 'react'
import { ImageUp, Palette } from 'lucide-react'
import { LogoMark, isWord } from '@siso-blocks/bos'
import { placeOf } from '@siso-blocks/bos/moments'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import { words } from '../base/words.ts'
import { choices } from './colours.ts'
import { chooseLogo, keep, takeColour, takeOff, undoSeen, useStage, type Stage } from './moment.ts'
import type { MenuLook } from './menu-lines.ts'
import { useDressOpen } from './open.ts'
import { useHeld } from './use-held.ts'
import './dress.css'

/** The panel is fetched when it is first opened. */
const Studio = lazy(() => import('./studio.tsx'))

const useT = words(
  { name: 'Your logo', let: 'Let go of your logo', letLine: 'The whole app takes its colours.', read: 'Reading your logo', readLine: 'Its shape, its colours, the paper behind it.', on: 'Wearing your colours', onLine: 'Look around. Nothing is saved until you keep it.', colour: 'Act in this colour', keep: 'Keep', back: 'Back', kept: 'This is your app now', keptLine: 'Everybody sees it from here on.', undo: 'Undo', bad: 'There is no logo in that file', badLine: 'Try a PNG, an SVG or a photo of it.' },
  { name: 'Logo của bạn', let: 'Thả logo của bạn ra', letLine: 'Cả ứng dụng sẽ mang màu của logo.', read: 'Đang đọc logo', readLine: 'Hình dáng, màu sắc và nền giấy phía sau.', on: 'Đang mang màu của bạn', onLine: 'Cứ xem quanh. Chưa lưu gì cho đến khi bạn giữ lại.', colour: 'Dùng màu này', keep: 'Giữ lại', back: 'Quay lại', kept: 'Đây là ứng dụng của bạn', keptLine: 'Từ giờ mọi người đều thấy.', undo: 'Hoàn tác', bad: 'Không thấy logo trong tệp này', badLine: 'Hãy thử PNG, SVG hoặc một tấm ảnh chụp.' },
)
export default function Dress({ menu }: { /** The menu as it comes, and how the frame draws it. */ menu: MenuLook }) {
  const box = useBox(), now = useStage(), t = useT(), { toast } = useToast(), tile = useRef<HTMLDivElement>(null), open = useDressOpen()
  const bad = () => { toast({ type: 'error', title: t.bad, description: t.badLine }) }
  useHeld(tile, bad)
  const kept = () => { keep(box); toast({ type: 'success', title: t.kept, description: t.keptLine, action: { label: t.undo, onClick: () => { void undoSeen(box) } } }) }
  const studio = open ? <Suspense fallback={null}><Studio menu={menu} onLogo={(from) => { chooseLogo(box, placeOf({ currentTarget: from }), () => tile.current, bad) }} onKeep={kept} onBack={() => { void takeOff(box) }} /></Suspense> : null
  return <>{studio}{now.is === 'still' ? null : <Moment now={now} tile={tile} onKeep={kept} />}</>
}
/** The logo from the hand to the frame, and the bar that says where it is. */
function Moment({ now, tile, onKeep }: { now: Exclude<Stage, { is: 'still' }>; tile: Ref<HTMLDivElement>; onKeep: () => void }) {
  const box = useBox(), t = useT(), colours = now.is === 'tried' ? choices(now.colours) : []
  return (
    <div data-dress="" className="ws-dress">
      {now.is === 'over' ? <div className="ws-dress-veil" aria-hidden="true" /> : null}
      {now.is === 'reading' ? <div className="ws-dress-tile" ref={tile} style={{ left: now.at.x, top: now.at.y }} aria-hidden="true"><img src={now.url} alt="" /></div> : null}
      <section className="ws-dress-bar" data-is={now.is} aria-label={t.name}>
        <span className="ws-dress-bar-mark" data-worn={now.is === 'tried' || undefined} aria-hidden="true">{now.is === 'tried' ? now.logo ? <LogoMark of={now.logo} on="night" name="" size={isWord(now.logo) ? 20 : 28} /> : <Palette /> : <ImageUp />}</span>
        <p role="status"><b>{now.is === 'over' ? t.let : now.is === 'reading' ? t.read : t.on}</b><small>{now.is === 'over' ? t.letLine : now.is === 'reading' ? t.readLine : t.onLine}</small></p>
        {now.is === 'tried' ? <>
          {colours.length > 1 ? <div className="ws-dress-dots" role="group" aria-label={t.colour}>{colours.map((hex) => <button key={hex} type="button" aria-label={`${t.colour} ${hex}`} aria-pressed={now.look === hex} style={{ background: hex }} onClick={(event) => { if (now.look !== hex) void takeColour(box, hex, placeOf(event)) }} />)}</div> : null}
          <div className="ws-dress-does"><Button variant="ghost" onClick={() => { void takeOff(box) }}>{t.back}</Button><Button onClick={onKeep}>{t.keep}</Button></div>
        </> : null}
      </section>
    </div>
  )
}
