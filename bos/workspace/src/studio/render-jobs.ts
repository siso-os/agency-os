// origin: siso build. One cut made into one film file: asked for, taken by somebody, and then finished, failed or stopped. The page draws the
// buttons from these steps and the server allows no other (`renderChange`), so a cut is never said to be a file that nobody has brought.
// Nothing in the workspace makes the file itself: whoever takes the job makes it, and brings it.
import type { Clip, ClipVersion } from './kinds.ts'
import { same } from '../base/merge.ts'
import { endOf, isLive, shotsOf, strParam } from './edit-ops.ts'
import { clipMedia, type EditFile } from './edit-types.ts'

export type RenderStatus = 'queued' | 'rendering' | 'finished' | 'failed' | 'cancelled'
/** What was asked for: how long the film is, of how many shots, and a mark that is another as soon as the cut or a take of it is. */
export interface RenderPlan { seconds: number; shots: number; digest: string }
/** The film that was brought. All of it is needed, or the job is not finished. */
export interface RenderOutput { file: string; type: string; bytes: number; sha: string; seconds: number }
export interface ClipRender { id: string; clip: string; version: string; status: RenderStatus; plan: RenderPlan; by: string; at: number; worker?: string; started?: number; ended?: number; output?: RenderOutput; why?: string; stopped?: string }

/** `empty`, `range`, `overlap`, `twice`, `take` and `unfilmed` are about the cut; `file` and `length` about the film that was brought. */
export type RenderFault = 'empty' | 'range' | 'overlap' | 'twice' | 'take' | 'unfilmed' | 'foreign' | 'step' | 'worker' | 'clock' | 'input' | 'file' | 'length'
export class RenderError extends Error {
  readonly code: RenderFault
  /** The block of the cut it is about, by its name. */
  readonly about: string | undefined
  constructor(code: RenderFault, message: string, about?: string) { super(message); this.name = 'RenderError'; this.code = code; this.about = about }
}
const no = (code: RenderFault, message: string, about?: string): never => { throw new RenderError(code, message, about) }

export const FILM_TYPES: readonly string[] = ['video/mp4', 'video/webm', 'video/quicktime']
/** Four hours. */
const LONGEST = 4 * 60 * 60, MOST_BYTES = 10 * 1024 ** 3
/** The clock of the line is in thousandths, and a block that was dragged may end a hair later. */
const HAIR = 0.05
/** What a film may be longer or shorter than its cut: encoders end on a whole picture and sound a little later. */
export const driftOf = (seconds: number): number => Math.max(1, seconds * 0.02)

const word = (value: unknown, what: string, most = 128): string => (typeof value === 'string' && value.trim() && value.length <= most && !/[\x00-\x1f\x7f]/.test(value) ? value : no('input', `${what} is missing or not clean`))
const clock = (value: unknown, what: string, from = 0): number => (typeof value === 'number' && Number.isSafeInteger(value) && value >= from ? value : no('clock', `${what} is not a time, or lies before the step it follows`))

/** FNV-1a over 64 bits: the same cut gives the same mark on every machine. It tells two cuts apart, it does not guard a secret. */
function digestOf(value: unknown): string {
  let hash = 0xcbf29ce484222325n
  for (const char of JSON.stringify(value)) hash = ((hash ^ BigInt(char.codePointAt(0)!)) * 0x100000001b3n) & 0xffffffffffffffffn
  return `plan_${hash.toString(16).padStart(16, '0')}`
}
const isFile = (edit: unknown): edit is EditFile => !!edit && typeof edit === 'object' && Array.isArray((edit as EditFile).items)

