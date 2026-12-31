// origin: siso build. The line of the editor: words, effects, colour, film and sound under one ruler. A film block shows its take, a sound block its wave,
// a block too short for its word shows its mark; a small dot says whether it came from the example, the machine or a person.
import { useState, type PointerEvent as ReactPointerEvent } from 'react'
import { AudioLines, Type, Clapperboard, CircleHelp, Music, Palette, LayoutPanelTop, Sparkles, Star, ZoomIn } from 'lucide-react'
import { useHouse } from '../base/box.ts'
import { TONE } from '../base/glyph.tsx'
import { usePicture } from '../files/use-kept.ts'
import { clipMedia, type EditFile, type EditItem } from './edit-types.ts'
import { endOf, isLive, tagOf } from './edit-ops.ts'
import { FPS, KINDS, SOURCE_NAME, SOURCE_NAME_VI, TRACKS, TRACK_GAP, mmss } from './catalogue.ts'
import { LABEL_W, RIGHT_PAD, RULER_H, lanesOf } from './layout.ts'
import { formatRulerLabel, getRulerConfig, shouldShowLabel } from './ruler.ts'
import { useWide } from './use-clock.ts'

const MARKS = { clip: Clapperboard, caption: Type, question: CircleHelp, zoom: ZoomIn, pulse: Sparkles, emoji: Star, graphic: LayoutPanelTop, filter: Palette, music: Music, sfx: AudioLines }
function Strip({ src: ref }: { src: string }) { const src = usePicture(ref); return src ? <span className="ws-st-tl-strip" style={{ backgroundImage: `url("${src}")` }} aria-hidden="true" /> : null }
/** The same block always has the same wave. */
function Wave({ of, n }: { of: string; n: number }) {
  const seed = [...of].reduce((sum, one) => sum * 31 + one.charCodeAt(0), 7) % 997, high = (k: number) => 0.18 + 0.8 * Math.abs(Math.sin(k * 0.61 + seed) * Math.sin(k * 0.173 + seed * 0.3) * (0.6 + 0.4 * Math.sin(k * 2.3)))
  return <svg className="ws-st-tl-wave" viewBox={`0 0 ${n} 1`} preserveAspectRatio="none" aria-hidden="true"><path d={Array.from({ length: n }, (_, k) => { const h = high(k); return `M${k + 0.5} ${(1 - h) / 2}v${h}` }).join('')} /></svg>
}

interface TimelineProps {
  edit: EditFile
  selected: string | null
  playhead: number
  snapAt: number | null
  zoom: number
  takes: readonly { id: string; still?: string }[]
  onGrab: () => void
  onSelect: (id: string | null) => void
  onSeek: (t: number) => void
  onMove: (id: string, start: number, pps: number) => void
  onTrim: (id: string, edge: 'start' | 'end', time: number, pps: number) => void
  onDragEnd: () => void
}

type DragState = {
  kind: 'scrub' | 'move' | 'trim-start' | 'trim-end'
  id?: string
  startX: number
  origStart: number
  origEnd: number
}

