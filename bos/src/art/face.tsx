// uihub: siso:bos-face
import { portraitOf, useFaces } from '@siso-blocks/ui'
import './art.css'

/** One of twelve hues, always the same for the same words. */
export function hueOf(seed: string): number {
  let h = 2166136261
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619)
  return ((h >>> 0) % 12) * 30 + 12
}

export function Face({ name, src, size = 32, className, of }: { name: string; /** A photo on the host's own address. */ src?: string; size?: number; className?: string; /** Whose it is, by id: a card may open on it. */ of?: string }) {
  const drawn = portraitOf(name, useFaces())
  return (
    <span aria-hidden="true" data-person={of} className={['bos-face', className].filter(Boolean).join(' ')} style={{ inlineSize: size, blockSize: size, fontSize: Math.round(size * .38), ['--face-h' as string]: hueOf(name) }}>
      <img data-portrait={!src || undefined} src={src || drawn} alt="" draggable={false} onError={src ? (event) => { event.currentTarget.src = drawn } : undefined} />
    </span>
  )
}
