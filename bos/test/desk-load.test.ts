// @vitest-environment jsdom
// The shared read hook and failed-read notice (bos/src/desk/screen/load.tsx): a path read once, the last answer kept while a
// new path loads, a null path reads nothing, a reload asks again; a failed read says Thử lại only where trying again can help,
// in the kit's words, and a 403 is the refusal with no retry.
import { act, createElement, type ReactNode } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Failed, createUseLoad, setLocale, type Loadable, type LoadResult } from './desk-all.ts'

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
let host: HTMLDivElement
let root: Root
beforeEach(() => { setLocale('vi'); host = document.createElement('div'); document.body.append(host); root = createRoot(host) })
afterEach(() => { act(() => root.unmount()); host.remove() })
const draw = (node: ReactNode) => act(() => root.render(node))
const flush = () => act(async () => { await Promise.resolve() })

/** A read that answers from a table of paths and counts its calls. */
const fakeRead = (answers: Record<string, LoadResult<unknown>>) => {
  const calls: string[] = []
  const read = (async (path: string) => { calls.push(path); return answers[path] ?? { kind: 'error', status: 404, message: 'none' } }) as Parameters<typeof createUseLoad>[0]
  return { read, calls }
}

describe('createUseLoad', () => {
  it('starts loading, then holds what the read gave back', async () => {
    const { read, calls } = fakeRead({ '/api/a': { kind: 'ok', data: { n: 1 } } })
    const useLoad = createUseLoad(read)
    const seen: Loadable<{ n: number }>[] = []
    const Probe = () => { const [res] = useLoad<{ n: number }>('/api/a'); seen.push(res); return null }
    draw(createElement(Probe))
    await flush()
    expect(seen[0]).toEqual({ kind: 'loading' })
    expect(seen.at(-1)).toEqual({ kind: 'ok', data: { n: 1 } })
    expect(calls).toEqual(['/api/a'])
  })

  it('reads nothing for a null path and stays loading', async () => {
    const { read, calls } = fakeRead({})
    const useLoad = createUseLoad(read)
    let last: Loadable<unknown> = { kind: 'ok', data: 0 }
    const Probe = () => { [last] = useLoad<unknown>(null); return null }
    draw(createElement(Probe))
    await flush()
    expect(last).toEqual({ kind: 'loading' })
    expect(calls).toEqual([])
  })

  it('keeps the last answer while a new path loads, and reload asks the same path again', async () => {
    let release: (r: LoadResult<unknown>) => void = () => undefined
    const calls: string[] = []
    const read = (async (path: string) => {
      calls.push(path)
      if (path === '/api/a' || calls.filter((c) => c === path).length > 1) return { kind: 'ok', data: path === '/api/a' ? 'A' : 'B again' }
      return new Promise<LoadResult<unknown>>((done) => { release = done }) // the first read of /api/b stays open until released
    }) as Parameters<typeof createUseLoad>[0]
    const useLoad = createUseLoad(read)
    let reload: () => Promise<void> = async () => undefined
    let last: Loadable<unknown> = { kind: 'loading' }
    const Probe = ({ path }: { path: string }) => { const [res, again] = useLoad<unknown>(path); last = res; reload = again; return null }
    draw(createElement(Probe, { path: '/api/a' }))
    await flush()
    expect(last).toEqual({ kind: 'ok', data: 'A' })
    draw(createElement(Probe, { path: '/api/b' }))
    await flush()
    expect(last).toEqual({ kind: 'ok', data: 'A' }) // /api/b has not answered: no flash back to loading
    await act(async () => { release({ kind: 'ok', data: 'B' }); await Promise.resolve() })
    expect(last).toEqual({ kind: 'ok', data: 'B' })
    await act(async () => { await reload() })
    expect(calls).toEqual(['/api/a', '/api/b', '/api/b'])
    expect(last).toEqual({ kind: 'ok', data: 'B again' })
  })

  it('ignores a slower earlier path after a newer path settles', async () => {
    const resolvers: Record<string, (r: LoadResult<unknown>) => void> = {}
    const read = ((path: string) => new Promise<LoadResult<unknown>>((done) => { resolvers[path] = done })) as Parameters<typeof createUseLoad>[0]
    const useLoad = createUseLoad(read)
    let last: Loadable<unknown> = { kind: 'loading' }
    const Probe = ({ path }: { path: string | null }) => { [last] = useLoad<unknown>(path); return null }
    draw(createElement(Probe, { path: '/api/slow' }))
    draw(createElement(Probe, { path: '/api/fast' }))
    await act(async () => { resolvers['/api/fast']!({ kind: 'ok', data: 'NEW' }); await Promise.resolve() })
    expect(last).toEqual({ kind: 'ok', data: 'NEW' })
    await act(async () => { resolvers['/api/slow']!({ kind: 'ok', data: 'STALE' }); await Promise.resolve() })
    expect(last).toEqual({ kind: 'ok', data: 'NEW' })
  })

  it('ignores a slower earlier request after reload settles', async () => {
    const queue: Array<(r: LoadResult<unknown>) => void> = []
    const read = (() => new Promise<LoadResult<unknown>>((done) => { queue.push(done) })) as Parameters<typeof createUseLoad>[0]
    const useLoad = createUseLoad(read)
    let last: Loadable<unknown> = { kind: 'loading' }
    let reload: () => Promise<void> = async () => undefined
    const Probe = () => { const [res, again] = useLoad<unknown>('/api/x'); last = res; reload = again; return null }
    draw(createElement(Probe))
    expect(queue).toHaveLength(1)
    let p2: Promise<void> = Promise.resolve()
    act(() => { p2 = reload() })
    expect(queue).toHaveLength(2)
    await act(async () => { queue[1]!({ kind: 'ok', data: 'FRESH' }); await p2 })
    expect(last).toEqual({ kind: 'ok', data: 'FRESH' })
    await act(async () => { queue[0]!({ kind: 'ok', data: 'STALE' }); await Promise.resolve() })
    expect(last).toEqual({ kind: 'ok', data: 'FRESH' })
  })

  it('ignores an in-flight read after path becomes null or component unmounts', async () => {
    let finish: (r: LoadResult<unknown>) => void = () => undefined
    const read = (() => new Promise<LoadResult<unknown>>((done) => { finish = done })) as Parameters<typeof createUseLoad>[0]
    const useLoad = createUseLoad(read)
    let last: Loadable<unknown> = { kind: 'loading' }
    const Probe = ({ path }: { path: string | null }) => { [last] = useLoad<unknown>(path); return null }
    draw(createElement(Probe, { path: '/api/open' }))
    draw(createElement(Probe, { path: null }))
    await act(async () => { finish({ kind: 'ok', data: 'LATE' }); await Promise.resolve() })
    expect(last).toEqual({ kind: 'loading' })
    draw(createElement(Probe, { path: '/api/open2' }))
    act(() => root.unmount())
    await act(async () => { finish({ kind: 'ok', data: 'AFTER_UNMOUNT' }); await Promise.resolve() })
    expect(last).toEqual({ kind: 'loading' })
  })
})

