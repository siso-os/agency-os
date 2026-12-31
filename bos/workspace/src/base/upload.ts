// Shared resilient upload queue: isolated per-file failures, 429 Retry-After backoff,
// SHA-256 deduplication, per-file and batch retry, and reload holds while uploads run.
import { sniff } from '../server/bytes.ts'
import { useCallback, useEffect, useRef, useState } from 'react'
import { holdReload } from './hold.ts'
import { newId } from './model.ts'

export type QueueItemState = 'waiting' | 'uploading' | 'done' | 'failed'

export interface UploadJob {
  id: string
  shotId?: string
  name: string
  size: number
  sha: string
  /** Scope for deduplication (e.g. folder id). */
  scope?: string
  state: QueueItemState
  error?: string
  /** True while waiting out an HTTP 429 Retry-After pause. */
  throttled?: boolean
  /** False for permanent client-side validation errors (e.g. file over size limit). */
  retryable?: boolean
  tries: number
}

export interface UploadPayload<M = unknown, E = unknown> {
  id: string
  file: File
  blob: Blob
  sha: string
  scope: string
  shotId?: string
  meta?: M
  extra?: E
}

export interface UploadSnapshot<E = unknown> {
  queue: UploadJob[]
  extras: Record<string, E>
  deduped: number
  busy: boolean
}

/** Add a job unless the same SHA-256 is already queued, uploading, or done in the same scope. */
export function enqueueUpload(
  queue: readonly UploadJob[],
  next: Omit<UploadJob, 'state' | 'tries'>,
): UploadJob[] {
  const scope = next.scope ?? ''
  if (
    queue.some(
      (j) =>
        j.sha === next.sha
        && (j.scope ?? '') === scope
        && (j.state === 'done' || j.state === 'uploading' || j.state === 'waiting'),
    )
  ) {
    return queue.slice()
  }
  return [...queue, { ...next, state: 'waiting', tries: 0 }]
}

/** Next single job to run sequentially (returns null if one is already uploading). */
export function nextUpload(queue: readonly UploadJob[]): UploadJob | null {
  if (queue.some((j) => j.state === 'uploading')) return null
  return queue.find((j) => j.state === 'waiting') ?? null
}

/** Up to `concurrency` waiting jobs, optionally smallest first so tiny photos never wait behind large videos. */
export function nextUploads(queue: readonly UploadJob[], concurrency = 1, smallestFirst = false): UploadJob[] {
  const active = queue.filter((j) => j.state === 'uploading').length
  const slots = Math.max(0, concurrency - active)
  if (slots === 0) return []
  const waiting = queue.filter((j) => j.state === 'waiting')
  const ordered = smallestFirst ? [...waiting].sort((a, b) => a.size - b.size) : waiting
  return ordered.slice(0, slots)
}

/** Reset every retryable failed job back to waiting. */
export function retryFailedUploads(queue: readonly UploadJob[]): UploadJob[] {
  return queue.map((j) =>
    j.state === 'failed' && j.retryable !== false
      ? { ...j, state: 'waiting', error: undefined, throttled: false }
      : j,
  )
}

/** Reset a single failed job back to waiting so a person can try just one file again. */
export function retryOneUpload(queue: readonly UploadJob[], id: string): UploadJob[] {
  return queue.map((j) =>
    j.id === id && j.state === 'failed' && j.retryable !== false
      ? { ...j, state: 'waiting', error: undefined, throttled: false }
      : j,
  )
}

/** Remove a job that is not currently uploading. */
export function removeUpload(queue: readonly UploadJob[], id: string): UploadJob[] {
  return queue.filter((j) => j.id !== id || j.state === 'uploading')
}

export async function sha256Blob(blob: Blob): Promise<string> {
  const bytes = await blob.arrayBuffer()
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const hash = await crypto.subtle.digest('SHA-256', bytes)
    return Array.from(new Uint8Array(hash), (b) => b.toString(16).padStart(2, '0')).join('')
  }
  // Fallback deterministic content fingerprint when Web Crypto subtle is unavailable.
  const view = new Uint8Array(bytes)
  let h1 = 0x811c9dc5
  let h2 = 0x01000193
  for (let i = 0; i < view.length; i++) {
    const b = view[i]!
    h1 = Math.imul(h1 ^ b, 0x01000193) >>> 0
    h2 = Math.imul(h2 ^ (b + i), 0x85ebca6b) >>> 0
  }
  return `len-${view.length}-${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`
}

