// origin: siso build. The front page as it would stand, on a desk and in a hand: for a business that is only being looked at. Nothing to press.
import { useRef } from 'react'
import { useBox } from '../base/box.ts'
import type { Site } from '../base/model.ts'
import { front } from './draw.ts'
import { siteFor } from './sites.ts'
import { Small } from './window.tsx'
import './outside.css'

export default function Glimpse() {
  const box = useBox(), main = siteFor(box, 'front', useRef(new Map<string, Site>()).current)
  return <div className="ws-out-main"><div className="ws-out-desk"><Small wide={1440} tall={810} to={main.key} draw={(on) => front(on, main)} /></div><div className="ws-out-hand"><Small wide={390} tall={740} to={main.key} draw={(on) => front(on, main)} /></div></div>
}
