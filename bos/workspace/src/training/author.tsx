// uihub: siso:kit-base-ui
import { Button, Checkbox, Input, Select, Textarea } from '@siso-blocks/bos/ui'
import type { Action, Lesson } from './model.ts'
import { Code } from './progress.tsx'
import { useTrainingWords } from './words.ts'

export type Draft = { track?: string; lesson?: Lesson }

export function Author({ draft, send, cancel, roles, teams }: {
  draft: Draft; send: (action: Action) => void; cancel: () => void; roles: string[]; teams: string[]
}) {
  const t = useTrainingWords()
  const { lesson, track } = draft
  const version = (lesson?.version ?? 0) + 1
  return <form className="training-detail" onSubmit={event => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const read = (name: string) => String(form.get(name) ?? '').trim()
    const item = { title: read('title'), code: lesson?.code ?? read('code'), summary: read('summary') }
    if (!track) return send({ type: 'track', track: item })
    send({ type: 'publish', lesson: {
      ...item, track, version, role: read('role'), team: read('team'),
      required: form.has('required'), acknowledgment: form.has('acknowledgment'),
      steps: read('steps').split('\n').map(line => line.trim()).filter(Boolean),
    } })
  }}>
    <h2>{lesson ? t.edit : track ? t.newLesson : t.newTrack}</h2>
    {track && <p><Code value={track} /> · v{version}</p>}
    <label>{t.code}<Input className="notranslate" translate="no" name="code" required readOnly={!!lesson} defaultValue={lesson?.code} /></label>
    <label>{t.title}<Input name="title" required defaultValue={lesson?.title} /></label>
    <label>{t.summary}<Textarea name="summary" required defaultValue={lesson?.summary} /></label>
    {track && <>
      <label>{t.lines}<Textarea name="steps" required defaultValue={lesson?.steps.join('\n')} /></label>
      <p>{t.audience}</p>
      <div className="training-audience">
        <label>{t.role}<Select name="role" defaultValue={lesson?.role}>
          <option value="">—</option>{roles.map(role => <option key={role}>{role}</option>)}
        </Select></label>
        <label>{t.team}<Select name="team" defaultValue={lesson?.team}>
          <option value="">—</option>{teams.map(team => <option key={team}>{team}</option>)}
        </Select></label>
      </div>
      <Checkbox name="required" defaultChecked={lesson?.required ?? true} label={t.required} />
      <Checkbox name="acknowledgment" defaultChecked={lesson?.acknowledgment} label={t.requireAck} />
    </>}
    <div className="training-line">
      <Button type="button" variant="outline" onClick={cancel}>{t.cancel}</Button>
      <Button type="submit">{track ? t.publish : t.add}</Button>
    </div>
  </form>
}
