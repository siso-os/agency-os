// origin: a partner's screen, taken over as code and set on the box.
// One picture of a product in a box of a fixed shape, so nothing jumps while it arrives; a quiet box with a mark where there is none.
import { useState } from 'react'
import { Marked } from './marked.tsx'
import { usePicture } from '../files/use-kept.ts'
import { pictureAtSize } from '../sample/common/pictures.ts'

export function Picture({ src: ref, name = '', soon, small, className }: { src?: string; /** Read aloud; left out where the name stands beside it. */ name?: string; /** In sight at once. */ soon?: boolean; /** Drawn under 200 px: ask for the 320 px picture first. */ small?: boolean; className?: string }) {
  const src = usePicture(ref, small), [broken, setBroken] = useState(''), [fell, setFell] = useState(''), box = ['gd-pic', className].filter(Boolean).join(' ')
  if (src === null) return <span className={box} data-wait="" aria-hidden="true" />
  if (!src || broken === src) return <span className={box} data-none="" aria-hidden="true"><Marked id="goods" icon={null} size={20} quiet still /><Marked id="emptyPhoto" icon={null} size={48} still /></span>
  const shown = small && fell !== src ? (pictureAtSize(src, 320) ?? src) : src
  return <span className={box}><img src={shown} alt={name} loading={soon ? 'eager' : 'lazy'} fetchPriority={soon ? 'high' : undefined} decoding="async" draggable={false} onError={() => { if (shown !== src) setFell(src); else setBroken(src) }} /></span>
}
/** All of them: the chosen one large, the others under it. */
export function Pictures({ all, name }: { all: string[]; name: string }) {
  const [at, setAt] = useState(0), now = all[at] ?? all[0]
  return (
    <div className="gd-pics">
      <Picture src={now} name={name} soon className="gd-pics-main" />
      {all.length > 1 ? <div className="gd-pics-row">{all.map((one, n) => <button key={one} type="button" aria-pressed={one === now} aria-label={`${name}, ${n + 1}/${all.length}`} onClick={() => setAt(n)}><Picture src={one} small /></button>)}</div> : null}
    </div>
  )
}
