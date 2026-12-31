// origin: siso build. What is seen of a piece, everywhere in studio: its still, its film, and a cut that is not rendered yet, played from its takes with
// the words, the colour and the zoom laid over it.
import { useRef, useState, type CSSProperties } from 'react'
import { Clapperboard, Image, Megaphone, Music } from 'lucide-react'
import { usePicture } from '../files/use-kept.ts'
import type { Clip, ClipShot, ClipVersion } from '../base/model.ts'
import { CAPSTY, DEFAULT_KEYWORDS, FILTERS, STRENGTHS } from './catalogue.ts'
import { isEdit } from './changes.ts'
import { clipMedia, type EditFile, type TakeMedia } from './edit-types.ts'
import { endOf, isLive, numParam, strParam } from './edit-ops.ts'
import { filmRef, isPicture, refOf, shapeOf, stillOf } from './engine.ts'
import { ShotArt } from './shots-art.tsx'
import { useFollow } from './use-clock.ts'

const MARK = { short: Clapperboard, video: Clapperboard, photo: Image, poster: Image, song: Music, ad: Megaphone }
export const takesOf = (shots: readonly ClipShot[]): TakeMedia[] => shots.map((one) => ({ id: one.id, label: one.label, angle: one.frame, url: refOf(one.file), durationSec: one.seconds ?? 3 }))

/** One picture that fills the box it is in. Nothing jumps while it comes. */
export function Pic({ src: ref, name = '', soon }: { src: string | undefined; name?: string; soon?: boolean }) {
  const src = usePicture(ref), [broken, setBroken] = useState('')
  return src && src !== broken ? <img src={src} alt={name} loading={soon ? 'eager' : 'lazy'} decoding="async" draggable={false} onError={() => setBroken(src)} /> : null
}
/** A piece without any picture: its first shot as it is drawn in the plan, else its name. */
function Bare({ clip }: { clip: Clip }) {
  const Mark = MARK[clip.kind], shot = clip.shots[0]
  return shot ? <span className="ws-st-bare" data-drawn=""><ShotArt frame={shot.frame} /></span> : <span className="ws-st-bare"><Mark aria-hidden="true" /><span>{clip.title}</span></span>
}
/** The still is the card. Under a pointer it moves; without any picture yet its plan stands there. */
export function Still({ clip, moves, wide }: { clip: Clip; moves?: boolean; wide?: boolean }) {
  const still = stillOf(clip), film = moves && !isPicture(clip) ? filmRef(clip.versions.at(-1)) ?? clip.example?.url : undefined, [on, setOn] = useState(false)
  return (
    <span className="ws-st-still" data-wide={wide || undefined} style={{ aspectRatio: shapeOf(clip.ratio) }} onPointerEnter={film ? (event) => { if (event.pointerType === 'mouse') setOn(true) } : undefined} onPointerLeave={film ? () => setOn(false) : undefined}>
      {still ? <Pic src={still} /> : <Bare clip={clip} />}
      {on && film ? <Loop src={film} /> : null}
    </span>
  )
}
/** A film that runs round and round without a sound. */
export function Loop({ src: ref }: { src: string }) { const src = usePicture(ref); return src ? <video src={src} autoPlay muted loop playsInline /> : null }

export function Film({ src: ref, still, at, playing, muted = true, onLong }: { src: string; still?: string; at: number; playing: boolean; muted?: boolean; onLong?: (seconds: number) => void }) {
  const film = useRef<HTMLVideoElement>(null), src = usePicture(ref), poster = usePicture(still)
  useFollow(film, at, playing, src)
  return src ? <video ref={film} src={src} poster={poster ?? undefined} muted={muted} playsInline preload="auto" onLoadedMetadata={(event) => { const long = event.currentTarget.duration; if (Number.isFinite(long)) onLong?.(long); if (at > 0) event.currentTarget.currentTime = at }} /> : null
}

