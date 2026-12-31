// origin: siso build. The beam of a lighthouse: once round in twelve seconds, after dark. The painting stands still under it, and only `transform` and
// `opacity` move, so a phone draws it without the page. It lies on a box as large as the painting is behind this picture, whatever is seen of it.
import type { CSSProperties } from 'react'
import './beam.css'

export function Beam({ at: [x, y], spot: [along, down], lit }: { at: readonly [number, number]; spot: readonly [number, number]; /** How far the lamps are on, 0 to 1. */ lit: number }) {
  return <span className="ws-beam" style={{ '--along': along, '--down': down, '--x': `${x * 100}%`, '--y': `${y * 100}%`, '--lit': lit } as CSSProperties}><i /><b /></span>
}