export function isRateLimited(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { status?: unknown }).status === 429
}

export function rateLimitWaitMs(error: unknown, fallbackMs = 20_000, now = Date.now()): number {
  if (typeof error === 'object' && error !== null) {
    const retryAfter = (error as { retryAfter?: unknown }).retryAfter
    if (typeof retryAfter === 'number' && Number.isFinite(retryAfter) && retryAfter >= 0) return retryAfter
    const until = (error as { until?: unknown }).until
    if (typeof until === 'number' && Number.isFinite(until) && until > now) return until - now
  }
  return fallbackMs
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms) })

export async function withRateLimitRetry<T>(
  run: () => Promise<T>,
  options: {
    maxTries?: number
    fallbackWaitMs?: number
    sleep?: (ms: number) => Promise<void>
    onWait?: (waitMs: number, attempt: number) => void
  } = {},
): Promise<T> {
  const maxTries = options.maxTries ?? 6
  const fallbackWaitMs = options.fallbackWaitMs ?? 20_000
  const sleep = options.sleep ?? defaultSleep
  for (let attempt = 1; ; attempt++) {
    try {
      return await run()
    } catch (error) {
      if (!isRateLimited(error) || attempt >= maxTries) throw error
      const waitMs = rateLimitWaitMs(error, fallbackWaitMs)
      options.onWait?.(waitMs, attempt)
      await sleep(waitMs)
    }
  }
}

export interface UploadQueueOptions<M = unknown, E = unknown> {
  send: (item: UploadPayload<M, E>) => Promise<void>
  prepare?: (file: File, meta?: M) => Promise<{ blob: Blob; sha?: string; extra?: E }>
  validate?: (file: File, meta?: M) => string | null
  alreadySent?: (sha: string, scope: string, file: File) => boolean
  concurrency?: number
  smallestFirst?: boolean
  maxRateLimitTries?: number
  fallbackRateLimitMs?: number
  sleep?: (ms: number) => Promise<void>
  autoRetryOnline?: boolean
  resetDoneOnAdd?: boolean
  onDone?: (job: UploadJob, item: UploadPayload<M, E>) => void
  onError?: (job: UploadJob, error: unknown) => void
  onChange?: (snapshot: UploadSnapshot<E>) => void
}

export interface UploadQueueController<M = unknown, E = unknown> {
  addFiles(files: Iterable<File> | null | undefined, options?: { scope?: string; shotId?: string; meta?: M }): Promise<void>
  retryOne(id: string): void
  retryFailed(): void
  remove(id: string): void
  clearDone(): void
  snapshot(): UploadSnapshot<E>
  settled(): Promise<void>
  dispose(): void
}

