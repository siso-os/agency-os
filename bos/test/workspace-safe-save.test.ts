// @vitest-environment jsdom
// An edit is never lost: sequential saves, re-checked authority before each write, unique key per save,
// failed saves keep typed text and retry plainly, and leaving never drops unsaved work silently.
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { holdLeave, holdReload, leaveIsHeld, reloadIsHeld, whenReloadReady } from '../workspace/src/base/hold.ts'
import { Away, newId, type Change, type Doc, type Held, type Row, type Source, type Table } from '../workspace/src/base/model.ts'
import { away, pause, retryAfterMs } from '../workspace/src/base/pause.ts'
import { createSafeSave, type SafeSaveStatus } from '../workspace/src/base/safe-save.ts'
import { keeping, type Paper } from '../workspace/src/docs/keeping.ts'
import { textOf, type Block } from '../workspace/src/docs/write.ts'
import { Change as FieldChange } from '../workspace/src/tables/fields.tsx'

const gate = () => {
  let open!: () => void
  const shut = new Promise<void>((resolve) => { open = resolve })
  return { shut, open }
}

const P = (id: string, text: string): Block => ({ id, type: 'paragraph', content: text ? [{ type: 'text', text, styles: {} }] : [] })
const DOC = (body: Block[], part: Partial<Doc> = {}): Doc => ({ id: 'doc-1', parent: null, order: 1, title: 'Notes', body, by: 'ann', at: 1, made: 1, ...part })
const NOTES_TABLE: Table = {
  id: 't1', name: 'Accounts', one: 'Account', icon: 'Table2', order: 1, by: 'ann', at: 1, views: [],
  fields: [{ id: 'name', name: 'Name', type: 'text' }, { id: 'notes', name: 'Notes', type: 'long' }],
}
const ROW = (notes = ''): Row => ({ id: 'r1', table: 't1', order: 1, values: { name: 'Alpha', notes }, by: 'ann', at: 1, made: 1 })

const heldBase = (part: Held = {}): Held => ({ ...bare({ name: 'Team' }, { id: 'ann', name: 'Ann' }), ...part })

function makeSource(handler: (changes: Change[]) => Promise<void>, initial: Held = heldBase()): Source {
  return { read: async () => initial, write: handler }
}

function fakePaper(body: Block[]): Paper & { type(id: string, text: string): void; says(): string[] } {
  let now = structuredClone(body)
  let hear = () => {}
  return {
    get document() { return now },
    lay(blocks) { now = structuredClone(blocks); hear() },
    onChange(fn) { hear = fn; return () => { hear = () => {} } },
    type(id, text) { now = now.map((one) => (one.id === id ? P(id, text) : one)); hear() },
    says: () => textOf(now).split('\n'),
  }
}

const boxes: Box[] = []
const ctrls: { close(): void }[] = []
let root: Root | null = null

beforeEach(() => {
  setLocale('en')
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
})