describe('Failed', () => {
  const buttons = () => [...host.querySelectorAll('button')].map((b) => b.textContent)
  it('a server that broke says its words and offers Thử lại; the click retries', () => {
    let n = 0
    draw(createElement(Failed, { res: { kind: 'error', status: 500, message: 'Máy chủ lỗi' }, onRetry: () => { n++ } }))
    expect(host.textContent).toContain('Máy chủ lỗi')
    expect(buttons()).toEqual(['Thử lại'])
    act(() => { host.querySelector('button')?.click() })
    expect(n).toBe(1)
  })
  it('says Try again in English, and a page may bring its own word', () => {
    setLocale('en')
    draw(createElement(Failed, { res: { kind: 'offline', message: 'no answer' }, onRetry: () => undefined }))
    expect(buttons()).toEqual(['Try again'])
    draw(createElement(Failed, { res: { kind: 'offline', message: 'no answer' }, onRetry: () => undefined, retryLabel: 'Again' }))
    expect(buttons()).toEqual(['Again'])
  })
  it('a 403 is the refusal with no retry; a missing page and an ended session offer none either', () => {
    draw(createElement(Failed, { res: { kind: 'error', status: 403, message: 'Chỉ CEO xem.' }, onRetry: () => undefined }))
    expect(host.textContent).toContain('Chỉ CEO xem.')
    expect(buttons()).not.toContain('Thử lại')
    draw(createElement(Failed, { res: { kind: 'error', status: 404, message: '' }, onRetry: () => undefined }))
    expect(buttons()).not.toContain('Thử lại')
    draw(createElement(Failed, { res: { kind: 'signedOut', message: '' }, onRetry: () => undefined }))
    expect(buttons()).not.toContain('Thử lại')
  })
})