export function createUploadQueue<M = unknown, E = unknown>(
  options: UploadQueueOptions<M, E>,
): UploadQueueController<M, E> {
  const concurrency = Math.max(1, options.concurrency ?? 1)
  const smallestFirst = options.smallestFirst ?? false

  let queue: UploadJob[] = []
  let extras: Record<string, E> = {}
  let deduped = 0
  let disposed = false
  let releaseReload: (() => void) | null = null
  const payloads = new Map<string, UploadPayload<M, E>>()
  const sentKeys = new Set<string>()
  const running = new Set<Promise<void>>()
  const waiters: (() => void)[] = []

  const isBusy = () => queue.some((j) => j.state === 'waiting' || j.state === 'uploading')

  const syncReloadHold = () => {
    const busy = !disposed && isBusy()
    if (busy && !releaseReload) releaseReload = holdReload()
    else if (!busy && releaseReload) { releaseReload(); releaseReload = null }
  }

  const snap = (): UploadSnapshot<E> => ({ queue, extras, deduped, busy: isBusy() })

  const emit = () => {
    syncReloadHold()
    options.onChange?.(snap())
    if (running.size === 0 && !queue.some((j) => j.state === 'waiting')) {
      for (const done of waiters.splice(0)) done()
    }
  }

  const patchJob = (id: string, part: Partial<UploadJob>) => {
    queue = queue.map((j) => (j.id === id ? { ...j, ...part } : j))
    emit()
  }

  const pump = () => {
    if (disposed) return
    const next = nextUploads(queue, concurrency, smallestFirst)
    for (const job of next) {
      const payload = payloads.get(job.id)
      if (!payload) {
        patchJob(job.id, { state: 'failed', error: 'File is no longer available', retryable: false })
        continue
      }
      patchJob(job.id, { state: 'uploading', tries: job.tries + 1, error: undefined, throttled: false })
      const task = (async () => {
        try {
          await withRateLimitRetry(() => options.send(payload), {
            maxTries: options.maxRateLimitTries,
            fallbackWaitMs: options.fallbackRateLimitMs,
            sleep: options.sleep,
            onWait: () => { patchJob(job.id, { throttled: true }) },
          })
          sentKeys.add(`${payload.scope}:${payload.sha}`)
          const finished: UploadJob = { ...queue.find((j) => j.id === job.id)!, state: 'done', error: undefined, throttled: false }
          patchJob(job.id, { state: 'done', error: undefined, throttled: false })
          options.onDone?.(finished, payload)
        } catch (error) {
          const message = error instanceof Error ? error.message : String(error)
          const failedJob: UploadJob = { ...queue.find((j) => j.id === job.id)!, state: 'failed', error: message, throttled: false }
          patchJob(job.id, { state: 'failed', error: message, throttled: false })
          options.onError?.(failedJob, error)
        }
      })()
      running.add(task)
      void task.finally(() => {
        running.delete(task)
        pump()
        if (running.size === 0 && !queue.some((j) => j.state === 'waiting')) {
          syncReloadHold()
          for (const done of waiters.splice(0)) done()
        }
      })
    }
  }

  const retryFailed = () => {
    const next = retryFailedUploads(queue)
    if (next.every((j, i) => j === queue[i])) return
    queue = next
    emit()
    pump()
  }

  const onOnline = () => { if (!disposed) retryFailed() }
  if (options.autoRetryOnline !== false && typeof window !== 'undefined') {
    window.addEventListener('online', onOnline)
  }

  return {
    async addFiles(files, addOpts) {
      const list = [...(files ?? [])]
      if (!list.length || disposed) return
      const scope = addOpts?.scope ?? ''
      if (options.resetDoneOnAdd && queue.length > 0 && queue.every((j) => j.state === 'done')) {
        for (const j of queue) payloads.delete(j.id)
        queue = []
        extras = {}
      }

      for (const file of list) {
        if (disposed) break
        const id = `up-${newId().slice(0, 8)}`
        const invalid = options.validate?.(file, addOpts?.meta)
        if (invalid) {
          const bad: UploadJob = {
            id,
            ...(addOpts?.shotId ? { shotId: addOpts.shotId } : {}),
            ...(scope ? { scope } : {}),
            name: file.name,
            size: file.size,
            sha: `invalid-${id}`,
            state: 'failed',
            error: invalid,
            retryable: false,
            tries: 0,
          }
          queue = [...queue, bad]
          emit()
          options.onError?.(bad, new Error(invalid))
          continue
        }

        const rawSha = await sha256Blob(file)
        const key = `${scope}:${rawSha}`
        if (sentKeys.has(key) || options.alreadySent?.(rawSha, scope, file)) {
          deduped += 1
          emit()
          continue
        }

        const prepared = options.prepare ? await options.prepare(file, addOpts?.meta) : { blob: file as Blob }
        const sha = prepared.sha ?? rawSha
        const nextQueue = enqueueUpload(queue, {
          id,
          ...(addOpts?.shotId ? { shotId: addOpts.shotId } : {}),
          ...(scope ? { scope } : {}),
          name: file.name,
          size: prepared.blob.size,
          sha,
        })
        if (nextQueue.length === queue.length) {
          deduped += 1
          emit()
          continue
        }
        payloads.set(id, {
          id,
          file,
          blob: prepared.blob,
          sha,
          scope,
          ...(addOpts?.shotId ? { shotId: addOpts.shotId } : {}),
          ...(addOpts?.meta !== undefined ? { meta: addOpts.meta } : {}),
          ...(prepared.extra !== undefined ? { extra: prepared.extra } : {}),
        })
        if (prepared.extra !== undefined) extras = { ...extras, [id]: prepared.extra }
        queue = nextQueue
        emit()
        pump()
      }
    },
    retryOne(id: string) {
      const next = retryOneUpload(queue, id)
      if (next.every((j, i) => j === queue[i])) return
      queue = next
      emit()
      pump()
    },
    retryFailed,
    remove(id: string) {
      const next = removeUpload(queue, id)
      if (next.length === queue.length) return
      payloads.delete(id)
      queue = next
      emit()
    },
    clearDone() {
      const keep: UploadJob[] = []
      for (const j of queue) {
        if (j.state === 'done') payloads.delete(j.id)
        else keep.push(j)
      }
      queue = keep
      emit()
    },
    snapshot: snap,
    settled() {
      if (running.size === 0 && !queue.some((j) => j.state === 'waiting')) return Promise.resolve()
      return new Promise<void>((resolve) => { waiters.push(resolve) })
    },
    dispose() {
      if (disposed) return
      disposed = true
      if (options.autoRetryOnline !== false && typeof window !== 'undefined') {
        window.removeEventListener('online', onOnline)
      }
      if (releaseReload) { releaseReload(); releaseReload = null }
    },
  }
}

