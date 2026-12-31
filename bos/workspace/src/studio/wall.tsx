// origin: siso build. The wall: every piece as its own still in its true shape, what waits for me on top, what did far better than usual twice as large.
// The stages stand over it as a quiet filter. A film dropped on it hangs there at once.
import { useMemo, useState, type DragEvent } from 'react'
import { Film as FilmIcon } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import type { Clip, ClipState } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { Faces } from '../base/parts.tsx'
import { useStrip } from '../base/use-strip.ts'
import { go, promised, to } from '../base/words.ts'
import { fill } from '../base/money-say.ts'
import { STATES, breakoutStats, isLate, isWaitingOn, layWall, shapeOf, shotProgress, wallOrder, whoseTurn } from './engine.ts'
import { Loop, Pic, Still } from './screen.tsx'
import { useWide } from './use-clock.ts'
import type { Coming } from './use-studio.ts'
import { times, useT } from './words.ts'

/** Where it stands and by when, as one says it. */
export function Stands({ clip, today, me }: { clip: Clip; today: string; me: string }) {
  const t = useT(), late = isLate(clip, today), shots = shotProgress(clip.shots), turn = whoseTurn(clip)
  return (
    <span className="ws-st-stands">
      {isWaitingOn(clip, me) ? <i title={t.waitsYou} /> : null}
      <span>{clip.state === 'asked' && shots.total ? fill(t.filmedOf, { n: shots.kept, all: shots.total }) : t[`st_${clip.state}`]}{clip.due && clip.state !== 'out' ? <>, <time dateTime={clip.due} data-late={late || undefined}>{late ? fill(t.wasFor, { d: promised(clip.due) }) : promised(clip.due)}</time></> : null}</span>
      {turn && turn !== me ? <Faces ids={[turn]} size={20} /> : null}
    </span>
  )
}
export function Wall({ clips, today, me, coming, onFiles }: { clips: Clip[]; today: string; me: string; coming: Coming[]; onFiles: (files: FileList | null) => void }) {
  const t = useT(), [stage, setStage] = useState<ClipState | 'me'>(), [over, setOver] = useState(false), [at, wide] = useWide<HTMLDivElement>(), stagesRef = useStrip<HTMLDivElement>(stage ?? 'all')
  const stats = useMemo(() => breakoutStats(clips), [clips]), stood = (id: string) => (stats.get(id)?.isBreakout ? stats.get(id)!.multiple : 0), mine = clips.filter((one) => isWaitingOn(one, me)), late = mine.filter((one) => isLate(one, today)).length
  const shown = wallOrder(stage === 'me' ? mine : stage ? clips.filter((one) => one.state === stage) : clips, me, today, stood), gap = wide < 560 ? 12 : 20
  const { laid, high } = layWall([...coming.map((one) => ({ id: one.id, ratio: shapeOf(one.ratio), words: 64 })), ...shown.map((one) => ({ id: one.id, ratio: shapeOf(one.ratio), wide: shapeOf(one.ratio) > 1.2 || (stood(one.id) > 0 && shapeOf(one.ratio) >= 0.9), words: stood(one.id) ? 104 : wide < 560 || isLate(one, today) ? 86 : 68 }))], wide, gap), place = new Map(laid.map((one) => [one.id, one]))
  const drag = { onDragOver: (event: DragEvent) => { if (event.dataTransfer.types.includes('Files')) { event.preventDefault(); setOver(true) } }, onDragLeave: (event: DragEvent) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOver(false) }, onDrop: (event: DragEvent) => { if (event.dataTransfer.files.length) { event.preventDefault(); setOver(false); onFiles(event.dataTransfer.files) } } }
  const box = (id: string) => { const one = place.get(id); return one ? { transform: `translate(${one.x}px, ${one.y}px)`, inlineSize: one.w } : { visibility: 'hidden' as const } }
  if (!clips.length && !coming.length) return <div className="ws-st-page" data-over={over || undefined} {...drag}><Nothing scene="studio-set" title={t.noPieces} line={t.noPiecesLine} under><Button onClick={() => go('studio', 'new')}>{t.newPiece}</Button></Nothing></div>
  return (
    <div className="ws-st-page" data-over={over || undefined} {...drag}>
      <p className="ws-st-say">{mine.length ? <>{fill(mine.length === 1 ? t.waits1 : t.waitsN, { n: mine.length })}{late ? <em>{late === mine.length && late === 1 ? t.andLate : fill(t.ofLate, { n: late })}</em> : null}</> : t.waits0}</p>
      <div ref={stagesRef} className="ws-st-stages" data-strip="" role="group" aria-label={t.stages}>
        <button type="button" aria-pressed={!stage} onClick={() => setStage(undefined)}>{t.all} <b>{clips.length}</b></button>
        {mine.length ? <button type="button" aria-pressed={stage === 'me'} onClick={() => setStage(stage === 'me' ? undefined : 'me')}>{t.forMe} <b>{mine.length}</b></button> : null}
        {STATES.map((one) => ({ one, n: clips.filter((each) => each.state === one).length })).filter(({ n }) => n).map(({ one, n }) => <button key={one} type="button" aria-pressed={stage === one} onClick={() => setStage(stage === one ? undefined : one)}>{t[`st_${one}`]} <b>{n}</b></button>)}
        <label className="ws-quiet ws-st-bring"><FilmIcon size={16} aria-hidden="true" />{t.bring}<input type="file" multiple accept="video/*,image/*" className="sr-only" onChange={(event) => { onFiles(event.target.files); event.target.value = '' }} /></label>
      </div>
      <div ref={at} className="ws-st-wall" style={{ blockSize: high }}>
        {coming.map((one) => <div key={one.id} className="ws-st-piece" data-new="" style={box(one.id)}><span className="ws-st-still" style={{ aspectRatio: shapeOf(one.ratio) }}>{one.film ? <Loop src={one.url} /> : <Pic src={one.url} />}</span><b>{one.title}</b><span className="ws-st-stands"><span>{t.hanging}</span></span></div>)}
        {shown.map((one) => { const best = stood(one.id); return (
          <a key={one.id} className="ws-st-piece" href={to('studio', one.id)} data-best={best || undefined} style={box(one.id)}>
            <Still clip={one} moves />
            {best ? <strong>{fill(t.timesUsual, { n: times(best) })}</strong> : null}
            <b>{one.title}</b>
            <Stands clip={one} today={today} me={me} />
          </a>
        ) })}
      </div>
      {over ? <p className="ws-st-let" role="status">{t.letGo}</p> : null}
    </div>
  )
}
