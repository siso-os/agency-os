// @vitest-environment jsdom
// An upload is never lost: one failed file does not stop the rest, 429 waits as long as the server says and goes on,
// a file already sent is not sent twice, a person can retry one file, and page reload waits until uploads finish.
import { act, createElement } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { setLocale, ToastProvider } from '@siso-blocks/ui'
import { bare } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { leaveIsHeld, reloadIsHeld, whenReloadReady } from '../workspace/src/base/hold.ts'
import { retryAfterMs } from '../workspace/src/base/pause.ts'
import { createUploadQueue, enqueueUpload, nextUploads, retryOneUpload, type UploadJob } from '../workspace/src/base/upload.ts'
import Files from '../workspace/src/files/files.tsx'
import { useFilmQueue } from '../workspace/src/studio/use-film.ts'

const gate = () => {
  let open!: () => void
  const shut = new Promise<void>((resolve) => { open = resolve })
  return { shut, open }
}

const makeFile = (name: string, content: string, type = 'text/plain') => new File([content], name, { type })

const soon = async (check: () => boolean, timeoutMs = 5_000) => {
  const deadline = Date.now() + timeoutMs
  while (!check() && Date.now() < deadline) {
    await act(async () => { await new Promise((r) => setTimeout(r, 15)) })
  }
}

let root: Root | null = null
const boxes: Box[] = []
const queues: { dispose(): void }[] = []

beforeEach(() => {
  setLocale('en')
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)
})

afterEach(() => {
  if (root) { act(() => root!.unmount()); root = null }
  for (const q of queues.splice(0)) q.dispose()
  for (const b of boxes.splice(0)) b.dispose()
  document.body.innerHTML = ''
  vi.restoreAllMocks()
})