/** React hook wrapping `createUploadQueue` with live ref callbacks so long batches outlive re-renders. */
export function useUploadQueue<M = unknown, E = unknown>(
  options: Omit<UploadQueueOptions<M, E>, 'onChange'>,
) {
  const optsRef = useRef(options)
  optsRef.current = options

  const [state, setState] = useState<UploadSnapshot<E>>({ queue: [], extras: {}, deduped: 0, busy: false })
  const ctrlRef = useRef<UploadQueueController<M, E> | null>(null)

  useEffect(() => {
    const ctrl = createUploadQueue<M, E>({
      send: (item) => optsRef.current.send(item),
      prepare: (file, meta) => optsRef.current.prepare ? optsRef.current.prepare(file, meta) : Promise.resolve({ blob: file as Blob }),
      validate: (file, meta) => optsRef.current.validate?.(file, meta) ?? null,
      alreadySent: (sha, scope, file) => optsRef.current.alreadySent?.(sha, scope, file) ?? false,
      concurrency: options.concurrency,
      smallestFirst: options.smallestFirst,
      maxRateLimitTries: options.maxRateLimitTries,
      fallbackRateLimitMs: options.fallbackRateLimitMs,
      sleep: options.sleep,
      autoRetryOnline: options.autoRetryOnline,
      resetDoneOnAdd: options.resetDoneOnAdd,
      onDone: (job, item) => optsRef.current.onDone?.(job, item),
      onError: (job, err) => optsRef.current.onError?.(job, err),
      onChange: (next) => setState(next),
    })
    ctrlRef.current = ctrl
    return () => {
      ctrl.dispose()
      if (ctrlRef.current === ctrl) ctrlRef.current = null
    }
  }, [options.concurrency, options.smallestFirst, options.autoRetryOnline, options.resetDoneOnAdd])

  const addFiles = useCallback(
    (files: Iterable<File> | null | undefined, addOpts?: { scope?: string; shotId?: string; meta?: M }) =>
      ctrlRef.current?.addFiles(files, addOpts) ?? Promise.resolve(),
    [],
  )
  const retryOne = useCallback((id: string) => ctrlRef.current?.retryOne(id), [])
  const retryFailed = useCallback(() => ctrlRef.current?.retryFailed(), [])
  const remove = useCallback((id: string) => ctrlRef.current?.remove(id), [])
  const clearDone = useCallback(() => ctrlRef.current?.clearDone(), [])

  return {
    queue: state.queue,
    extras: state.extras,
    deduped: state.deduped,
    busy: state.busy,
    addFiles,
    retryOne,
    retryFailed,
    remove,
    clearDone,
  }
}