/** Whether a cut can be made into a film as it stands. Throws the first thing that is in the way. */
export function planOf(clip: Pick<Clip, 'shots'>, version: Pick<ClipVersion, 'edit'>): RenderPlan {
  if (!isFile(version.edit)) return no('empty', 'this version has no cut to make a film from')
  const edit = version.edit, ids = new Set<string>(), live = edit.items.filter((one) => isLive(one, edit.strength)), cuts = shotsOf(live)
  if (!cuts.length) no('empty', 'the cut shows no take at all')
  if (!Number.isFinite(edit.duration) || edit.duration <= 0 || edit.duration > LONGEST) no('range', 'the film has no length, or is over four hours')
  for (const one of live) {
    if (ids.has(word(one.id, 'the id of a block'))) no('twice', `two blocks are called ${one.id}`, one.name)
    ids.add(one.id)
    if (!Number.isFinite(one.start) || !Number.isFinite(one.duration) || one.start < 0 || one.duration <= 0 || endOf(one) > edit.duration + HAIR) no('range', `${one.name} lies outside the film`, one.name)
  }
  const takes = cuts.map((one, n) => {
    const before = cuts[n - 1]
    if (before && one.start < endOf(before) - HAIR) no('overlap', `${one.name} begins before ${before.name} ends`, one.name)
    const named = strParam(one.params, 'mediaId')
    // A take of another piece, so of another client, is never taken for one of this one that has the same angle.
    if (named && !clip.shots.some((shot) => shot.id === named)) no('take', `${one.name} uses a take that is not of this piece`, one.name)
    const shot = clip.shots.find((each) => each.id === clipMedia(one, clip.shots.map(({ id, frame }) => ({ id, angle: frame }))))
    if (!shot) return no('take', `${one.name} has no take`, one.name)
    return shot.file ? `${shot.id}:${shot.file}:${shot.sha ?? ''}` : no('unfilmed', `${shot.label} is not filmed yet`, shot.label)
  })
  return { seconds: edit.duration, shots: cuts.length, digest: digestOf({ ratio: edit.ratio, seconds: edit.duration, items: live, style: edit.style, takes }) }
}

/** Asks for the film of one version. A job that failed or was stopped gives way to a new one, under a new id. */
export function askRender(clip: Pick<Clip, 'id' | 'shots'>, version: Pick<ClipVersion, 'id' | 'edit' | 'render'>, { id, by, at }: { id: string; by: string; at: number }): ClipRender {
  const was = version.render
  if (was && was.status !== 'failed' && was.status !== 'cancelled') no('step', `this version already has a job that is ${was.status}`)
  if (was?.id === id) no('twice', `a job called ${id} was here before`)
  return { id: word(id, 'the id of the job'), clip: clip.id, version: version.id, status: 'queued', plan: planOf(clip, version), by: word(by, 'who asks'), at: clock(at, 'the time it was asked', was ? was.ended ?? was.at : 0) }
}
function mine(job: ClipRender, clip: string): ClipRender { return job.clip === clip ? job : no('foreign', 'this job is of another piece') }
/** The job in the hands of `worker`, or a refusal. */
function held(job: ClipRender, clip: string, worker: string): ClipRender {
  if (mine(job, clip).status !== 'rendering') no('step', `the job is ${job.status}, and nobody is making the film`)
  return job.worker === word(worker, 'who makes it') ? job : no('worker', 'somebody else took this job')
}
export function takeRender(job: ClipRender, { clip, worker, at }: { clip: string; worker: string; at: number }): ClipRender {
  if (mine(job, clip).status !== 'queued') no('step', `the job is ${job.status}, and cannot be taken`)
  return { ...job, status: 'rendering', worker: word(worker, 'who makes it'), started: clock(at, 'the time it was taken', job.at) }
}
/** What was brought, held against what was asked. */
export function filmOf(output: Partial<RenderOutput> | null | undefined, plan: RenderPlan): RenderOutput {
  if (!output) return no('file', 'no film was brought')
  const { file, type, bytes, sha, seconds } = output
  if (typeof file !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(file) || file.includes('..')) return no('file', 'the film is not kept here')
  if (!type || !FILM_TYPES.includes(type)) return no('file', 'that is no MP4, WebM or MOV film')
  if (!Number.isSafeInteger(bytes) || bytes! <= 0 || bytes! > MOST_BYTES) return no('file', 'the film is empty or too large')
  if (typeof sha !== 'string' || !/^[0-9a-f]{64}$/.test(sha)) return no('file', 'the film has no checksum')
  if (!Number.isFinite(seconds) || seconds! <= 0) return no('length', 'the length of the film could not be read')
  if (Math.abs(seconds! - plan.seconds) > driftOf(plan.seconds)) return no('length', `the film lasts ${seconds} seconds and the cut ${plan.seconds}`)
  return { file, type, bytes: bytes!, sha, seconds: seconds! }
}
export function finishRender(job: ClipRender, { clip, worker, at, output }: { clip: string; worker: string; at: number; output: Partial<RenderOutput> | null | undefined }): ClipRender {
  const now = held(job, clip, worker)
  return { ...now, status: 'finished', ended: clock(at, 'the time it ended', now.started), output: filmOf(output, now.plan) }
}
export function failRender(job: ClipRender, { clip, worker, at, why }: { clip: string; worker: string; at: number; why: string }): ClipRender {
  const now = held(job, clip, worker)
  return { ...now, status: 'failed', ended: clock(at, 'the time it ended', now.started), why: word(why, 'what went wrong', 300).trim() }
}
export function stopRender(job: ClipRender, { clip, by, at }: { clip: string; by: string; at: number }): ClipRender {
  const now = mine(job, clip)
  if (now.status !== 'queued' && now.status !== 'rendering') no('step', `the job is already ${now.status}`)
  return { ...now, status: 'cancelled', stopped: word(by, 'who stops it'), ended: clock(at, 'the time it was stopped', now.started ?? now.at) }
}

