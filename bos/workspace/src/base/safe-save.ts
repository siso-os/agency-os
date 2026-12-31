// Sequential, authority-checked, uniquely keyed, retryable save queue for records where people type for long.
import { useCallback, useEffect, useRef, useState } from 'react'
import { holdLeave } from './hold.ts'
import { same as deepSame } from './merge.ts'
import { Away, newId } from './model.ts'
import { pause } from './pause.ts'

export type SafeSaveStatus =
  | { state: 'saved' }
  | { state: 'dirty' }
  | { state: 'saving' }
  | { state: 'failed'; why: string; retrying: boolean; canRetry: boolean }

export class SaveRefused extends Error {
  readonly authority = true
  constructor(message: string) { super(message); this.name = 'SaveRefused' }
}

export interface SafeSaveOptions<T> {
  /** Confirmed value as last known on the server. */
  initial: T
  /** Re-checked right before every save runs. Closing the record must not turn this off. */
  canSave: () => boolean
  /** Sends one save with its own fresh unique key (never reused across later saves or retries). */
  write: (value: T, key: string) => Promise<void>
  /** Wait after the last edit before saving, in milliseconds. */
  delay?: number
  /** Structural equality check. */
  same?: (a: T, b: T) => boolean
  /** True when a failure should schedule automatic retry (default: network/transient `Away`). */
  shouldRetry?: (error: unknown) => boolean
  /** Backoff delay before automatic retry. */
  retryDelay?: (tries: number, error: unknown) => number
  /** Plain sentence shown if authority was lost before a queued save ran. */
  refusedMessage?: string
  onState?: (status: SafeSaveStatus) => void
}

export interface SafeSaveController<T> {
  /** Record a new user edit: keeps what was typed, guards page leave, and schedules a save. */
  change(next: T): void
  /** Update the confirmed copy from outside (never overwrites an unsaved or failed local edit). */
  sync(remote: T): void
  /** Send any pending edit right away (returns when the queue finishes). */
  flush(): Promise<void>
  /** Try sending the current typed value again under a fresh unique key. */
  retry(): Promise<void>
  /** Current typed value (kept intact even when a save fails). */
  value(): T
  status(): SafeSaveStatus
  settled(): Promise<void>
  /** Close the editor: flushes pending edits without revoking authority, and cleans up timers/listeners. */
  close(): void
}

const DEFAULT_DELAY = 500
const DEFAULT_RETRY_FROM = 4_000

