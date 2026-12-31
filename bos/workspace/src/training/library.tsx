// uihub: siso:kit-base-ui
import { useRef, useState } from 'react'
import { BookOpen, Plus, Users } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { Do } from '../base/do.tsx'
import { Head } from '../base/parts.tsx'
import { Author, type Draft } from './author.tsx'
import { LessonDetail } from './lesson.tsx'
import type { Action, Training } from './model.ts'
import { Status, TeamProgress } from './progress.tsx'
import { useTraining } from './use-training.ts'
import { useTrainingWords } from './words.ts'
import './training.css'

interface Props { data: Training; onChange: (next: Training, action: Action) => void }

export function TrainingLibrary({ data, onChange }: Props) {
  const view = useTraining(data)
  return <LibraryContent key={view.me} view={view} onChange={onChange} />
}

function LibraryContent({ view, onChange }: { view: ReturnType<typeof useTraining>; onChange: Props['onChange'] }) {
  const t = useTrainingWords()
  const { author, tracks, matrix } = view
  const [draft, setDraft] = useState<Draft>()
  const [team, showTeam] = useState(false)
  const [selected, select] = useState('')
  const [error, report] = useState('')
  const detail = useRef<HTMLDivElement>(null)
  const readings = tracks.flatMap(track => track.lessons)
  const current = readings.find(item => item.lesson.code === selected) ?? readings[0]
  function open(next?: Draft) {
    report('')
    setDraft(next)
    showTeam(false)
    requestAnimationFrame(() => detail.current?.focus())
  }
  function send(action: Action) {
    let next: Training
    try { next = view.apply(action) } catch (error) {
      const reason = error instanceof Error ? error.message : ''
      report(reason === 'duplicate' || reason === 'denied' || reason === 'stale' || reason === 'incomplete' ? t[reason] : t.invalid)
      return
    }
    report('')
    onChange(next, action)
    if (action.type === 'publish') select(action.lesson.code)
    if (action.type === 'publish' || action.type === 'track') open()
  }
  return <section className="ws-training">
    <Head title={t.library}>
      {author ? <Do data-quiet="" icon={team ? <BookOpen aria-hidden="true" /> : <Users aria-hidden="true" />} label={team ? t.lessons : t.teamProgress} onClick={() => { report(''); showTeam(!team) }} /> : null}
      {author ? <Do icon={<Plus aria-hidden="true" />} label={t.newTrack} onClick={() => open({})} /> : null}
    </Head>
    {team && author ? <TeamProgress matrix={matrix} /> : <div className="training-layout">
      <nav aria-label={t.lessons}>
        {!tracks.length && <p>{author ? t.empty : t.noLessons}</p>}
        {tracks.map(track => <section key={track.code}>
          <h2>{track.title}</h2>
          <p className="ws-faint">{track.summary}</p>
          {track.lessons.map(item => <button type="button" key={item.lesson.code} className="training-choice"
            aria-current={!draft && current === item ? 'true' : undefined}
            onClick={() => { select(item.lesson.code); open() }}>
            <strong>{item.lesson.title}</strong>
            <span className="training-line">
              {item.lesson.required ? t.required : t.optional}
              {item.mine ? <Status state={item.state} /> : null}
            </span>
          </button>)}
          {author && <Button variant="outline" onClick={() => open({ track: track.code })}>{t.newLesson}</Button>}
        </section>)}
      </nav>
      <div ref={detail} tabIndex={-1}>
        {draft && author ? <Author key={JSON.stringify([draft.track, draft.lesson?.code])} draft={draft}
          roles={view.roles} teams={view.teams} send={send} cancel={() => open()} /> :
          current && <LessonDetail key={JSON.stringify([current.lesson.code, current.lesson.version])}
            reading={current} lang={view.lang} send={send}
            edit={author ? () => open({ track: current.lesson.track, lesson: current.lesson }) : undefined} />}
        {error && <p role="alert">{error}</p>}
      </div>
    </div>}
  </section>
}