/** The film of a version, once it is there: only then may a page call it made. */
export const filmFor = (version: ClipVersion | undefined): RenderOutput | undefined => (version?.render?.status === 'finished' && version.file === version.render.output?.file ? version.render.output : undefined)

interface Kept { of?: string; type: string; size: number }
/** The rule of the kind: every change to a job is one step of the above, by whoever is signed in, and its cut stays as it was asked for.
 *  A finished job names a film that is kept with this same piece. What is said of its length and checksum is the word of the browser that brought it. */
export function renderChange(was: Clip | null | undefined, now: Clip, who: string, kept: (id: string) => Kept | null | undefined): 'fixed' | 'name' | undefined {
  // A piece that is thrown away takes its jobs along; a version that had one stays, so nobody can take back what was said of it.
  if (was?.versions.some((one) => one.render && !now.versions.some((each) => each.id === one.id))) return 'fixed'
  for (const cut of now.versions) {
    const old = was?.versions.find((one) => one.id === cut.id), before = old?.render, job = cut.render
    if (!before && !job) continue
    if (!job || (old && !same(old.edit, cut.edit))) return 'fixed'
    if (same(before, job)) { if (old!.file !== cut.file || old!.url !== cut.url) return 'fixed'; continue }
    try {
      let next: ClipRender, by: string | undefined
      const at = job.ended as number, clip = now.id
      if (job.status === 'queued') { by = job.by; next = askRender(now, { ...cut, ...(before ? { render: before } : { render: undefined }) }, { id: job.id, by: who, at: job.at }) }
      else if (!before) return 'fixed'
      else if (job.status === 'rendering') { by = job.worker; next = takeRender(before, { clip, worker: who, at: job.started as number }) }
      else if (job.status === 'cancelled') { by = job.stopped; next = stopRender(before, { clip, by: who, at }) }
      else {
        by = job.worker
        next = job.status === 'failed' ? failRender(before, { clip, worker: who, at, why: job.why as string }) : finishRender(before, { clip, worker: who, at, output: job.output })
      }
      if (by !== who) return 'name'
      if (!same(next, job)) return 'fixed'
      if (next.output) {
        const film = kept(next.output.file)
        if (!film || film.of !== `clip/${now.id}` || film.type !== next.output.type || film.size !== next.output.bytes || cut.file !== next.output.file) return 'fixed'
      } else if (old ? old.file !== cut.file || old.url !== cut.url : cut.file || cut.url) return 'fixed'
    } catch (error) {
      if (error instanceof RenderError) return error.code === 'worker' ? 'name' : 'fixed'
      throw error
    }
  }
}