export function createSafeSave<T>(options: SafeSaveOptions<T>): SafeSaveController<T> {
  const delay = options.delay ?? DEFAULT_DELAY
  const equals = options.same ?? deepSame
  const shouldRetry = options.shouldRetry ?? ((error: unknown) => error instanceof Away)
  const retryDelay = options.retryDelay ?? ((tries: number, error: unknown) => pause(DEFAULT_RETRY_FROM, tries, error))
  const refusedMessage = options.refusedMessage ?? 'You no longer have access to save changes here.'

  let confirmed = options.initial
  let latest = options.initial
  let status: SafeSaveStatus = { state: 'saved' }
  let dirty = false
  let unsure = false
  let inFlight = 0
  let tries = 0
  let closed = false
  let queue: Promise<void> = Promise.resolve()
  let debounceTimer: ReturnType<typeof setTimeout> | undefined
  let retryTimer: ReturnType<typeof setTimeout> | undefined
  let releaseLeave: (() => void) | null = null
  let unlistenOnline: (() => void) | null = null

  const updateLeave = () => {
    const unsaved = closed ? inFlight > 0 : (dirty || inFlight > 0 || status.state === 'failed')
    if (unsaved && !releaseLeave) releaseLeave = holdLeave()
    else if (!unsaved && releaseLeave) { releaseLeave(); releaseLeave = null }
  }

  const setStatus = (next: SafeSaveStatus) => {
    if (
      status.state === next.state
      && (status.state !== 'failed' || (next.state === 'failed' && status.why === next.why && status.retrying === next.retrying && status.canRetry === next.canRetry))
    ) {
      updateLeave()
      return
    }
    status = next
    updateLeave()
    options.onState?.(status)
  }

  const clearDebounce = () => {
    if (debounceTimer !== undefined) { clearTimeout(debounceTimer); debounceTimer = undefined }
  }

  const clearRetry = () => {
    if (retryTimer !== undefined) { clearTimeout(retryTimer); retryTimer = undefined }
    if (unlistenOnline) { unlistenOnline(); unlistenOnline = null }
  }

  const scheduleRetry = (error: unknown) => {
    if (closed) return
    clearRetry()
    const wait = retryDelay(tries++, error)
    const run = () => {
      clearRetry()
      if (!closed && status.state === 'failed') void enqueue(true)
    }
    retryTimer = setTimeout(run, wait)
    if (typeof window !== 'undefined') {
      window.addEventListener('online', run)
      unlistenOnline = () => window.removeEventListener('online', run)
    }
  }

  const enqueue = (force = false): Promise<void> => {
    clearDebounce()
    clearRetry()
    const snapshot = latest
    const needed = force || unsure || inFlight > 0 || !equals(snapshot, confirmed)
    dirty = false
    if (!needed) {
      if (inFlight === 0 && status.state !== 'failed') setStatus({ state: 'saved' })
      return queue
    }

    inFlight += 1
    setStatus({ state: 'saving' })

    const run = queue.catch(() => undefined).then(async () => {
      let failedThisRun = false
      clearRetry()
      setStatus({ state: 'saving' })
      try {
        if (!options.canSave()) throw new SaveRefused(refusedMessage)
        // Every save gets a fresh unique key so the server never mistakes a later save for a repeat.
        const key = newId()
        await options.write(snapshot, key)
        confirmed = snapshot
        tries = 0
        if (equals(latest, snapshot)) unsure = false
      } catch (error) {
        failedThisRun = true
        unsure = true
        const authorityLost = error instanceof SaveRefused
        const why = error instanceof Error && error.message ? error.message : String(error)
        const retrying = !authorityLost && shouldRetry(error)
        setStatus({ state: 'failed', why, retrying, canRetry: !authorityLost })
        if (retrying && inFlight === 1) scheduleRetry(error)
      } finally {
        inFlight -= 1
        if (!failedThisRun && inFlight === 0 && !dirty && !unsure) {
          setStatus({ state: 'saved' })
        } else {
          updateLeave()
        }
      }
    })

    queue = run.then(() => undefined, () => undefined)
    return run
  }

  const onPageHide = () => { if (dirty || debounceTimer !== undefined) void enqueue() }
  const onVisibility = () => { if (typeof document !== 'undefined' && document.visibilityState === 'hidden' && (dirty || debounceTimer !== undefined)) void enqueue() }

  if (typeof window !== 'undefined') window.addEventListener('pagehide', onPageHide)
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)

  return {
    change(next: T) {
      latest = next
      dirty = true
      clearRetry()
      if (inFlight === 0) setStatus({ state: 'dirty' })
      else updateLeave()
      clearDebounce()
      if (delay <= 0) { void enqueue(); return }
      debounceTimer = setTimeout(() => { void enqueue() }, delay)
    },
    sync(remote: T) {
      if (dirty || inFlight > 0 || status.state === 'failed') {
        // Another writer updated the record while we have unconfirmed local edits: mark in doubt, never wipe typed text.
        if (!equals(remote, latest)) unsure = true
        confirmed = remote
        return
      }
      confirmed = remote
      latest = remote
    },
    flush() {
      if (!dirty && debounceTimer === undefined) return queue
      return enqueue()
    },
    retry() {
      tries = 0
      return enqueue(true)
    },
    value: () => latest,
    status: () => status,
    settled: () => queue,
    close() {
      if (closed) return
      if (dirty || debounceTimer !== undefined) void enqueue()
      closed = true
      clearDebounce()
      clearRetry()
      if (typeof window !== 'undefined') window.removeEventListener('pagehide', onPageHide)
      if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
      updateLeave()
    },
  }
}

/** React hook over `createSafeSave`: keeps what was typed across failures, flushes on unmount without revoking authority. */
export function useSafeSave<T>(options: {
  id: string
  value: T
  canSave: () => boolean
  write: (value: T, key: string) => Promise<void>
  delay?: number
  same?: (a: T, b: T) => boolean
  shouldRetry?: (error: unknown) => boolean
  refusedMessage?: string
}) {
  const canSaveRef = useRef(options.canSave)
  const writeRef = useRef(options.write)
  const valueRef = useRef(options.value)
  canSaveRef.current = options.canSave
  writeRef.current = options.write
  valueRef.current = options.value

  const [draft, setDraft] = useState<T>(options.value)
  const [status, setStatus] = useState<SafeSaveStatus>({ state: 'saved' })
  const ctrlRef = useRef<SafeSaveController<T> | null>(null)

  useEffect(() => {
    const initial = valueRef.current
    setDraft(initial)
    setStatus({ state: 'saved' })
    const ctrl = createSafeSave<T>({
      initial,
      canSave: () => canSaveRef.current(),
      write: (next, key) => writeRef.current(next, key),
      delay: options.delay,
      same: options.same,
      shouldRetry: options.shouldRetry,
      refusedMessage: options.refusedMessage,
      onState: setStatus,
    })
    ctrlRef.current = ctrl
    return () => {
      ctrl.close()
      if (ctrlRef.current === ctrl) ctrlRef.current = null
    }
  }, [options.id])

  useEffect(() => {
    const ctrl = ctrlRef.current
    if (!ctrl) return
    ctrl.sync(options.value)
    if (ctrl.status().state === 'saved') setDraft(ctrl.value())
  }, [options.value, options.id])

  const change = useCallback((next: T) => {
    setDraft(next)
    ctrlRef.current?.change(next)
  }, [])

  const flush = useCallback(() => ctrlRef.current?.flush() ?? Promise.resolve(), [])
  const retry = useCallback(() => ctrlRef.current?.retry() ?? Promise.resolve(), [])

  return { draft, status, change, flush, retry }
}
