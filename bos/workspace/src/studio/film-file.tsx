// origin: siso build. Where a cut stands on its way to one film file, and the one or two things to do about it. Nothing here makes the film: somebody
// takes the job, makes it with whatever they cut with, and brings it. So this never shows a bar that fills, only who has it and since when.
import { useRef, useState } from 'react'
import { Clapperboard, Upload } from 'lucide-react'
import { Button, Input } from '@siso-blocks/bos/ui'
import { useBox, useMe, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import { newId, type Clip, type ClipVersion } from '../base/model.ts'
import { fill } from '../base/money-say.ts'
import { sha256Blob } from '../base/upload.ts'
import { when } from '../base/words.ts'
import { mmss } from './catalogue.ts'
import { askRender, failRender, FILM_TYPES, filmFor, filmOf, finishRender, planOf, RenderError, stopRender, takeRender, type ClipRender, type RenderFault } from './render-jobs.ts'
import { lookInto, useKeep } from './use-film.ts'
import { seconds, useT } from './words.ts'

const FAULT = { empty: 'fileEmpty', range: 'fileRange', overlap: 'fileOverlap', twice: 'fileTwice', take: 'fileTake', unfilmed: 'fileUnfilmed', file: 'fileWrong', length: 'fileLength' } as const
const isKnown = (code: RenderFault): code is keyof typeof FAULT => Object.hasOwn(FAULT, code)
/** What keeps this cut from being made into a film, or nothing. */
function inTheWay(clip: Clip, version: ClipVersion): RenderError | undefined {
  try { planOf(clip, version) } catch (error) { if (error instanceof RenderError) return error; throw error }
}

export function FilmFile({ clip, version, onUpdate }: { clip: Clip; version: ClipVersion; onUpdate: (part: Partial<Clip>) => void }) {
  const t = useT(), box = useBox(), me = useMe(), people = usePeople(), keep = useKeep(), pick = useRef<HTMLInputElement>(null), [busy, setBusy] = useState(false), [wrong, setWrong] = useState(''), [why, setWhy] = useState<string>()
  const job = version.render, film = filmFor(version), first = (id = '') => called(people.get(id)), open = !job || job.status === 'failed' || job.status === 'cancelled'
  const tell = (error: unknown) => setWrong(error instanceof RenderError && isKnown(error.code) ? fill(t[FAULT[error.code]], { name: error.about ?? '', s: seconds(job?.plan.seconds ?? 0) }) : t.fileOther)
  // The piece is looked up again: an upload takes a while, and somebody may have written on it since.
  const latest = () => box.one('clip', clip.id) ?? clip
  const write = (step: (now: ClipVersion) => Partial<ClipVersion>) => {
    const piece = latest(), now = piece.versions.find((one) => one.id === version.id)
    if (!now) return
    try { const part = step(now); setWrong(''); setWhy(undefined); onUpdate({ versions: piece.versions.map((one) => (one.id === now.id ? { ...one, ...part } : one)) }) } catch (error) { tell(error) }
  }
  const step = (to: (job: ClipRender) => ClipRender) => write((now) => (now.render ? { render: to(now.render) } : {}))
  const bring = async (file: File | undefined) => {
    if (!file || !job) return
    setBusy(true); setWrong('')
    try {
      const seen = await lookInto(file), id = `up-${newId().slice(0, 8)}`, output = { file: id, type: file.type, bytes: file.size, sha: await sha256Blob(file), ...(seen?.seconds ? { seconds: seen.seconds } : {}) }
      // Held against the cut before it is sent, so a wrong film is not kept.
      filmOf(output, job.plan)
      const got = await keep(clip.id, id, file, file.name)
      write((now) => (now.render ? { render: finishRender(now.render, { clip: clip.id, worker: me.id, at: Date.now(), output }), file: id, ...(got.still && !now.poster ? { poster: got.still } : {}) } : {}))
    } catch (error) { tell(error) } finally { setBusy(false) }
  }
  const way = open ? inTheWay(clip, version) : undefined
  const line = film ? fill(t.fileDone, { s: mmss(film.seconds), who: first(job!.worker) })
    : job?.status === 'queued' ? fill(t.fileAsked, { who: first(job.by), d: when(job.at) })
      : job?.status === 'rendering' ? fill(job.worker === me.id ? t.fileMine : t.fileTaken, { who: first(job.worker), d: when(job.started!) })
        : job?.status === 'failed' ? fill(t.fileFailed, { who: first(job.worker), why: job.why ?? '' })
          : job?.status === 'cancelled' ? fill(t.fileStopped, { who: first(job.stopped) }) : t.fileNone

  return (
    <section className="ws-st-since ws-st-file" data-state={job?.status ?? 'none'}>
      <h2>{t.fileHead}</h2>
      <p>{line}</p>
      {way && isKnown(way.code) ? <p className="ws-st-small">{fill(t[FAULT[way.code]], { name: way.about ?? '', s: '' })}</p> : null}
      {wrong ? <p role="alert">{wrong}</p> : null}
      {why !== undefined ? <form onSubmit={(event) => { event.preventDefault(); if (why.trim()) step((now) => failRender(now, { clip: clip.id, worker: me.id, at: Date.now(), why: why.trim() })) }}><Input autoFocus aria-label={t.fileWhy} placeholder={t.fileWhy} maxLength={300} value={why} onChange={(event) => setWhy(event.target.value)} /><Button type="submit" variant="outline" disabled={!why.trim()}>{t.fileTell}</Button></form> : null}
      <div className="ws-st-acts">
        {open && !way ? <button type="button" className="ws-quiet" onClick={() => write((now) => ({ render: askRender(latest(), now, { id: `job-${newId().slice(0, 8)}`, by: me.id, at: Date.now() }) }))}><Clapperboard size={16} aria-hidden="true" />{t.fileAsk}</button> : null}
        {job?.status === 'queued' ? <button type="button" className="ws-quiet" onClick={() => step((now) => takeRender(now, { clip: clip.id, worker: me.id, at: Date.now() }))}>{t.fileTakeIt}</button> : null}
        {job?.status === 'rendering' && job.worker === me.id ? <>
          <button type="button" className="ws-quiet" disabled={busy} onClick={() => pick.current?.click()}><Upload size={16} aria-hidden="true" />{busy ? t.fileSending : t.fileBring}</button>
          <input ref={pick} type="file" hidden accept={FILM_TYPES.join(',')} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; void bring(file) }} />
          <button type="button" className="ws-quiet" disabled={busy} onClick={() => setWhy(why === undefined ? '' : undefined)}>{t.fileFail}</button>
        </> : null}
        {job?.status === 'queued' || job?.status === 'rendering' ? <button type="button" className="ws-quiet" disabled={busy} onClick={() => step((now) => stopRender(now, { clip: clip.id, by: me.id, at: Date.now() }))}>{t.fileStop}</button> : null}
      </div>
    </section>
  )
}
