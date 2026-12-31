// origin: siso build. The screen somebody of the made-up company shows: the front page of the business, as it stands at this moment.
import { useRef } from 'react'
import { useBox } from '../base/box.ts'
import type { Site } from '../base/model.ts'
import { front } from '../outside/draw.ts'
import { siteFor } from '../outside/sites.ts'
import { Small } from '../outside/window.tsx'
import '../outside/outside.css'

export default function Made() { const box = useBox(), site = siteFor(box, 'front', useRef(new Map<string, Site>()).current); return <Small wide={1280} tall={720} to={site.key} draw={(on) => front(on, site)} /> }
