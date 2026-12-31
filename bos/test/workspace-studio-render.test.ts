// The job that makes a cut of Studio into one film file: its steps, whose it is, what counts as the film, and that the server allows nothing else.
// The first four are the tests the pure video-edits unit had, on the live cut of a piece instead of a timeline of its own.
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Clip, ClipVersion, Person } from '../workspace/src/base/model.ts'
import { agency } from '../workspace/src/sample/agency/open.ts'
import { sample } from '../workspace/src/sample.ts'
import { judge } from '../workspace/src/server/sight.ts'
import { EMPTY_STYLE, type EditFile, type EditItem } from '../workspace/src/studio/edit-types.ts'
import {
  RenderError, askRender, driftOf, failRender, filmFor, filmOf, finishRender, planOf, stopRender, takeRender,
  type ClipRender, type RenderFault, type RenderOutput,
} from '../workspace/src/studio/render-jobs.ts'

const T0 = 1_700_000_000_000
const HASH = 'f'.repeat(64)
const refused = (code: RenderFault, run: () => unknown) => {
  let caught: unknown
  try { run() } catch (error) { caught = error }
  expect(caught).toBeInstanceOf(RenderError)
  expect((caught as RenderError).code).toBe(code)
}
const block = (id: string, kind: EditItem['kind'], start: number, duration: number, params: Record<string, unknown> = {}): EditItem => ({
  id, track: kind === 'clip' ? 'video' : kind === 'caption' ? 'text' : 'audio', kind, name: id, start, duration, params, source: 'you', reason: '', enabled: true,
})
const ITEMS = [block('v1', 'clip', 0, 5, { mediaId: 's1' }), block('v2', 'clip', 5, 7, { angle: 'hands' }), block('c1', 'caption', 1, 4, { text: 'Spring' }), block('m1', 'music', 0, 12)]
const cutOf = (items: EditItem[] = ITEMS, over: Partial<EditFile> = {}): EditFile => ({ file: 'cut.json', version: 1, title: 'Cut', duration: 12, ratio: '9:16', strength: 'more', style: structuredClone(EMPTY_STYLE), cuts: [], items: structuredClone(items), ...over })
const pieceOf = (edit: EditFile = cutOf(), over: Partial<Clip> = {}): Clip => ({
  id: 'piece-a', title: 'Spring launch', kind: 'short', ratio: '9:16', state: 'cutting', for: { of: 'row', id: 'client-alpha' }, remarks: [], approvals: [], by: 'editor', at: T0, made: T0,
  shots: [{ id: 's1', order: 1, label: 'Hook', frame: 'close', kept: true, file: 'up-1', sha: 'a'.repeat(64) }, { id: 's2', order: 2, label: 'Hands', frame: 'hands', kept: true, file: 'up-2' }],
  versions: [{ id: 'v-1', label: '1', n: 1, edit, duration: edit.duration, by: 'editor', at: T0 }], ...over,
})
const FILM: RenderOutput = { file: 'up-film', type: 'video/mp4', bytes: 8_000_000, sha: HASH, seconds: 12.04 }
const ask = (piece = pieceOf()) => askRender(piece, piece.versions[0]!, { id: 'job-1', by: 'editor', at: T0 })
const taken = (piece = pieceOf()) => takeRender(ask(piece), { clip: piece.id, worker: 'worker-1', at: T0 + 2_000 })

