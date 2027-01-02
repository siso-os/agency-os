// origin: siso build. The business as others meet it, each the real thing made small: the desk, the front page in a customer's hand, a
// bill on its paper. Beside the settings while somebody picks, and on what an agent proposes before anybody says yes.
import { Suspense, useRef } from 'react'
import { House as Roof, Inbox, Sun } from 'lucide-react'
import { LogoMark, NotchFrame, isWord, onFrame, worn } from '@siso-blocks/bos'
import { BarContext } from '../base/bar.ts'
import { useBox, useHouse } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import { late } from '../base/late.ts'
import type { Site } from '../base/model.ts'
import { Ground } from '../base/parts.tsx'
import { words } from '../base/words.ts'
import { minor } from '../base/money-say.ts'
import { front } from '../outside/draw.ts'
import { siteFor } from '../outside/sites.ts'
import { Small } from '../outside/window.tsx'
import { useScale } from '../screens/hooks.ts'
import { dayKey, dayWords } from '../fields/values.ts'
import '../outside/outside.css'
import './look.css'

const Home = late(() => import('../home/home.tsx'), 'large')
const useT = words(
  { bill: 'Invoice', to: 'For', all: 'To pay', line: 'Thank you. See you soon.', who: 'Ada Whitfield', one: 'First visit', two: 'Something to take home', home: 'Home', day: 'My day', inbox: 'Inbox' },
  { bill: 'Hoá đơn', to: 'Gửi', all: 'Phải trả', line: 'Cảm ơn và hẹn gặp lại.', who: 'Ngọc Anh', one: 'Lần đầu ghé thăm', two: 'Quà mang về', home: 'Trang chủ', day: 'Ngày của tôi', inbox: 'Hộp thư' },
)
const WIDE = 1180
/** The desk stands in the other half of the day from this page. */
export default function Scene({ look, dark }: { look: string; dark: boolean }) {
  const box = useBox(), t = useT(), house = useHouse(), desk = useRef<HTMLDivElement>(null), scale = useScale(desk, WIDE), main = siteFor(box, 'front', useRef(new Map<string, Site>()).current)
  const { logo, name } = house, dress = worn(look, house.letters, house), mark = logo ? <LogoMark of={logo} on={onFrame(house.frame, dark ? 'day' : 'night', logo, look)} name={name} size={isWord(logo) ? 24 : 28} /> : house.mark ? <Glyph icon={house.mark} size={18} /> : undefined
  return (
    <div className="ws-yours-scene" aria-hidden="true" inert>
      <Ground cover={house.ground} deep />
      <div className="ws-yours-desk" ref={desk} {...dress} data-look-mode={dark ? 'light' : 'dark'}>
        <div className="ws" style={{ inlineSize: WIDE, transform: `scale(${scale})`, visibility: scale ? undefined : 'hidden' }}>
          <NotchFrame size="box" bleed frame={house.frame === 'side' ? 'pale' : house.frame} brand={{ name, mark, alone: isWord(logo) }} current="home" places={[{ id: 'home', label: t.home, icon: <Roof /> }, { id: 'day', label: t.day, icon: <Sun /> }, { id: 'inbox', label: t.inbox, icon: <Inbox />, badge: 3 }]}><div className="ws-main"><BarContext value={null}><Suspense fallback={null}><Home /></Suspense></BarContext></div></NotchFrame>
        </div>
      </div>
      <Sheet />
      <div className="ws-yours-hand"><Small wide={390} tall={790} to={main.key} draw={(on) => front(on, main)} /></div>
    </div>
  )
}
/** A bill on the business's paper: always by day. */
function Sheet() {
  const t = useT(), house = useHouse(), lines: [string, number][] = [[t.one, 4500], [t.two, 1800]], say = (sum: number) => minor(sum * (house.currency === 'VND' ? 100 : 1), house.currency)
  return (
    <div className="ws-yours-sheet" {...worn(house.look, house.letters, house)} data-look-mode="light">
      <header>{house.logo ? <LogoMark of={house.logo} on="day" name="" size={isWord(house.logo) ? 26 : 34} /> : <Glyph icon={house.mark} or="Layers" size={20} tile />}{isWord(house.logo) ? null : <b>{house.name}</b>}<strong>{t.bill}<small>1042</small></strong></header>
      <p><small>{t.to}</small>{t.who}<time>{dayWords(dayKey(Date.now()), true)}</time></p>
      <ul>{lines.map(([what, sum]) => <li key={what}><span>{what}</span>{say(sum)}</li>)}</ul>
      <footer><span>{t.all}</span><b>{say(6300)}</b></footer>
      <em>{t.line}</em>
    </div>
  )
}