export function Timeline({
  edit, selected, playhead, snapAt, zoom, takes, onGrab,
  onSelect, onSeek, onMove, onTrim, onDragEnd,
}: TimelineProps) {
  const vi = useHouse().lang === 'vi'
  const lanes = lanesOf(edit.items)
  const [drag, setDrag] = useState<DragState | null>(null)

  const [canvas, wide] = useWide<HTMLDivElement>()
  const pps = Math.max(36, (Math.max(320, wide) - RIGHT_PAD - 2) / Math.max(4, edit.duration)) * zoom
  const totalW = Math.ceil(edit.duration * pps) + RIGHT_PAD
  const ruler = getRulerConfig(pps, FPS)

  const ticks: number[] = []
  const step = Math.max(0.05, ruler.tickIntervalSeconds)
  for (let t = 0; t <= edit.duration + 0.001; t += step) ticks.push(Math.round(t * 1000) / 1000)

  const timeFromClientX = (clientX: number) => {
    const el = canvas.current
    if (!el) return 0
    const rect = el.getBoundingClientRect()
    const x = clientX - rect.left + el.scrollLeft
    return Math.max(0, Math.min(edit.duration, x / pps))
  }

  const onRulerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    setDrag({ kind: 'scrub', startX: e.clientX, origStart: playhead, origEnd: playhead })
    onSeek(timeFromClientX(e.clientX))
  }

  const onBlockDown = (e: ReactPointerEvent<HTMLElement>, item: EditItem, kind: DragState['kind']) => {
    e.stopPropagation()
    e.currentTarget.setPointerCapture(e.pointerId)
    onSelect(item.id)
    onGrab()
    setDrag({ kind, id: item.id, startX: e.clientX, origStart: item.start, origEnd: endOf(item) })
  }

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag) return
    if (drag.kind === 'scrub') {
      onSeek(timeFromClientX(e.clientX))
      return
    }
    if (!drag.id) return
    const dt = (e.clientX - drag.startX) / pps
    if (drag.kind === 'move') onMove(drag.id, Math.max(0, drag.origStart + dt), pps)
    else if (drag.kind === 'trim-start') onTrim(drag.id, 'start', drag.origStart + dt, pps)
    else if (drag.kind === 'trim-end') onTrim(drag.id, 'end', drag.origEnd + dt, pps)
  }

  const onPointerUp = () => {
    if (!drag) return
    setDrag(null)
    onDragEnd()
  }

  return (
    <div
      className="ws-st-tl"
      style={{ '--tl-label-w': `${LABEL_W}px`, '--tl-h': `${lanes.high}px` } as React.CSSProperties}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {/* Track label column */}
      <div className="ws-st-tl-labels" aria-hidden="true">
        <div className="ws-st-tl-corner" style={{ blockSize: RULER_H }}>{mmss(playhead)}</div>
        {TRACKS.map((tr) => (
          <div
            key={tr.id}
            className="ws-st-tl-label"
            style={{ insetBlockStart: lanes.tracks[tr.id].top, blockSize: lanes.tracks[tr.id].high }}
          >
            {vi ? tr.vi : tr.name}
          </div>
        ))}
      </div>

      {/* Scrollable track lanes */}
      <div
        ref={canvas}
        className="ws-st-tl-scroll"
        onClick={() => onSelect(null)}
      >
        <div className="ws-st-tl-canvas" style={{ inlineSize: totalW, blockSize: lanes.high }}>
          {/* Ruler */}
          <div
            className="ws-st-tl-ruler"
            style={{ blockSize: RULER_H }}
            onPointerDown={onRulerDown}
          >
            {ticks.map((t) => {
              const major = shouldShowLabel(t, ruler.labelIntervalSeconds)
              return (
                <span
                  key={t}
                  className="ws-st-tl-tick"
                  data-major={major || undefined}
                  style={{ insetInlineStart: t * pps }}
                >
                  {major ? <b>{formatRulerLabel(t, FPS)}</b> : null}
                </span>
              )
            })}
          </div>

          {/* Horizontal lane tracks */}
          {TRACKS.map((tr) => (
            <div
              key={tr.id}
              className="ws-st-tl-track"
              style={{ insetBlockStart: lanes.tracks[tr.id].top, blockSize: lanes.tracks[tr.id].high, marginBlockEnd: TRACK_GAP }}
            />
          ))}

          {/* Timeline blocks */}
          {edit.items.map((item) => {
            const box = lanes.lane(item.kind)
            const k = KINDS[item.kind]
            const tag = tagOf(item)
            const live = isLive(item, edit.strength)
            const isSel = selected === item.id
            const left = item.start * pps
            const width = Math.max(14, item.duration * pps)
            const from = vi ? SOURCE_NAME_VI[tag] : SOURCE_NAME[tag]
            const text = (item.kind === 'caption' || item.kind === 'question') && typeof item.params.text === 'string' && item.params.text ? item.params.text : item.name
            const Mark = MARKS[item.kind], fits = width >= 96 || width >= text.length * 7 + 22, still = item.kind === 'clip' ? takes.find((one) => one.id === clipMedia(item, takes))?.still : undefined

            return (
              <div key={item.id} role="button" tabIndex={0} className="ws-st-tl-item" data-selected={isSel || undefined} data-dim={!live || undefined} data-kind={item.kind} data-mark={!fits || undefined} aria-label={`${text}, ${from}`} title={`${text} · ${from}`}
                style={{ insetBlockStart: box.top, blockSize: box.h, insetInlineStart: left, inlineSize: Math.max(26, width - 2), ...(k.tone === 'neutral' ? {} : TONE[k.tone as 'info']) }}
                onClick={(e) => { e.stopPropagation(); onSelect(item.id) }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onSelect(item.id) } }} onPointerDown={(e) => onBlockDown(e, item, 'move')}>
                {still ? <Strip src={still} /> : null}
                {fits && (item.kind === 'music' || item.kind === 'sfx') ? <Wave of={item.id} n={Math.max(5, Math.floor(width / 5))} /> : null}
                <span className="ws-st-tl-handle" data-edge="start" onPointerDown={(e) => onBlockDown(e, item, 'trim-start')} />
                {fits ? <span className="ws-st-tl-name"><i data-from={tag} />{text}</span> : <Mark size={14} aria-hidden="true" />}
                <span className="ws-st-tl-handle" data-edge="end" onPointerDown={(e) => onBlockDown(e, item, 'trim-end')} />
              </div>
            )
          })}

          {/* Snap guide */}
          {snapAt !== null ? (
            <div className="ws-st-tl-snap" style={{ insetInlineStart: snapAt * pps }} aria-hidden="true" />
          ) : null}

          {/* Playhead */}
          <div className="ws-st-tl-head" style={{ insetInlineStart: playhead * pps }} aria-hidden="true">
            <i />
          </div>
        </div>
      </div>
    </div>
  )
}
