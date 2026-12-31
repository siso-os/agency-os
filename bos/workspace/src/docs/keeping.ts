// origin: siso build. Between the editor and the workspace: what is typed is kept half a second after the last key, and what somebody else
// does to the same page comes in at once, also while this person is writing (weave.ts).
import type { Box } from '../base/box.ts'
import { holdLeave } from '../base/hold.ts'
import { same } from '../base/merge.ts'
import type { Also, Doc } from '../base/model.ts'
import type { SafeSaveStatus } from '../base/safe-save.ts'
import { weave } from './weave.ts'
import type { Block } from './write.ts'

export interface Paper {
  document: unknown[]
  /** Draws these blocks in place of the ones there, and leaves the cursor where it stands. */
  lay(blocks: Block[]): void
  /** A letter is being put together out of several keys: nothing may move under it. */
  composing?(): boolean
  onChange(hear: () => void): (() => void) | undefined
}
export interface KeepingOptions {
  /** Re-checked right before every save goes out (closing the page does not flip this off). */
  canWrite?: () => boolean
  /** Plain reason shown when authority was lost before a save ran. */
  refusedMessage?: string
  /** Called whenever the save state changes (saved, dirty, saving, failed/retrying). */
  onState?: (status: SafeSaveStatus) => void
  /** Provides a retry callback so the page can retry a failed save on demand. */
  onRetry?: (retry: () => void) => void
}
const WAIT = 500, copy = (blocks: unknown[]) => structuredClone(blocks) as Block[]
/** `reads`: this person may not write here, and still sees what others do. Gives how to stop, which keeps what is left. */
export function keeping(paper: Paper, box: Box, of: 'doc' | 'row', id: string, reads = false, options?: KeepingOptions): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined, busy = false, dirty = false, ourSave = false, failed = false, closed = false
  let seen = (box.one(of, id)?.body ?? []) as Block[], drawn = copy(paper.document)
  let status: SafeSaveStatus = { state: 'saved' }, releaseLeave: (() => void) | null = null

  const syncLeave = () => {
    const unsaved = closed ? false : (dirty || ourSave || failed)
    if (unsaved && !releaseLeave) releaseLeave = holdLeave()
    else if (!unsaved && releaseLeave) { releaseLeave(); releaseLeave = null }
  }
  const emit = (next: SafeSaveStatus) => {
    if (status.state === next.state && (status.state !== 'failed' || (next.state === 'failed' && status.why === next.why && status.retrying === next.retrying && status.canRetry === next.canRetry))) { syncLeave(); return }
    status = next; syncLeave(); options?.onState?.(next)
  }
  const mayNow = () => !reads && (!options?.canWrite || options.canWrite())

  const meet = (force = false) => {
    clearTimeout(timer); timer = undefined
    const item = box.one(of, id)
    if (!item || busy) return
    if (paper.composing?.()) { timer = setTimeout(() => meet(force), WAIT); return }
    const store = (item.body ?? []) as Block[], now = copy(paper.document), { body, show, clashes } = weave(seen, store, drawn, now), at = Date.now()
    const changed = !same(body, store)
    const allowed = mayNow()
    if (changed && !allowed) {
      dirty = false; failed = true
      emit({ state: 'failed', why: options?.refusedMessage ?? 'You no longer have access to save changes here.', retrying: false, canRetry: false })
      return
    }
    // What is not sent yet lies over what came in, so the item can carry this person's own name.
    const other = !clashes.length || item.by !== box.me ? item : box.changes.findLast((one) => one.of === of && one.item === id && one.by !== box.me) ?? item
    busy = true
    try {
      if (allowed && (changed || (force && failed))) {
        dirty = false; failed = false; ourSave = true
        emit({ state: 'saving' })
        box.patch(of, id, { body, at, ...(of === 'doc' ? { by: box.me } : {}), ...(clashes.length ? { also: { ...item.also, ...Object.fromEntries(clashes.map((block): [string, Also[string]] => [block.id, { by: other.by, at: other.at, block }])) } } : {}) } as Partial<Doc>)
        if (box.unsaved === 0 && box.saving.state === 'saved') { ourSave = false; emit({ state: 'saved' }) }
      } else {
        dirty = false
        if (!ourSave && !failed) emit({ state: 'saved' })
      }
      if (!same(show, now)) paper.lay(show)
    } finally { busy = false }
    // What the store has now is what we took in: ours, laid over anything that came in between.
    seen = (box.one(of, id)?.body ?? []) as Block[]; drawn = copy(paper.document)
  }

  const retry = () => {
    if (!mayNow()) { failed = true; emit({ state: 'failed', why: options?.refusedMessage ?? 'You no longer have access to save changes here.', retrying: false, canRetry: false }); return }
    if (box.saving.state === 'waiting' && box.unsaved > 0) { ourSave = true; emit({ state: 'saving' }); box.retry(); return }
    // Previous save was refused and rolled back: re-send current typed document under a fresh Change ID.
    drawn = copy(seen)
    meet(true)
  }
  options?.onRetry?.(retry)

  const stop = paper.onChange(() => {
    if (busy) return
    dirty = true
    if (!ourSave) emit({ state: 'dirty' })
    else syncLeave()
    clearTimeout(timer); timer = setTimeout(() => meet(), WAIT)
  })
  const heard = box.subscribe(() => {
    if (busy) return
    if (ourSave && box.saving.state === 'refused') {
      // Keep what the person typed in the editor instead of overwriting it with the rolled-back store.
      ourSave = false; failed = true
      seen = (box.one(of, id)?.body ?? []) as Block[]
      emit({ state: 'failed', why: box.saving.why, retrying: false, canRetry: mayNow() })
      return
    }
    if (ourSave && box.saving.state === 'waiting') {
      failed = true
      emit({ state: 'failed', why: '', retrying: true, canRetry: true })
      return
    }
    if ((ourSave || failed) && box.saving.state === 'saved' && box.unsaved === 0) {
      ourSave = false; failed = false
      if (!dirty) emit({ state: 'saved' })
    }
    if (failed) return
    const item = box.one(of, id)
    if (item && item.body !== seen && !same(item.body, seen)) meet()
    else if (item?.body) seen = item.body as Block[]
  })

  const onPageHide = () => { if (timer || dirty) meet() }
  const onVisibility = () => { if (typeof document !== 'undefined' && document.visibilityState === 'hidden' && (timer || dirty)) meet() }
  if (typeof window !== 'undefined') window.addEventListener('pagehide', onPageHide)
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', onVisibility)

  return () => {
    stop?.(); heard()
    if (typeof window !== 'undefined') window.removeEventListener('pagehide', onPageHide)
    if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisibility)
    if (timer || dirty) meet()
    closed = true
    syncLeave()
  }
}
/** What to do with the other's words by a paragraph: they take its place, stand under it, or go. */
export function settle(box: Box, of: 'doc' | 'row', id: string, block: string, how: 'theirs' | 'both' | 'ours') {
  const item = box.one(of, id), other = item?.also?.[block]
  if (!item || !other) return
  const { [block]: _gone, ...left } = item.also!, theirs = other.block as Block, put = (blocks: Block[]): Block[] => blocks.flatMap((one) => (one.id !== block ? [one.children?.length ? { ...one, children: put(one.children) } : one] : how === 'theirs' ? [{ ...theirs, children: one.children }] : [one, { ...theirs, id: `${block}-${other.at.toString(36)}` }]))
  box.patch(of, id, { also: Object.keys(left).length ? left : undefined, ...(how === 'ours' ? {} : { body: put((item.body ?? []) as Block[]), at: Date.now(), ...(of === 'doc' ? { by: box.me } : {}) }) } as Partial<Doc>)
}
