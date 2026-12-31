// uihub: siso:kit-base-ui
import { useState } from 'react'
import { Button, ProgressBar } from '@siso-blocks/bos/ui'
import type { Action, Attempt } from './model.ts'
import type { Reading } from './rules.ts'
import { Code, Status } from './progress.tsx'
import { useTrainingWords } from './words.ts'

function Receipt({ attempt, lang }: { attempt: Attempt; lang: string }) {
  const date = new Date(attempt.completedAt!)
  return <>v{attempt.acknowledgedVersion} · <time dateTime={date.toISOString()}>{date.toLocaleString(lang, { dateStyle: 'medium', timeStyle: 'short' })}</time></>
}

export function LessonDetail({ reading, send, edit, lang }: {
  reading: Reading; send: (action: Action) => void; edit?: () => void; lang: string
}) {
  const t = useTrainingWords()
  const { lesson, state, current, previous, mine } = reading
  const { code, version, steps } = lesson
  const [acknowledged, acknowledge] = useState(false)
  const checked = current?.checked ?? []
  const complete = state === 'complete'
  const ready = checked.length === steps.length
  return <article className="training-detail">
    <header className="training-line">
      <span><Code value={code} /> · v{version} · {lesson.required ? t.required : t.optional}</span>
      {mine && <Status state={state} />}
      {edit && <Button variant="outline" onClick={edit}>{t.edit}</Button>}
    </header>
    <h2>{lesson.title}</h2>
    <p className="ws-faint">{lesson.summary}</p>
    {edit && <p>{[lesson.role, lesson.team].filter(Boolean).join(' · ')}</p>}
    {mine ? <>
      <ProgressBar value={checked.length} max={steps.length} label={`${t.steps} · ${checked.length} / ${steps.length}`} showValue={false} />
      {previous && !complete && <p>{t.previous} <Receipt attempt={previous} lang={lang} /></p>}
    </> : <strong>{t.preview}</strong>}
    <ol>{steps.map((step, index) => <li key={index}>
      <label><input type="checkbox" disabled={!mine || complete} checked={checked.includes(index)}
        onChange={event => {
          acknowledge(false)
          send({ type: 'step', code, version, index, checked: event.target.checked })
        }} />
        <span>{index + 1}. {step}</span>
      </label>
    </li>)}</ol>
    {mine && (complete && current ?
      <p role="status">{t.saved} · <Receipt attempt={current} lang={lang} /></p> :
      <footer>
        {lesson.acknowledgment && <label><input type="checkbox" disabled={!ready} checked={acknowledged && ready}
          onChange={event => acknowledge(event.target.checked)} />{t.confirm}</label>}
        <Button size="lg" disabled={!ready || (lesson.acknowledgment && !acknowledged)}
          onClick={() => send({ type: 'finish', code, version, acknowledged })}>{t.finish}</Button>
      </footer>)}
  </article>
}