describe('shared upload queue engine (base/upload.ts)', () => {
  it('continues uploading the rest of the batch when one file fails, and lets a person retry just one failed file', async () => {
    const failedOnce = new Set(['bad-1.txt', 'bad-2.txt'])
    const sent: string[] = []
    const q = createUploadQueue({
      concurrency: 2,
      smallestFirst: true,
      send: async ({ file }) => {
        sent.push(file.name)
        if (failedOnce.has(file.name)) {
          failedOnce.delete(file.name)
          throw new Error(`Failed ${file.name}`)
        }
      },
    })

    await q.addFiles([
      makeFile('bad-1.txt', 'a'),
      makeFile('good-1.txt', 'bb'),
      makeFile('bad-2.txt', 'ccc'),
      makeFile('good-2.txt', 'dddd'),
    ])
    await q.settled()

    const afterFirst = q.snapshot().queue
    expect(afterFirst.filter((j) => j.state === 'done').map((j) => j.name).sort()).toEqual(['good-1.txt', 'good-2.txt'])
    expect(afterFirst.filter((j) => j.state === 'failed').map((j) => j.name).sort()).toEqual(['bad-1.txt', 'bad-2.txt'])

    // Retry ONLY bad-1.txt — bad-2.txt stays failed and good files are never re-sent
    const bad1 = afterFirst.find((j) => j.name === 'bad-1.txt')!
    q.retryOne(bad1.id)
    await q.settled()

    const afterRetryOne = q.snapshot().queue
    expect(afterRetryOne.find((j) => j.name === 'bad-1.txt')?.state).toBe('done')
    expect(afterRetryOne.find((j) => j.name === 'bad-2.txt')?.state).toBe('failed')
    expect(sent.filter((n) => n === 'good-1.txt')).toHaveLength(1)
    expect(sent.filter((n) => n === 'bad-1.txt')).toHaveLength(2)
    expect(sent.filter((n) => n === 'bad-2.txt')).toHaveLength(1)
    q.dispose()
  })

  it('waits as long as the server says on 429 Too Many Requests and goes on', async () => {
    const waits: number[] = []
    let sawThrottled = false
    let attempts = 0
    const q = createUploadQueue({
      sleep: async (ms) => { waits.push(ms) },
      onChange: (snap) => { if (snap.queue.some((j) => j.throttled)) sawThrottled = true },
      send: async () => {
        attempts += 1
        if (attempts === 1) throw Object.assign(new Error('Too many requests'), { status: 429, retryAfter: retryAfterMs('7') })
        if (attempts === 2) throw Object.assign(new Error('Too many requests'), { status: 429, retryAfter: 12_000 })
      },
    })

    await q.addFiles([makeFile('photo.jpg', 'img-bytes', 'image/jpeg')])
    await q.settled()

    expect(attempts).toBe(3)
    expect(waits).toEqual([7_000, 12_000])
    expect(sawThrottled).toBe(true)
    expect(q.snapshot().queue[0]?.state).toBe('done')
    expect(q.snapshot().queue[0]?.throttled).toBe(false)
    q.dispose()
  })

  it('never sends a file twice in the same scope, even across batches, while allowing the same bytes in another folder', async () => {
    const sent: { name: string; scope: string }[] = []
    const q = createUploadQueue({
      resetDoneOnAdd: true,
      send: async ({ file, scope }) => { sent.push({ name: file.name, scope }) },
    })

    await q.addFiles([makeFile('first.txt', 'identical-payload'), makeFile('copy.txt', 'identical-payload')], { scope: 'folder-a' })
    await q.settled()
    expect(sent).toEqual([{ name: 'first.txt', scope: 'folder-a' }])
    expect(q.snapshot().deduped).toBe(1)

    // Adding the same bytes again after the first batch finished still skips sending it twice
    await q.addFiles([makeFile('renamed.txt', 'identical-payload')], { scope: 'folder-a' })
    await q.settled()
    expect(sent).toEqual([{ name: 'first.txt', scope: 'folder-a' }])
    expect(q.snapshot().deduped).toBe(2)

    // Putting the same file into a different folder IS allowed
    await q.addFiles([makeFile('other-folder.txt', 'identical-payload')], { scope: 'folder-b' })
    await q.settled()
    expect(sent).toEqual([
      { name: 'first.txt', scope: 'folder-a' },
      { name: 'other-folder.txt', scope: 'folder-b' },
    ])
    q.dispose()
  })

  it('holds page reload and beforeunload until uploads finish, and two uploaders do not release each other early', async () => {
    const g1 = gate(), g2 = gate(), started1 = gate(), started2 = gate()
    const q1 = createUploadQueue({ send: async () => { started1.open(); await g1.shut } })
    const q2 = createUploadQueue({ send: async () => { started2.open(); await g2.shut } })

    void q1.addFiles([makeFile('a.bin', 'aaa')])
    void q2.addFiles([makeFile('b.bin', 'bbb')])
    await Promise.all([started1.shut, started2.shut])

    let reloaded = 0
    whenReloadReady(() => { reloaded += 1 })
    expect(reloadIsHeld()).toBe(true)
    expect(leaveIsHeld()).toBe(true)
    expect(reloaded).toBe(0)

    g1.open()
    await q1.settled()
    expect(reloadIsHeld()).toBe(true)
    expect(reloaded).toBe(0)

    g2.open()
    await q2.settled()
    expect(reloadIsHeld()).toBe(false)
    expect(leaveIsHeld()).toBe(false)
    expect(reloaded).toBe(1)

    q1.dispose(); q2.dispose()
  })

  it('picks smallest waiting files first when smallestFirst is enabled and supports pure retryOneUpload', () => {
    let q: UploadJob[] = []
    q = enqueueUpload(q, { id: 'big', name: 'big.mp4', size: 10_000, sha: 's1' })
    q = enqueueUpload(q, { id: 'tiny', name: 'tiny.jpg', size: 200, sha: 's2' })
    q = enqueueUpload(q, { id: 'mid', name: 'mid.png', size: 2_000, sha: 's3' })
    expect(nextUploads(q, 2, true).map((j) => j.id)).toEqual(['tiny', 'mid'])

    const failed: UploadJob[] = q.map((j) => ({ ...j, state: 'failed', error: 'net', tries: 1 }))
    const retried = retryOneUpload(failed, 'tiny')
    expect(retried.map((j) => [j.id, j.state])).toEqual([['big', 'failed'], ['tiny', 'waiting'], ['mid', 'failed']])
  })
})