afterEach(() => {
  if (root) { act(() => root!.unmount()); root = null }
  for (const c of ctrls.splice(0)) c.close()
  for (const b of boxes.splice(0)) b.dispose()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('Box: what Agency OS already does, and the guards added on top', () => {
  it('sends edits of one record one after the other with unique change keys and never side by side', async () => {
    const first = gate(), started = gate()
    let active = 0, peak = 0
    const seen: { id: string; title: string }[] = []
    const src = makeSource(async (changes) => {
      active += 1; peak = Math.max(peak, active)
      if (seen.length === 0) { started.open(); await first.shut }
      for (const c of changes) seen.push({ id: c.id, title: (c.now as Doc).title })
      active -= 1
    }, heldBase({ doc: [DOC([P('a', 'One')])] }))

    const box = new Box(src, heldBase({ doc: [DOC([P('a', 'One')])] }))
    boxes.push(box)
    box.patch('doc', 'doc-1', { title: 'First' })
    await started.shut
    box.patch('doc', 'doc-1', { title: 'Second' })
    expect(box.unsaved).toBe(2)
    expect(leaveIsHeld()).toBe(true)

    first.open()
    await box.settled()
    expect(peak).toBe(1)
    expect(seen.map((one) => one.title)).toEqual(['First', 'Second'])
    expect(new Set(seen.map((one) => one.id)).size).toBe(2)
    expect(box.unsaved).toBe(0)
    expect(leaveIsHeld()).toBe(false)
  })

  it('re-checks authority before each queued step in Box and refuses waiting edits if access was lost', async () => {
    const first = gate(), started = gate()
    let allowed = true
    const written: string[] = []
    const src = makeSource(async (changes) => {
      if (written.length === 0) { started.open(); await first.shut }
      written.push((changes[0]!.now as Doc).title)
    }, heldBase({ doc: [DOC([P('a', 'One')])] }))

    const box = new Box(src, heldBase({ doc: [DOC([P('a', 'One')])] }))
    boxes.push(box)
    box.maySave = () => (allowed ? null : 'Access removed')

    box.patch('doc', 'doc-1', { title: 'Allowed' })
    await started.shut
    box.patch('doc', 'doc-1', { title: 'Queued after loss' })
    allowed = false
    first.open()

    const end = await box.settled()
    expect(written).toEqual(['Allowed'])
    expect(end).toMatchObject({ state: 'refused', why: 'Access removed' })
    expect(box.one('doc', 'doc-1')!.title).toBe('Allowed')
  })

  it('keeps edits on Away, holds beforeunload, and sends them on retry() or reconnect', async () => {
    let fail = true
    const written: string[] = []
    const src = makeSource(async (changes) => {
      if (fail) throw new Away('Offline')
      written.push((changes[0]!.now as Doc).title)
    }, heldBase({ doc: [DOC([P('a', 'One')])] }))

    const box = new Box(src, heldBase({ doc: [DOC([P('a', 'One')])] }))
    boxes.push(box)
    box.patch('doc', 'doc-1', { title: 'Draft offline' })
    const waiting = await box.settled()
    expect(waiting).toEqual({ state: 'waiting', many: 1 })
    expect(box.one('doc', 'doc-1')!.title).toBe('Draft offline')
    expect(leaveIsHeld()).toBe(true)

    const ev = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(ev)
    expect(ev.defaultPrevented).toBe(true)

    fail = false
    box.retry()
    const done = await box.settled()
    expect(done).toEqual({ state: 'saved' })
    expect(written).toEqual(['Draft offline'])
    expect(leaveIsHeld()).toBe(false)
  })

  it('parses Retry-After headers (seconds and HTTP-date) and pauses accordingly', async () => {
    const now = Date.UTC(2026, 11, 27, 12, 0, 0)
    expect(retryAfterMs('15', now)).toBe(15_000)
    expect(retryAfterMs('Sun, 27 Dec 2026 12:00:30 GMT', now)).toBe(30_000)
    expect(retryAfterMs('invalid', now)).toBeUndefined()

    const resp = new Response(JSON.stringify({ why: 'Slow down' }), { status: 429, headers: { 'retry-after': '12' } })
    const err = await away(resp, now)
    expect(err.retryAfter).toBe(12_000)
    expect(pause(4_000, 0, err, now)).toBe(12_000)
  })
})

describe('holdLeave / holdReload', () => {
  it('reference-counts holds so reloads wait until every hold is released', () => {
    const r1 = holdReload()
    const r2 = holdReload()
    let reloaded = 0
    whenReloadReady(() => { reloaded += 1 })
    expect(reloadIsHeld()).toBe(true)
    expect(leaveIsHeld()).toBe(true)
    expect(reloaded).toBe(0)

    r1(); r1() // idempotent
    expect(reloadIsHeld()).toBe(true)
    expect(reloaded).toBe(0)

    r2()
    expect(reloadIsHeld()).toBe(false)
    expect(leaveIsHeld()).toBe(false)
    expect(reloaded).toBe(1)

    const l = holdLeave()
    expect(leaveIsHeld()).toBe(true)
    l()
    expect(leaveIsHeld()).toBe(false)
  })
})

describe('createSafeSave: every learned rule', () => {
  it('runs saves strictly one after the other, never side by side', async () => {
    const first = gate(), started = gate()
    let active = 0, peak = 0
    const saved: string[] = []
    const ctrl = createSafeSave<string>({
      initial: 'v0',
      delay: 0,
      canSave: () => true,
      write: async (val) => {
        active += 1; peak = Math.max(peak, active)
        if (val === 'v1') { started.open(); await first.shut }
        saved.push(val)
        active -= 1
      },
    })

    ctrl.change('v1')
    await started.shut
    ctrl.change('v2')
    ctrl.change('v3')
    first.open()
    await ctrl.settled()
    ctrl.close()

    expect(peak).toBe(1)
    expect(saved).toEqual(['v1', 'v2', 'v3'])
  })

  it('refuses waiting saves when access is lost while open, but still saves queued edits when closing the page', async () => {
    // Part A: losing access while open refuses queued saves
    const firstA = gate(), startedA = gate()
    let allowedA = true
    const writtenA: string[] = []
    const statusesA: SafeSaveStatus[] = []
    const ctrlA = createSafeSave<string>({
      initial: '',
      delay: 0,
      canSave: () => allowedA,
      onState: (s) => statusesA.push(s),
      write: async (val) => {
        if (writtenA.length === 0) { startedA.open(); await firstA.shut }
        writtenA.push(val)
      },
    })
    ctrlA.change('first')
    await startedA.shut
    ctrlA.change('second')
    allowedA = false
    firstA.open()
    await ctrlA.settled()
    expect(writtenA).toEqual(['first'])
    expect(ctrlA.value()).toBe('second') // typed value kept!
    expect(ctrlA.status()).toMatchObject({ state: 'failed', canRetry: false, retrying: false })
    ctrlA.close()

    // Part B: closing the record does NOT revoke access — queued and pending edits still save in turn
    const firstB = gate(), startedB = gate()
    const writtenB: string[] = []
    const ctrlB = createSafeSave<string>({
      initial: '',
      delay: 200,
      canSave: () => true,
      write: async (val) => {
        if (writtenB.length === 0) { startedB.open(); await firstB.shut }
        writtenB.push(val)
      },
    })
    ctrlB.change('first')
    void ctrlB.flush()
    await startedB.shut
    ctrlB.change('typed right before closing')
    ctrlB.close() // flushes pending edit without turning off authority
    firstB.open()
    await ctrlB.settled()
    expect(writtenB).toEqual(['first', 'typed right before closing'])
  })

  it('gives every save its own fresh key so repeating a value after a lost reply and remote edit is never dropped', async () => {
    const keys: string[] = []
    const seenKeys = new Set<string>()
    let server = 'start'
    let loseReply = true

    const ctrl = createSafeSave<string>({
      initial: 'start',
      delay: 0,
      canSave: () => true,
      write: async (val, key) => {
        keys.push(key)
        // Server deduplicates by key: reusing a key would silently skip the write!
        if (seenKeys.has(key)) return
        seenKeys.add(key)
        server = val
        if (loseReply) { loseReply = false; throw new Away('Reply lost') }
      },
    })

    ctrl.change('mine')
    await ctrl.settled()
    expect(ctrl.status()).toMatchObject({ state: 'failed', retrying: true })

    // Another person overwrites the server while our reply was lost
    server = 'theirs'
    ctrl.sync('theirs')
    expect(ctrl.value()).toBe('mine') // our typed text was never overwritten

    // Retrying (or re-typing 'mine') uses a brand-new key, so the server applies it
    await ctrl.retry()
    expect(keys).toHaveLength(2)
    expect(keys[0]).not.toBe(keys[1])
    expect(server).toBe('mine')
    expect(ctrl.status()).toEqual({ state: 'saved' })
    ctrl.close()
  })

  it('sends a take-back made while an earlier save is still in flight so the server ends with what the person sees', async () => {
    const slow = gate(), started = gate()
    let server = 'initial'
    const sent: string[] = []
    const ctrl = createSafeSave<string>({
      initial: 'initial',
      delay: 0,
      canSave: () => true,
      write: async (val) => {
        sent.push(val)
        if (sent.length === 1) { started.open(); await slow.shut }
        server = val
      },
    })

    ctrl.change('changed')
    await started.shut
    ctrl.change('initial') // taken back while 'changed' is still in flight
    slow.open()
    await ctrl.settled()
    ctrl.close()

    expect(sent).toEqual(['changed', 'initial'])
    expect(server).toBe('initial')
  })

  it('keeps typed text on failure, retries automatically on backoff/online, and flushes on pagehide', async () => {
    vi.useFakeTimers()
    let fail = true
    const sent: string[] = []
    const ctrl = createSafeSave<string>({
      initial: '',
      delay: 500,
      retryDelay: () => 2_000,
      canSave: () => true,
      write: async (val) => {
        sent.push(val)
        if (fail) throw new Away('Connection lost')
      },
    })
    ctrls.push(ctrl)

    ctrl.change('long paragraph')
    expect(leaveIsHeld()).toBe(true)
    // Leaving via pagehide flushes immediately without waiting 500ms
    window.dispatchEvent(new Event('pagehide'))
    await ctrl.settled()
    expect(sent).toEqual(['long paragraph'])
    expect(ctrl.value()).toBe('long paragraph')
    expect(ctrl.status()).toMatchObject({ state: 'failed', retrying: true, canRetry: true })

    // Connection returns: automatic retry fires and saves it
    fail = false
    await vi.advanceTimersByTimeAsync(2_000)
    await ctrl.settled()
    expect(sent).toEqual(['long paragraph', 'long paragraph'])
    expect(ctrl.status()).toEqual({ state: 'saved' })
    expect(leaveIsHeld()).toBe(false)
    ctrl.close()
  })
})

describe('Busy place #1: Docs editor (keeping.ts)', () => {
  it('keeps typed words when the server refuses, reports plainly, retries with a new key, and flushes on pagehide', async () => {
    vi.useFakeTimers({ now: 10_000_000 })
    let fail = true
    const ids: string[] = []
    const init = heldBase({ doc: [DOC([P('a', 'Original')])] })
    const src = makeSource(async (changes) => {
      ids.push(changes[0]!.id)
      if (fail) throw new Error('Server busy')
    }, init)
    const box = new Box(src, init)
    boxes.push(box)

    const paper = fakePaper([P('a', 'Original')])
    const states: SafeSaveStatus[] = []
    let retryFn: (() => void) | undefined
    let allowed = true
    const stop = keeping(paper, box, 'doc', 'doc-1', false, {
      canWrite: () => allowed,
      onState: (s) => states.push(s),
      onRetry: (fn) => { retryFn = fn },
    })

    paper.type('a', 'Important draft')
    expect(leaveIsHeld()).toBe(true)
    window.dispatchEvent(new Event('pagehide'))
    await box.settled()

    // Box rolled back the store on refusal, but keeping() preserved what was typed in the editor!
    expect(paper.says()).toEqual(['Important draft'])
    expect(states.at(-1)).toMatchObject({ state: 'failed', why: 'Server busy', canRetry: true })
    expect(leaveIsHeld()).toBe(true)

    // Retry sends the preserved draft under a fresh Change ID
    fail = false
    retryFn!()
    await box.settled()
    expect(ids).toHaveLength(2)
    expect(ids[0]).not.toBe(ids[1])
    expect(textOf(box.one('doc', 'doc-1')!.body)).toBe('Important draft')
    expect(states.at(-1)).toEqual({ state: 'saved' })
    expect(leaveIsHeld()).toBe(false)

    // Revoking write permission while open refuses further edits without overwriting typed text
    allowed = false
    paper.type('a', 'Typed after lock')
    vi.advanceTimersByTime(600)
    expect(paper.says()).toEqual(['Typed after lock'])
    expect(textOf(box.one('doc', 'doc-1')!.body)).toBe('Important draft')
    expect(states.at(-1)).toMatchObject({ state: 'failed', canRetry: false })

    stop()
  })
})

describe('Busy place #2: Table Record long-text field (tables/fields.tsx)', () => {
  it('autosaves while typing, keeps typed text on failure with a plain retry button, and saves on retry with a fresh key', async () => {
    vi.useFakeTimers({ now: 10_000_000 })
    let fail = true
    const keys: string[] = []
    const init = heldBase({ table: [NOTES_TABLE], row: [ROW('Start')] })
    const src = makeSource(async (changes) => {
      keys.push(changes[0]!.id)
      if (fail) throw new Error('Save failed')
    }, init)
    const box = new Box(src, init)
    boxes.push(box)

    document.body.innerHTML = '<div></div>'
    root = createRoot(document.body.firstElementChild!)
    const render = () => createElement(
      BoxContext,
      { value: box },
      createElement(FieldChange, { table: NOTES_TABLE, row: box.one('row', 'r1')!, field: NOTES_TABLE.fields[1]! }),
    )
    act(() => root!.render(render()))

    const textarea = document.body.querySelector('textarea')!
    expect(textarea.value).toBe('Start')

    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(textarea, 'Detailed call notes')
      textarea.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(leaveIsHeld()).toBe(true)

    await act(async () => { await vi.advanceTimersByTimeAsync(700) })

    // Failed save keeps what was typed in the textarea and shows a plain alert + Try again button
    expect(textarea.value).toBe('Detailed call notes')
    const alert = document.body.querySelector('[role="alert"]')
    expect(alert?.textContent).toContain('Not saved: Save failed')
    const retryBtn = alert?.querySelector('button')
    expect(retryBtn?.textContent).toContain('Try again')

    // Clicking Try again sends the typed notes under a brand-new Change ID
    fail = false
    await act(async () => { retryBtn!.click(); await Promise.resolve(); await box.settled(); await Promise.resolve() })
    expect(keys).toHaveLength(2)
    expect(keys[0]).not.toBe(keys[1])
    expect(box.one('row', 'r1')!.values.notes).toBe('Detailed call notes')
    expect(document.body.querySelector('[role="alert"]')).toBeNull()
    expect(leaveIsHeld()).toBe(false)
  })
})