describe('the job that makes a cut into a film', () => {
  it('plans a whole cut, the same way every time, and runs queued -> rendering -> finished', () => {
    const job = ask()
    expect(job).toMatchObject({ clip: 'piece-a', version: 'v-1', status: 'queued', by: 'editor', at: T0, plan: { seconds: 12, shots: 2 } })
    expect(job.plan.digest).toMatch(/^plan_[0-9a-f]{16}$/)
    expect(ask().plan.digest).toBe(job.plan.digest)
    // Another cut, or the same cut from another take, is another plan.
    expect(planOf(pieceOf(), { edit: cutOf([ITEMS[0]!, { ...ITEMS[1]!, duration: 6 }]) }).digest).not.toBe(job.plan.digest)
    const again = pieceOf(); again.shots[0]!.file = 'up-9'
    expect(planOf(again, again.versions[0]!).digest).not.toBe(job.plan.digest)

    const going = takeRender(job, { clip: 'piece-a', worker: 'worker-1', at: T0 + 5_000 })
    expect(going).toMatchObject({ status: 'rendering', worker: 'worker-1', started: T0 + 5_000 })
    const done = finishRender(going, { clip: 'piece-a', worker: 'worker-1', at: T0 + 45_000, output: FILM })
    expect(done).toMatchObject({ status: 'finished', output: FILM, ended: T0 + 45_000, plan: job.plan })
  })

  it('refuses a take and a job of another piece, so of another client', () => {
    const foreign = pieceOf(cutOf([block('v1', 'clip', 0, 12, { mediaId: 'take-of-beta', angle: 'close' })]))
    refused('take', () => ask(foreign))
    const job = ask()
    refused('foreign', () => takeRender(job, { clip: 'piece-beta', worker: 'worker-1', at: T0 + 1 }))
    refused('foreign', () => stopRender(job, { clip: 'piece-beta', by: 'beta-user', at: T0 + 1 }))
    const going = taken()
    refused('foreign', () => finishRender(going, { clip: 'piece-beta', worker: 'worker-1', at: T0 + 9_000, output: FILM }))
    refused('foreign', () => failRender(going, { clip: 'piece-beta', worker: 'worker-1', at: T0 + 9_000, why: 'no' }))
  })

  it('refuses an empty cut, blocks outside the film, shots over each other, a name used twice and a take that is not filmed', () => {
    const plan = (items: EditItem[], over: Partial<EditFile> = {}) => () => ask(pieceOf(cutOf(items, over)))
    refused('empty', plan([]))
    refused('empty', plan([ITEMS[2]!]))
    refused('empty', plan([{ ...ITEMS[0]!, enabled: false }]))
    refused('empty', () => planOf(pieceOf(), { edit: undefined }))
    for (const wrong of [block('v1', 'clip', 0, 0, { mediaId: 's1' }), block('v1', 'clip', -1, 4, { mediaId: 's1' }), block('v1', 'clip', 0, Number.NaN, { mediaId: 's1' }), block('v1', 'clip', 6, 9, { mediaId: 's1' })]) refused('range', plan([wrong]))
    refused('range', plan([ITEMS[0]!, block('c1', 'caption', 10, 4)]))
    refused('range', plan(ITEMS, { duration: 5 * 60 * 60 }))
    refused('overlap', plan([ITEMS[0]!, block('v2', 'clip', 4, 5, { mediaId: 's2' })]))
    refused('twice', plan([ITEMS[0]!, block('v1', 'caption', 1, 2)]))
    refused('take', plan([block('v1', 'clip', 0, 12, { angle: 'mirror' })]))
    const bare = pieceOf(); delete bare.shots[1]!.file
    refused('unfilmed', () => ask(bare))
  })

  it('keeps to its steps, to whoever took it, and to a film that is really one', () => {
    const queued = ask(), going = taken(), say = { clip: 'piece-a', worker: 'worker-1', at: T0 + 10_000 }
    refused('step', () => finishRender(queued, { ...say, output: FILM }))
    refused('step', () => failRender(queued, { ...say, why: 'not started yet' }))
    refused('step', () => takeRender(going, say))
    refused('worker', () => finishRender(going, { ...say, worker: 'worker-other', output: FILM }))
    refused('worker', () => failRender(going, { ...say, worker: 'worker-other', why: 'not mine' }))
    refused('clock', () => takeRender(queued, { ...say, at: T0 - 1 }))
    refused('clock', () => finishRender(going, { ...say, at: T0 + 1_000, output: FILM }))
    refused('clock', () => failRender(going, { ...say, at: 1.5, why: 'x' }))
    refused('input', () => failRender(going, { ...say, why: '  ' }))

    refused('file', () => finishRender(going, { ...say, output: undefined }))
    for (const bad of [{ file: '../escape.mp4' }, { bytes: 0 }, { bytes: 20 * 1024 ** 3 }, { sha: 'short' }, { type: 'image/png' }]) refused('file', () => finishRender(going, { ...say, output: { ...FILM, ...bad } }))
    for (const seconds of [0, Number.NaN, 10, 14, undefined]) refused('length', () => finishRender(going, { ...say, output: { ...FILM, seconds } as Partial<RenderOutput> }))
    expect(driftOf(12)).toBe(1); expect(driftOf(600)).toBe(12)
    expect(filmOf({ ...FILM, seconds: 12.9 }, going.plan).seconds).toBe(12.9)

    // Finished, failed and stopped are ends.
    const ends = [finishRender(going, { ...say, output: FILM }), failRender(going, { ...say, why: 'The take is cut off' }), stopRender(going, { clip: 'piece-a', by: 'editor', at: T0 + 10_000 }), stopRender(queued, { clip: 'piece-a', by: 'editor', at: T0 + 1 })]
    expect(ends.map((one) => one.status)).toEqual(['finished', 'failed', 'cancelled', 'cancelled'])
    expect(ends[1]!.why).toBe('The take is cut off')
    for (const end of ends) {
      refused('step', () => takeRender(end, { ...say, at: T0 + 20_000 }))
      refused('step', () => finishRender(end, { ...say, at: T0 + 20_000, output: FILM }))
      refused('step', () => failRender(end, { ...say, at: T0 + 20_000, why: 'late' }))
      refused('step', () => stopRender(end, { clip: 'piece-a', by: 'editor', at: T0 + 20_000 }))
    }
    // One job at a time; after a failure a new one, under another id and not before the last one ended.
    const piece = pieceOf(), next = (render: ClipRender, id: string, at = T0 + 30_000) => () => askRender(piece, { ...piece.versions[0]!, render }, { id, by: 'editor', at })
    for (const busy of [queued, going, ends[0]!]) refused('step', next(busy, 'job-2'))
    refused('twice', next(ends[1]!, 'job-1'))
    refused('clock', next(ends[1]!, 'job-2', T0))
    expect(next(ends[1]!, 'job-2')()).toMatchObject({ id: 'job-2', status: 'queued' })
  })

  it('calls a film made only when the job is finished and the version holds that very film', () => {
    const cut = pieceOf().versions[0]!, done = finishRender(taken(), { clip: 'piece-a', worker: 'worker-1', at: T0 + 9_000, output: FILM })
    for (const render of [undefined, ask(), taken()]) expect(filmFor({ ...cut, file: 'up-film', ...(render ? { render } : {}) })).toBeUndefined()
    expect(filmFor({ ...cut, render: done })).toBeUndefined()
    expect(filmFor({ ...cut, file: 'up-film', render: done })).toEqual(FILM)
  })
})