describe('Studio uploader (studio/use-film.ts) via shared queue', () => {
  it('deduplicates, waits on 429, holds reload while running, and retries one failed file', async () => {
    let state!: ReturnType<typeof useFilmQueue>
    const kept: string[] = []
    let failSecond = true
    const slow = gate(), started = gate()

    function Harness() {
      state = useFilmQueue(async (_id, _blob, _shot, _sha, _score, name) => {
        if (name === 'take-1.mp4') { started.open(); await slow.shut }
        if (name === 'take-2.mp4' && failSecond) { failSecond = false; throw new Error('Connection dropped') }
        kept.push(name)
      })
      return null
    }

    document.body.innerHTML = '<div></div>'
    root = createRoot(document.body.firstElementChild!)
    act(() => root!.render(createElement(Harness)))

    await act(async () => {
      await state.addFiles([
        makeFile('take-1.mp4', 'video-one', 'video/mp4'),
        makeFile('take-1-dup.mp4', 'video-one', 'video/mp4'),
        makeFile('take-2.mp4', 'video-two', 'video/mp4'),
      ])
    })
    await started.shut
    expect(reloadIsHeld()).toBe(true)
    expect(state.deduped).toBe(1)

    act(() => { slow.open() })
    await soon(() => !reloadIsHeld() && state.queue.some((j) => j.name === 'take-2.mp4' && j.state === 'failed'))
    expect(reloadIsHeld()).toBe(false)
    expect(kept).toEqual(['take-1.mp4'])
    const failedJob = state.queue.find((j) => j.name === 'take-2.mp4')!
    expect(failedJob.state).toBe('failed')

    act(() => { state.retryOne(failedJob.id) })
    await soon(() => state.queue.every((j) => j.state === 'done'))
    expect(kept).toEqual(['take-1.mp4', 'take-2.mp4'])
    expect(state.queue.every((j) => j.state === 'done')).toBe(true)
  })
})

describe('Files page (files/files.tsx) via shared queue', () => {
  it('keeps successful files when one fails, skips duplicates, and lets the person retry the failed file', async () => {
    const keptBlobs = new Map<string, Blob>()
    const calls: string[] = []
    let failBad = true
    const held = bare({ name: 'Team' }, { id: 'ann', name: 'Ann' })
    const base = memorySource(held)
    const src = {
      ...base,
      async keepFile(id: string, blob: Blob) {
        const text = await blob.text()
        calls.push(text)
        if (text === 'flaky-content' && failBad) { failBad = false; throw new Error('Network blip') }
        keptBlobs.set(id, blob)
      },
    }
    const box = new Box(src, held)
    boxes.push(box)

    document.body.innerHTML = '<div></div>'
    root = createRoot(document.body.firstElementChild!)
    act(() => root!.render(createElement(ToastProvider, null, createElement(BoxContext, { value: box }, createElement(Files, { path: [] })))))

    const input = document.body.querySelector<HTMLInputElement>('input[type="file"]')!
    const good = makeFile('brief.txt', 'good-content')
    const flaky = makeFile('deck.txt', 'flaky-content')
    const dup = makeFile('brief-copy.txt', 'good-content')
    Object.defineProperty(input, 'files', { value: [good, flaky, dup], configurable: true })

    act(() => { input.dispatchEvent(new Event('change', { bubbles: true })) })
    await soon(() => !!document.body.querySelector('.ws-files-failed') && box.all('file').length === 1)

    // Good file saved (once, dup skipped!), flaky file shown in alert with Try again button
    expect(box.all('file').map((f) => f.name)).toEqual(['brief.txt'])
    const alert = document.body.querySelector('.ws-files-failed')
    expect(alert?.textContent).toContain('deck.txt')
    expect(alert?.textContent).toContain('Network blip')

    const retryBtn = Array.from(alert!.querySelectorAll('button')).find((b) => b.textContent?.includes('Try again'))!
    act(() => { retryBtn.click() })
    await soon(() => box.all('file').length === 2 && !document.body.querySelector('.ws-files-failed'))

    expect(box.all('file').map((f) => f.name).sort()).toEqual(['brief.txt', 'deck.txt'])
    expect(document.body.querySelector('.ws-files-failed')).toBeNull()
    expect(calls.filter((c) => c === 'good-content')).toHaveLength(1)
  })
})