/** A cut as it will look: every take is kept ready where it comes in, so the change from one to the next is clean. */
export function Cut({ edit, shots, at, playing, muted = true }: { edit: EditFile; shots: readonly ClipShot[]; at: number; playing: boolean; muted?: boolean }) {
  const takes = takesOf(shots), live = edit.items.filter((one) => isLive(one, edit.strength) && at >= one.start && at < endOf(one)), clips = edit.items.filter((one) => one.kind === 'clip' && one.enabled).sort((a, z) => a.start - z.start), now = live.find((one) => one.kind === 'clip') ?? (at >= edit.duration - 0.01 ? clips.at(-1) : undefined)
  const factor = STRENGTHS.find((one) => one.k === edit.strength)?.f ?? 1, some = (kind: string) => live.find((one) => one.kind === kind)
  let scale = 1
  const zoom = some('zoom'), pulse = some('pulse'), filter = some('filter'), sticker = some('emoji'), bar = some('graphic'), words = some('caption') ?? some('question')
  if (zoom) { const p = (at - zoom.start) / Math.max(0.1, zoom.duration), from = numParam(zoom.params, 'from', 100) / 100, to = numParam(zoom.params, 'to', 112) / 100; scale *= 1 + (from + (to - from) * p - 1) * (zoom.source === 'auto' && !zoom.edited ? factor : 1) }
  if (pulse) scale *= 1 + Math.sin(((at - pulse.start) / Math.max(0.1, pulse.duration)) * Math.PI) * (numParam(pulse.params, 'amount', 6) / 100) * (pulse.source === 'auto' && !pulse.edited ? factor : 1)
  const look = FILTERS[filter ? strParam(filter.params, 'name', edit.style.filter.name) : edit.style.filter.name] ?? FILTERS.natural!, colour = look.css(filter ? numParam(filter.params, 'intensity', 60) / 100 : edit.style.filter.strength)
  const next = clips.find((one) => one.start > at)
  return (
    <span className="ws-st-cut">
      <span className="ws-st-cut-pic" style={{ transform: scale === 1 ? undefined : `scale(${scale.toFixed(3)})`, filter: colour }}>
        {takes.map((take) => {
          const here = now && clipMedia(now, takes) === take.id ? now : undefined, soon = !here && next && clipMedia(next, takes) === take.id ? next : undefined, one = here ?? soon, shot = shots.find((each) => each.id === take.id)!, still = shot.still
          return <span key={take.id} hidden={!here}>{take.url ? <Film src={take.url} still={still} muted={muted} at={one ? numParam(one.params, 'inPt') + (here ? at - here.start : 0) : 0} playing={!!here && playing} /> : still ? <Pic src={still} /> : <span className="ws-st-bare" data-drawn=""><ShotArt frame={shot.frame} /></span>}</span>
        })}
      </span>
      {bar ? <i className="ws-st-cut-bar" style={{ insetInlineStart: `${numParam(bar.params, 'x', 10)}%`, insetBlockStart: `${numParam(bar.params, 'y', 20)}%`, inlineSize: `${numParam(bar.params, 'w', 80)}%` }} /> : null}
      {sticker ? <b className="ws-st-cut-mark" style={{ insetInlineStart: `${numParam(sticker.params, 'x', 50)}%`, insetBlockStart: `${numParam(sticker.params, 'y', 28)}%`, fontSize: `${numParam(sticker.params, 'size', 22) * 0.8}cqi` }}>{strParam(sticker.params, 'glyph', '★')}</b> : null}
      {words ? <Caption look={edit.style.captionPreset} text={strParam(words.params, 'text', words.name)} y={numParam(words.params, 'y', 74)} size={numParam(words.params, 'size', 100) / 100} /> : null}
    </span>
  )
}
/** Words over a film in one of the looks, as large as the film allows. */
export function Caption({ look, text, y, size = 1 }: { look: string; text: string; y?: number; size?: number }) {
  const one = CAPSTY[look] ?? CAPSTY.clean!
  return (
    <span className="ws-st-cap" style={{ insetBlockStart: y === undefined ? undefined : `${y}%`, fontFamily: one.ff === 'Inter' ? 'var(--sys-font-display)' : one.ff, fontWeight: one.fw, fontSize: `${(one.sz * size * 1.55).toFixed(2)}cqi`, color: one.col, textTransform: one.up ? 'uppercase' : one.low ? 'lowercase' : undefined, textShadow: one.glow ? `0 0 .7em ${one.glow}` : one.sh || one.st ? '0 0 .12em rgb(0 0 0 / .8), 0 .06em .3em rgb(0 0 0 / .7)' : undefined } as CSSProperties} data-bar={one.bar || undefined}>
      <span style={one.box ? { background: one.box, padding: '.18em .5em', borderRadius: one.pill ? 'var(--sys-radius-pill)' : '.18em' } : undefined}>
        {text.split(/\s+/).map((word, n) => <span key={n} style={DEFAULT_KEYWORDS.includes(word.replace(/[^\p{L}]/gu, '').toUpperCase()) ? { color: one.hi } : undefined}>{n ? ' ' : ''}{word}</span>)}
      </span>
    </span>
  )
}
/** One version of a piece: a picture, a rendered film, or its cut. */
export function Shown({ clip, version, at, playing, onLong }: { clip: Clip; version: ClipVersion; at: number; playing: boolean; onLong?: (seconds: number) => void }) {
  const film = filmRef(version)
  if (film) return isPicture(clip) && !/\.(mp4|webm|mov)$/i.test(film) ? <Pic src={film} name={clip.title} soon /> : <Film src={film} still={version.poster} at={at} playing={playing} onLong={onLong} />
  return isEdit(version.edit) ? <Cut edit={version.edit} shots={clip.shots} at={at} playing={playing} /> : version.poster ?? stillOf(clip) ? <Pic src={version.poster ?? stillOf(clip)} name={clip.title} soon /> : <Bare clip={clip} />
}
