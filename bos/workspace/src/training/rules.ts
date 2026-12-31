// origin: siso build. Read and write against the same roster and the exact lesson version on screen.
import { lineOf } from '../base/line.ts'
import type { Action, Attempt, Lesson, Member, Track, Training } from './model.ts'

export const active = (p: Member) => (p.access === 'member' || p.access === 'owner') && p.left == null && !p.agent && !p.talent
export const assigned = (p: Member, lesson: Lesson) =>
  (!lesson.role || p.role === lesson.role) && (!lesson.team || p.team === lesson.team)

export function access(people: readonly Member[], id: string) {
  const roster = people.filter(active)
  const me = roster.find(person => person.id === id)
  const reports = lineOf([...people]).under.get(id) ?? []
  const team = !me ? [] : me.access === 'owner' ? roster : reports.filter(active)
  return { me, team, author: me?.access === 'owner' || team.length > 0 }
}

function status(history: readonly Attempt[], lesson: Lesson) {
  const current = history.find(item => item.version === lesson.version)
  const previous = history.findLast(item => item.version < lesson.version && item.completedAt != null)
  const state = current?.completedAt != null ? 'complete' : previous ? 'refresh' : current ? 'started' : 'new'
  return { current, previous, state } as const
}

export function trainingView(data: Training, people: readonly Member[], id: string) {
  const { me, team, author } = access(people, id)
  // Index once so each cell only reads this person's attempts for that lesson.
  const byPerson = new Map<string, Map<string, Attempt[]>>()
  for (const item of data.attempts) {
    const lessons = byPerson.get(item.staff) ?? new Map<string, Attempt[]>()
    const history = lessons.get(item.lesson) ?? []
    history.push(item)
    lessons.set(item.lesson, history)
    byPerson.set(item.staff, lessons)
  }
  const result = (staff: string, lesson: Lesson) => status(byPerson.get(staff)?.get(lesson.code) ?? [], lesson)
  const tracks = data.tracks.map(track => {
    const lessons = data.lessons.filter(item => item.track === track.code && (author || (me && assigned(me, item))))
    return { ...track, lessons: lessons.map(lesson => ({
      lesson, mine: !!me && assigned(me, lesson), ...result(id, lesson),
    })) }
  }).filter(track => author || track.lessons.length)
  const matrix = team.map(person => ({
    id: person.id, name: person.name,
    cells: data.lessons.map(lesson => ({
      lesson, result: assigned(person, lesson) ? result(person.id, lesson) : undefined,
    })),
  }))
  return { author, tracks, matrix }
}

function validate(item: Track) {
  if (!item.code.trim() || item.code !== item.code.trim() || !item.title.trim() || !item.summary.trim()) throw Error('invalid')
}

export function applyTraining(data: Training, people: readonly Member[], id: string, action: Action, now = Date.now()): Training {
  const { me, author } = access(people, id)
  if (!me) throw Error('denied')
  if (action.type === 'track' || action.type === 'publish') {
    if (!author) throw Error('denied')
    if (action.type === 'track') {
      validate(action.track)
      if (data.tracks.some(item => item.code === action.track.code)) throw Error('duplicate')
      return { ...data, tracks: [...data.tracks, { ...action.track }] }
    }
    const draft = action.lesson
    validate(draft)
    if (!data.tracks.some(item => item.code === draft.track) || !draft.steps.length || draft.steps.some(step => !step.trim())
      || (!draft.role?.trim() && !draft.team?.trim())) throw Error('invalid')
    const old = data.lessons.find(item => item.code === draft.code)
    if (draft.version !== (old?.version ?? 0) + 1) throw Error(old && draft.version === 1 ? 'duplicate' : 'stale')
    const next = { ...draft, steps: [...draft.steps], role: draft.role?.trim() || undefined, team: draft.team?.trim() || undefined }
    return { ...data, lessons: old ? data.lessons.map(item => item === old ? next : item) : [...data.lessons, next] }
  }

  const lesson = data.lessons.find(item => item.code === action.code)
  if (!lesson || !assigned(me, lesson)) throw Error('denied')
  if (lesson.version !== action.version) throw Error('stale')
  const current = data.attempts.find(item => item.staff === id && item.lesson === lesson.code && item.version === lesson.version)
  if (current?.completedAt != null) return data
  const attempt = current ?? { staff: id, lesson: action.code, version: action.version, startedAt: now, checked: [] }
  let next: Attempt
  if (action.type === 'step') {
    if (!Number.isInteger(action.index) || !lesson.steps[action.index]) throw Error('invalid')
    const checked = new Set<number>(attempt.checked)
    if (action.checked) checked.add(action.index)
    else checked.delete(action.index)
    next = { ...attempt, checked: [...checked] }
  } else {
    if (attempt.checked.length !== lesson.steps.length || (lesson.acknowledgment && action.acknowledged !== true)) throw Error('incomplete')
    next = { ...attempt, completedAt: now, acknowledgedVersion: lesson.version }
  }
  return { ...data, attempts: current ? data.attempts.map(item => item === current ? next : item) : [...data.attempts, next] }
}

export type Library = ReturnType<typeof trainingView>
export type Reading = Library['tracks'][number]['lessons'][number]
