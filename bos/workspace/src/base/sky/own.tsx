// origin: siso build. A client's own picture behind the greeting. It stays theirs: the light of the hour lies over it, gently, and white words
// on it are kept at 4.5 to 1 by as much shade as this picture needs and no more.
import { useRef, useState } from 'react'
import { useMedia } from '@siso-blocks/bos'
import { usePictured } from '../turn.ts'
import { lightIn } from './by-clock.ts'
import { useHour } from './living.tsx'
import { useOwnShade } from './use-own.ts'
import './light.css'

export function OwnPicture({ className, url, at }: { className: string; url: string; at: number }) {
  const { mix } = useHour(), { over } = lightIn(mix), narrow = useMedia('(max-width: 880px)')
  const host = useRef<HTMLSpanElement>(null), picture = useRef<HTMLImageElement>(null), [here, setHere] = useState(0)
  usePictured(url)
  const read = useOwnShade(host, picture, over, [url, at, narrow, here].join())
  return <span ref={host} className={className} data-own="" data-photo="light" data-hour={mix.near} style={{ '--shade': read.shade, '--upto': `${Math.round(read.upto * 100)}%` } as Record<string, string | number>} aria-hidden="true">
    <img ref={picture} src={url} alt="" style={{ objectPosition: `50% ${at}%` }} draggable={false} onLoad={() => setHere((n) => n + 1)} />
    <i className="ws-own-light" style={{ background: `linear-gradient(rgb(${over[0].join(' ')}), rgb(${over[1].join(' ')}))` }} />
  </span>
}