describe('the server and the job', () => {
  /** A business with one piece, its owner as `ana` and somebody else, and what the server says of a change by one of them. */
  function open() {
    const held = sample(); held.consent = []
    const box = new Box(memorySource(), held), ana = box.me, ben = 'p-ben'
    box.put('person', { ...box.one('person', ana)!, id: ben, name: 'Ben', access: 'member', roles: [] } as Person)
    const piece = box.put('clip', { ...pieceOf(), for: undefined, by: ana } as Clip)
    const say = (who: string, was: Clip, part: Partial<ClipVersion>, clip: Partial<Clip> = {}) => judge(box, who, { of: 'clip', was, now: { ...was, ...clip, versions: was.versions.map((one, n) => (n ? one : { ...one, ...part })) } })
    const go = (was: Clip, part: Partial<ClipVersion>) => box.put('clip', { ...was, versions: was.versions.map((one, n) => (n ? one : { ...one, ...part })) })
    const film = (of = 'clip/piece-a', id = 'up-film') => box.put('file', { id, name: 'film.mp4', folder: null, type: 'video/mp4', size: FILM.bytes, by: ben, at: T0, of })
    return { box, ana, ben, piece, say, go, film }
  }

  it('lets the whole way through, one step at a time, and plays the film it ends with', () => {
    const { ana, ben, piece, say, go, film } = open(), cut = piece.versions[0]!
    const job = askRender(piece, cut, { id: 'job-1', by: ana, at: T0 })
    expect(say(ana, piece, { render: job })).toBe(true)
    const asked = go(piece, { render: job }), going = takeRender(job, { clip: piece.id, worker: ben, at: T0 + 1 })
    expect(say(ben, asked, { render: going })).toBe(true)
    const made = go(asked, { render: going }), done = finishRender(going, { clip: piece.id, worker: ben, at: T0 + 2, output: FILM })
    expect(say(ben, made, { render: done, file: FILM.file })).toBe('fixed') // the film is not kept yet
    film()
    expect(say(ben, made, { render: done, file: FILM.file })).toBe(true)
    const whole = go(made, { render: done, file: FILM.file })
    expect(filmFor(whole.versions[0])).toEqual(FILM)
    // After that everything else about the piece goes on as before, and the film stays.
    expect(say(ana, whole, {}, { title: 'Spring, once more' })).toBe(true)
    expect(say(ana, whole, { file: 'up-other' })).toBe('fixed')
  })

  it('refuses a film nobody made: a step left out, a file put in by hand, or a film of another piece', () => {
    const { ana, ben, piece, say, go, film } = open(), cut = piece.versions[0]!, job = askRender(piece, cut, { id: 'job-1', by: ana, at: T0 })
    const going = takeRender(job, { clip: piece.id, worker: ben, at: T0 + 1 }), done = finishRender(going, { clip: piece.id, worker: ben, at: T0 + 2, output: FILM })
    film('clip/piece-beta')
    expect(say(ben, piece, { render: going })).toBe('fixed')
    expect(say(ben, piece, { render: done, file: FILM.file })).toBe('fixed')
    const asked = go(piece, { render: job })
    expect(say(ben, asked, { render: done, file: FILM.file })).toBe('fixed')
    expect(say(ana, asked, { file: FILM.file })).toBe('fixed')
    const made = go(asked, { render: going })
    expect(say(ben, made, { render: done, file: FILM.file })).toBe('fixed') // kept with another piece
    film()
    expect(say(ben, made, { render: done, file: 'up-other' })).toBe('fixed')
    expect(say(ben, made, { render: { ...done, output: { ...FILM, bytes: 9 } }, file: FILM.file })).toBe('fixed')
    expect(say(ben, made, { render: { ...done, plan: { ...done.plan, seconds: 1 } }, file: FILM.file })).toBe('fixed')
    expect(say(ben, made, { render: done, file: FILM.file })).toBe(true)
  })

  it('holds everybody to their own name, and the cut to what was asked for', () => {
    const { ana, ben, piece, say, go } = open(), cut = piece.versions[0]!, job = askRender(piece, cut, { id: 'job-1', by: ana, at: T0 })
    expect(say(ben, piece, { render: job })).toBe('name')
    const asked = go(piece, { render: job }), going = takeRender(job, { clip: piece.id, worker: ben, at: T0 + 1 })
    expect(say(ana, asked, { render: going })).toBe('name')
    expect(say(ana, asked, { render: undefined })).toBe('fixed')
    expect(say(ana, asked, { edit: cutOf([ITEMS[0]!]) })).toBe('fixed')
    expect(say(ana, asked, {}, { title: 'Another name' })).toBe(true)
    expect(judge(open().box, ana, { of: 'clip', was: asked, now: { ...asked, versions: [] } })).toBe('fixed')
    const made = go(asked, { render: going })
    expect(say(ana, made, { render: failRender(going, { clip: piece.id, worker: ben, at: T0 + 2, why: 'No sound' }) })).toBe('name')
    expect(say(ben, made, { render: failRender(going, { clip: piece.id, worker: ben, at: T0 + 2, why: 'No sound' }) })).toBe(true)
    expect(say(ana, made, { render: stopRender(going, { clip: piece.id, by: ana, at: T0 + 2 }) })).toBe(true)
  })

  it('can be asked for on every made-up cut whose takes are filmed', () => {
    let seen = 0
    for (const clip of agency({}, 'https://media.example').clip ?? []) for (const version of clip.versions) if (version.edit) {
      seen++
      try { expect(planOf(clip, version).shots).toBeGreaterThan(0) } catch (error) { expect(error).toBeInstanceOf(RenderError); expect(['unfilmed', 'take'], `${clip.id} ${version.id}: ${(error as Error).message}`).toContain((error as RenderError).code) }
    }
    expect(seen).toBeGreaterThan(0)
  })
})
