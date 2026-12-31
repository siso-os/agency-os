// origin: siso build. Studio, from an idea to what is posted. The address says where one is: studio, studio/board, studio/week, studio/worked, studio/links,
// studio/new, studio/<piece>, studio/<piece>/edit, studio/<piece>/film, and studio/upload/<key> for somebody without a login.
import { useState } from 'react'
import { Check, Plus, RotateCw, Upload } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { useBox, useMe, useOne } from '../base/box.ts'
import type { Clip } from '../base/model.ts'
import { Do } from '../base/do.tsx'
import { late } from '../base/late.ts'
import { PageTabs } from '../base/list.tsx'
import { NotHere } from '../base/nothing.tsx'
import { Head } from '../base/parts.tsx'
import { go, promised, to } from '../base/words.ts'
import { fill } from '../base/money-say.ts'
import { Board } from './board.tsx'
import { CheckView } from './check.tsx'
import { isLinkOpen, latestVersion } from './engine.ts'
import { FilmView } from './film.tsx'
import { Links } from './links.tsx'
import { NewPiece } from './new.tsx'
import { useFilmQueue, useKeep } from './use-film.ts'
import { useStudio } from './use-studio.ts'
import { Wall } from './wall.tsx'
import { Week } from './week.tsx'
import { useT } from './words.ts'
import { Worked } from './worked.tsx'
import './studio.css'

const Editor = late(() => import('./editor.tsx'))
const TABS = ['board', 'week', 'worked', 'links']
export default function Studio({ path: [at, more] }: { path: string[] }) {
  const t = useT(), me = useMe(), { box, clips, today, coming, change, make, another, bring } = useStudio(t.cannot), tab = !at || TABS.includes(at) ? at ?? 'wall' : undefined, [from, setFrom] = useState('wall'), [day, setDay] = useState('')
  if (tab && tab !== from) setFrom(tab)
  if (at === 'upload' && more) return <UploadDrop clip={clips.find((one) => one.upload?.key === more)} today={today} />
  const piece = tab || at === 'new' ? undefined : clips.find((one) => one.id === at), home = () => (from === 'wall' ? go('studio') : go('studio', from))
  if (piece && more === 'film') return <FilmView clip={piece} onBack={() => go('studio', piece.id)} onUpdateClip={(part) => change(piece.id, part)} />
  if (piece && more === 'edit') return <div className="ws-studio"><Editor clip={piece} latest={latestVersion(piece)} meId={me.id} onBack={() => go('studio', piece.id)} onSaveVersion={(one) => { change(piece.id, { versions: [...piece.versions, one], ...(piece.state === 'out' ? {} : { state: 'check' }) }); go('studio', piece.id) }} /></div>
  if (!tab && !piece && at !== 'new') return <NotHere title={t.notFound} onBack={home} backLabel={t.toWall} />
  const stands = tab ?? from
  return (
    <div className="ws-studio">
      <Head title={t.studio} act={<Do icon={<Plus size={16} aria-hidden="true" />} label={t.newPiece} onClick={() => { setDay(''); go('studio', 'new') }} />} />
      <PageTabs label={t.studio} at={stands} all={[{ id: 'wall', label: t.wall, href: to('studio') }, { id: 'board', label: t.board, href: to('studio', 'board') }, { id: 'week', label: t.week, href: to('studio', 'week') }, { id: 'worked', label: t.worked, href: to('studio', 'worked') }, { id: 'links', label: t.links, href: to('studio', 'links') }]} />
      {stands === 'board' ? <Board clips={clips} today={today} me={me.id} onMove={(id, state) => change(id, { state })} />
        : stands === 'week' ? <Week clips={clips} today={today} me={me.id} onDay={(on) => { setDay(on); go('studio', 'new') }} />
          : stands === 'worked' ? <Worked clips={clips} onUpdate={change} onAnother={another} />
            : stands === 'links' ? <Links clips={clips} today={today} me={me.id} onUpdate={change} />
              : <Wall clips={clips} today={today} me={me.id} coming={coming} onFiles={(files) => void bring(files)} />}
      {at === 'new' ? <NewPiece due={day || today} onClose={home} onMake={make} /> : null}
      {piece ? <CheckView key={piece.id} clip={piece} today={today} onClose={home} onUpdate={(part) => change(piece.id, part)} onAnother={() => another(piece)} onDrop={() => { box.patch('clip', piece.id, { bin: Date.now() }); home() }} /> : null}
    </div>
  )
}

/** For somebody who was sent the way in: what is wanted, one large press, and what has arrived. */
function UploadDrop({ clip, today }: { clip?: Clip; today: string }) {
  const t = useT(), box = useBox(), keep = useKeep(), one = useOne('clip', clip?.id)
  const q = useFilmQueue(async (id, blob, _shot, _sha, _score, name) => { if (!one) return; await keep(one.id, id, blob, name); const now = box.one('clip', one.id); if (now?.upload) box.patch('clip', one.id, { upload: { ...now.upload, count: (now.upload.count ?? 0) + 1 }, at: Date.now() }) }), done = q.queue.filter((each) => each.state === 'done').length, failed = q.queue.some((each) => each.state === 'failed')
  if (!one?.upload || !isLinkOpen(one.upload, today)) return <NotHere title={t.linkClosed} why="locked" />
  return (
    <div className="ws-studio">
      <div className="ws-st-drop">
        <h1>{one.upload.folder ?? one.title}</h1>
        <p>{fill(t.uploadOpenLine, { d: promised(one.upload.until) })}</p>
        <label className="ws-do"><Upload size={16} aria-hidden="true" /><span>{t.sendFiles}</span><input type="file" multiple accept="video/*,image/*" className="sr-only" onChange={(event) => { void q.addFiles([...(event.target.files ?? [])]); event.target.value = '' }} /></label>
        {done ? <p role="status"><Check size={16} aria-hidden="true" /> {fill(done === 1 ? t.arrived1 : t.arrivedN, { n: done })}</p> : null}
        {q.queue.length ? <ul className="ws-st-rows">{q.queue.map((job) => <li key={job.id}><div><b>{job.name}</b><span>{job.state === 'done' ? (q.notes[job.id]?.stripped ? t.stripped : t.uploaded) : job.state === 'failed' ? (job.error || t.failed) : job.throttled ? t.waitingRetry : job.state === 'uploading' ? t.uploading : t.waiting}</span></div>{job.state === 'failed' && job.retryable !== false ? <button type="button" className="ws-quiet" onClick={() => q.retryOne(job.id)}><RotateCw size={14} aria-hidden="true" />{t.retryOne}</button> : null}</li>)}</ul> : null}
        {failed ? <Button variant="outline" onClick={q.retryFailed}><RotateCw aria-hidden="true" />{t.retryFailed}</Button> : null}
      </div>
    </div>
  )
}
