// uihub: siso:bos-confetti
// A handful of paper thrown once, over its parent (which needs `position: relative`). No library, no canvas: the pieces are
// worked out from a seed and moved by CSS. Somebody who asked for less motion sees none.
import type { CSSProperties } from 'react'
import './art.css'

const COLOURS = ['var(--sys-action)', 'var(--metal-gold)', 'var(--sys-ok)', 'var(--jewel-ruby)', 'var(--sys-info)', 'var(--jewel-violet)']
export function Confetti({ pieces = 64, seed = 7 }: { pieces?: number; seed?: number }) {
  let s = seed
  const next = () => { s = (s * 16807) % 2147483647; return s / 2147483647 }
  return (
    <div className="bos-confetti" aria-hidden="true">
      {Array.from({ length: Math.min(120, pieces) }, (_, i) => {
        const w = 5 + next() * 6
        return <i key={i} style={{ insetInlineStart: `${next() * 100}%`, '--w': `${w}px`, '--h': `${next() > .5 ? w : w * 2}px`, '--r': next() > .7 ? '99px' : '1.5px', '--c': COLOURS[i % COLOURS.length], '--t': `${1.7 + next() * 1.6}s`, '--d': `${next() * .5}s`, '--x': `${(next() - .5) * 160}px`, '--y': `${260 + next() * 340}px`, '--turn': `${(next() - .5) * 1100}deg` } as CSSProperties} />
      })}
    </div>
  )
}
