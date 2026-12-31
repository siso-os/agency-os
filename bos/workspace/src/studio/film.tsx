// origin: siso build. Filming with the phone, one shot after the other. The camera fills the page; the words stand at the top, where the eyes are; one
// round button at the thumb, whose ring fills while it runs and which stops by itself. A take is looked at once, then kept or filmed again. What one reads
// before filming is a card one swipe away.
import { useRef, useState } from 'react'
import { Check, ChevronLeft, Eye, EyeOff, FileText, RotateCcw, RotateCw, RefreshCw, X } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { useBox } from '../base/box.ts'
import type { Clip } from '../base/model.ts'
import { fill } from '../base/money-say.ts'
import { shapeOf, shotProgress } from './engine.ts'
import { Loop, Pic } from './screen.tsx'
import { ShotArt } from './shots-art.tsx'
import { useCamera, useTake } from './use-camera.ts'
import { useFilmQueue, useKeep } from './use-film.ts'
import { seconds, useT } from './words.ts'

export function FilmView({ clip, onBack, onUpdateClip }: { clip: Clip; onBack: () => void; onUpdateClip: (part: Partial<Clip>) => void }) {
  const t = useT(), box = useBox(), keep = useKeep(), shots = clip.shots, first = shots.findIndex((one) => !one.kept), [at, setAt] = useState(Math.max(0, first)), [guide, setGuide] = useState(true), [take, setTake] = useState<File | null>(null), rail = useRef<HTMLDivElement>(null)
  const shot = shots[Math.min(at, shots.length - 1)], done = shotProgress(shots), all = shots.length > 0 && done.kept === done.total, [again, setAgain] = useState(false), over = all && !again && !take, long = shot?.seconds ?? 5, pic = clip.kind === 'photo' || clip.kind === 'poster', cam = useCamera(!over && !pic, long + 1, setTake), seen = useTake(take)
  const q = useFilmQueue(async (id, blob, shotId, sha, score, name) => {
    const got = await keep(clip.id, id, blob, name), now = box.one('clip', clip.id)
    if (now) onUpdateClip({ shots: now.shots.map((one) => (one.id === shotId ? { ...one, file: id, kept: true, sha, ...(got.still ? { still: got.still } : {}) } : one)), ...(score ? { photoScore: score } : {}) })
  }), failed = q.queue.filter((one) => one.state === 'failed').length, left = q.queue.filter((one) => one.state === 'waiting' || one.state === 'uploading').length
  const keepIt = () => { if (!take || !shot) return; void q.addFiles([take], shot.id); setTake(null); setAgain(false); const then = shots.findIndex((one, n) => n !== at && !one.kept); if (then >= 0) setAt(then) }
  const picked = (files: FileList | null) => { const file = files?.[0]; if (file) setTake(file) }, words = shot?.line ?? (at === 0 ? clip.script : undefined), slide = (to: number) => rail.current?.scrollTo({ left: to * rail.current.clientWidth, behavior: 'smooth' })
  const brief = <><h2>{t.beforeFilm}</h2>{clip.brief ? <p>{clip.brief}</p> : null}{clip.light ? <><h3>{t.light}</h3><p>{clip.light}</p></> : null}{clip.script ? <><h3>{t.script}</h3><p>“{clip.script}”</p></> : null}<h3>{t.shots}</h3><ol>{shots.map((one, n) => <li key={one.id} data-kept={one.kept || undefined}><ShotArt frame={one.frame} /><button type="button" onClick={() => { setAt(n); setTake(null); slide(0) }}><b>{one.label}</b><span>{t[`f_${one.frame}`]}{one.seconds ? `, ${seconds(one.seconds)}` : ''}</span></button>{one.kept ? <Check size={16} aria-label={t.filmed} /> : null}</li>)}</ol></>

  return (
    <div className="ws-st-rec" ref={rail}>
      <section className="ws-st-cam" aria-label={t.openFilm} style={{ '--st-shape': shapeOf(clip.ratio) } as React.CSSProperties}>
        <div className="ws-st-cam-pic">
          {seen && take ? take.type.startsWith('image/') ? <img src={seen} alt="" /> : <Loop src={seen} /> : over ? <Pic src={shots.at(-1)?.still} soon /> : <>
            {cam.state === 'on' && !pic ? <video ref={cam.view} autoPlay muted playsInline data-mirror={cam.facing === 'user' || undefined} /> : <span className="ws-st-like"><Pic src={shot?.still ?? clip.still} soon /></span>}
            {guide && shot ? <ShotArt frame={shot.frame} className="ws-st-guide" /> : null}
          </>}
        </div>
        <header>
          <button type="button" aria-label={t.back} onClick={onBack}><ChevronLeft aria-hidden="true" /></button>
          <p>{over ? clip.title : shot ? <><b>{shot.label}</b><span>{fill(t.shotOf, { n: at + 1, all: shots.length })}, {seconds(long)}</span></> : clip.title}</p>
          <button type="button" className="ws-st-read" aria-label={t.beforeFilm} onClick={() => slide(1)}><FileText aria-hidden="true" /></button>
        </header>
        {!take && !over && words ? <p className="ws-st-lines">{words}</p> : null}
        {over ? <div className="ws-st-over"><Check aria-hidden="true" /><h2>{t.allFilmed}</h2><p>{left ? fill(t.sending, { n: left }) : t.allSent}</p><Button size="lg" disabled={left > 0 || failed > 0} onClick={() => { if (clip.state === 'asked' || clip.state === 'idea') onUpdateClip({ state: 'filmed' }); onBack() }}>{t.handOver}</Button></div> : null}
        <footer>
          {failed ? <button type="button" className="ws-st-lost" onClick={q.retryFailed}><RotateCw size={16} aria-hidden="true" />{fill(failed === 1 ? t.notSent1 : t.notSentN, { n: failed })}</button> : left ? <p className="ws-st-lost" role="status">{fill(t.sending, { n: left })}</p> : null}
          {shots.length ? <div className="ws-st-reel" role="group" aria-label={t.shots}>{shots.map((one, n) => <button key={one.id} type="button" aria-current={n === at && !over ? 'step' : undefined} data-kept={one.kept || undefined} aria-label={one.label} onClick={() => { setAt(n); setTake(null); setAgain(true) }}>{one.kept && one.still ? <Pic src={one.still} soon /> : <ShotArt frame={one.frame} />}{one.kept ? <i><Check aria-hidden="true" /></i> : null}</button>)}</div> : null}
          {take ? <div className="ws-st-choose"><button type="button" onClick={() => setTake(null)}><RotateCcw aria-hidden="true" />{t.retake}</button><button type="button" onClick={keepIt}><Check aria-hidden="true" />{t.keepTake}</button></div>
            : over ? null : <div className="ws-st-press">
              <button type="button" aria-pressed={guide} aria-label={guide ? t.hideGuide : t.showGuide} onClick={() => setGuide(!guide)}>{guide ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}</button>
              {cam.state === 'on' && !pic ? <button type="button" className="ws-st-shutter" data-on={cam.rec || undefined} aria-label={cam.rec ? t.stop : t.film} onClick={cam.rec ? cam.stop : cam.start}><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="37" /><circle cx="40" cy="40" r="37" pathLength={1} style={{ strokeDasharray: 1, strokeDashoffset: 1 - Math.min(1, cam.ran / (long + 1)) }} /></svg><i /></button>
                : <label className="ws-st-shutter" title={t.film}><svg viewBox="0 0 80 80" aria-hidden="true"><circle cx="40" cy="40" r="37" /></svg><i /><span className="sr-only">{t.film}</span><input type="file" accept={pic ? 'image/*' : 'video/*'} capture="environment" className="sr-only" onChange={(event) => { picked(event.target.files); event.target.value = '' }} /></label>}
              {cam.state === 'on' && !pic ? <button type="button" aria-label={t.turnCam} onClick={cam.turn}><RefreshCw aria-hidden="true" /></button> : <span />}
            </div>}
        </footer>
      </section>
      <section className="ws-st-read-card" aria-label={t.beforeFilm}><button type="button" className="ws-quiet" aria-label={t.close} onClick={() => slide(0)}><X size={20} aria-hidden="true" /></button>{brief}</section>
    </div>
  )
}
