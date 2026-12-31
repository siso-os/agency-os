// origin: siso build. A screen made small: the real one, with what is on it now, to look at and to open.
import { Suspense, useRef } from 'react'
import { EyeOff } from 'lucide-react'
import type { Screen } from '../base/model.ts'
import { Glyph } from '../base/glyph.tsx'
import { Faces, Ground, groundSide } from '../base/parts.tsx'
import { StillContext } from '../numbers/card.tsx'
import { useScale } from './hooks.ts'
import { Presses, Stage } from './stage.tsx'
import { useT } from './words.ts'
import '../numbers/numbers.css'
import '../talk/talk.css'
import '../checks/checks.css'
import './screens.css'

/** As wide as it is drawn before it is made small, px. */
const WIDE = 1240
export function Small({ screen }: { screen: Screen }) {
  const at = useRef<HTMLDivElement>(null), scale = useScale(at, WIDE), t = useT()
  return (
    <div ref={at} className="ws-scr-small" aria-hidden="true">
      <div className="ws-scr" data-small="" inert style={{ inlineSize: WIDE, transform: `scale(${scale})`, visibility: scale ? undefined : 'hidden' }}>
        <div className="ws-scr-top" data-side={groundSide(screen.ground)}><Ground cover={screen.ground} deep /><div><strong>{screen.name || t.untitled}</strong><Presses id={screen.id} still /></div></div>
        <Suspense fallback={null}><StillContext value={true}><Stage id={screen.id} fits /></StillContext></Suspense>
      </div>
    </div>
  )
}
/** Some of them beside each other. Where one can be opened, all of it is the link. */
export default function Glimpse({ screens, at }: { screens: Screen[]; at?: (id: string) => string | undefined }) {
  const t = useT()
  return (
    <ul className="ws-scr-glimpse">{screens.map((one) => { const href = at?.(one.id), name = one.name || t.untitled; return (
      <li key={one.id}><Small screen={one} /><b><Glyph icon={one.icon} size={18} />{href ? <a href={href}>{name}</a> : name}{one.draft ? <EyeOff aria-label={t.shut} size={16} /> : null}{one.who?.length ? <Faces ids={one.who} size={22} most={4} /> : null}</b></li>) })}</ul>
  )
}