/** The server chooses the policy. Only media and archives may raise the small-file ceiling. */
const MiB = 1024 * 1024
const imageTypes = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' }
const documents = { ...imageTypes, pdf: 'application/pdf' }
const videoTypes = { mp4: 'video/mp4', webm: 'video/webm', mov: 'video/quicktime' }
const formats = {
  avatar: imageTypes, receipt: documents, document: documents,
  video: videoTypes, media: { ...imageTypes, ...videoTypes, mp3: 'audio/mpeg', wav: 'audio/wav' },
  archive: { zip: 'application/zip', gz: 'application/gzip' },
}
export type UploadPurpose = keyof typeof formats
export type UploadCaps = Partial<Record<UploadPurpose, number>>
export const UPLOAD_PURPOSES = ['avatar', 'receipt', 'document', 'media', 'video', 'archive'] as const
const ceilings: Record<UploadPurpose, number> = { avatar: 5, receipt: 25, document: 25, media: 250, video: 500, archive: 500 }
export const UPLOAD_LIMITS: Readonly<Record<UploadPurpose, number>> = {
  avatar: ceilings.avatar * MiB,
  receipt: ceilings.receipt * MiB,
  document: ceilings.document * MiB,
  media: ceilings.media * MiB,
  video: ceilings.video * MiB,
  archive: ceilings.archive * MiB,
}
/** What the server takes of any file at all, and what it takes of a film, a recording or a packed folder unless the business set another size. */
export const PLAIN_LIMIT = 25 * MiB, BIG_LIMIT = 50 * MiB
export interface UploadAs { purpose: UploadPurpose; name: string }
/** How this file goes up: as it is, or, for one that is too big for that and may be, with what it is for (`as`). `most` where it may not go at all. */
export function wayUp(file: { name: string; type: string; size: number }, caps: UploadCaps = {}): { as?: UploadAs } | { most: number } {
  const ext = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase() ?? ''
  const purpose = (['document', 'video', 'media', 'archive'] as const).find((one) => Object.hasOwn(formats[one], ext) && (formats[one] as Record<string, string>)[ext] === file.type.toLowerCase())
  const cap = purpose && caps[purpose], most = purpose ? (cap ?? (purpose === 'document' ? PLAIN_LIMIT : BIG_LIMIT)) : PLAIN_LIMIT
  if (file.size > most) return { most }
  // A size the business set is the server's to hold, so then a small one says what it is for as well.
  return purpose && (file.size > PLAIN_LIMIT || cap !== undefined) ? { as: { purpose, name: file.name.replace(/[\\/:\x00-\x1f\x7f]/g, '-').trim() } } : {}
}
export class UploadError extends Error {
  readonly status: 413 | 415
  constructor(status: 413 | 415) { super(status === 413 ? 'Upload size refused' : 'Upload type refused'); this.status = status }
}
export function uploadPolicy(purpose: string, name: string, type: string, caps: UploadCaps = {}) {
  if (!Object.hasOwn(formats, purpose) || /[\\/:\x00-\x1f\x7f]/.test(name) || name !== name.trim()) throw new UploadError(415)
  const key = purpose as UploadPurpose, allowed: Record<string, string> = formats[key]
  const ext = /^.+\.([a-z0-9]+)$/i.exec(name)?.[1]?.toLowerCase()
  if (!ext || !Object.hasOwn(allowed, ext) || allowed[ext] !== type.toLowerCase() ||
      /\.(exe|bat|cmd|com|dll|msi|scr|js|vbs|ps1|sh|php|html?|svg|jar)\./i.test(name)) throw new UploadError(415)
  const max = ceilings[key] * MiB, limit = caps[key] ?? max
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > max) throw new UploadError(413)
  return { limit, type: allowed[ext]! }
}

/** Count actual bytes even when Content-Length is absent or wrong. A rejecting sink
 * or an overrun cancels the producer. Nothing reaches the sink until the signature fits. */
export async function streamUpload(body: ReadableStream<Uint8Array>, policy: ReturnType<typeof uploadPolicy>,
  write: (bytes: Uint8Array) => Promise<void>, length?: string | null) {
  const reader = body.getReader(), head = new Uint8Array(12)
  let size = 0, used = 0, checked = false
  try {
    if (length != null && (!/^\d+$/.test(length) || Number(length) > policy.limit)) throw new UploadError(413)
    const check = async () => {
      const prefix = head.subarray(0, used)
      if (!matches(prefix, policy.type)) throw new UploadError(415)
      checked = true
      await write(prefix)
    }
    for (;;) {
      const chunk = await reader.read()
      if (chunk.done) break
      let bytes = chunk.value
      size += bytes.byteLength
      if (size > policy.limit) throw new UploadError(413)
      if (!checked) {
        const take = Math.min(bytes.length, head.length - used)
        head.set(bytes.subarray(0, take), used); used += take
        if (used < head.length) continue
        await check()
        bytes = bytes.subarray(take)
      }
      if (bytes.length) await write(bytes)
    }
    if (length != null && Number(length) !== size) throw new UploadError(413)
    if (!checked) await check()
    return size
  } catch (error) {
    void reader.cancel().catch(() => {})
    throw error
  } finally { reader.releaseLock() }
}

function matches(bytes: Uint8Array, type: string) {
  if (type === 'application/zip') return bytes[0] === 80 && bytes[1] === 75 && bytes[2] === 3 && bytes[3] === 4
  if (type === 'application/gzip') return bytes[0] === 31 && bytes[1] === 139 && bytes[2] === 8
  if (type === 'video/mp4' || type === 'video/quicktime') {
    if (bytes.length < 12 || bytes[0] !== 0 || bytes[1] !== 0 || (bytes[2] === 0 && bytes[3]! < 12)) return false
  }
  return sniff(bytes) === type
}
