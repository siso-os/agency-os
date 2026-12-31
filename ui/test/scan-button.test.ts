// uihub: siso:scan-button
// Deterministic camera lifecycle checks: no webcam, browser server or permission prompt needed.
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { startCamera, type CameraAdapter, type CameraControls } from '../src/scan-button/session.ts'
import { ScanButton } from '../src/scan-button/scan-button.tsx'
function deferred<T>() {
  let resolve!: (value: T) => void, reject!: (reason: unknown) => void
  const promise = new Promise<T>((yes, no) => { resolve = yes; reject = no })
  return { promise, resolve, reject }
}
const flush = async () => { for (let i = 0; i < 8; i++) await Promise.resolve() }
function fixture() {
  const stopTrack = vi.fn(), stopDecode = vi.fn(), read = vi.fn(), error = vi.fn(), pause = vi.fn()
  const stream = { getTracks: () => [{ stop: stopTrack }] } as unknown as MediaStream
  const video = { pause, srcObject: stream } as unknown as HTMLVideoElement
  let result: ((code: string) => void) | undefined
  const decode = vi.fn(async (_stream: MediaStream, _video: HTMLVideoElement, callback: (code: string) => void) => {
    result = callback; return { stop: stopDecode }
  })
  const adapter: CameraAdapter = { acquire: vi.fn(async () => stream), decode }
  return { stopTrack, stopDecode, read, error, pause, stream, video, adapter, emit: (code: string) => result?.(code) }
}
describe('ScanButton camera ownership', () => {
  it('idle and disabled render without opening a camera', () => {
    const html = renderToStaticMarkup(createElement(ScanButton, { onScan: () => {} }))
    expect(html).toContain('Quét mã'); expect(html).not.toContain('<video')
    expect(renderToStaticMarkup(createElement(ScanButton, { onScan: () => {}, disabled: true }))).toContain('disabled')
  })
  it('a successful decode emits one code and immediately stops camera and decoder', async () => {
    const f = fixture(), dispose = startCamera(f.video, f.read, f.error, async () => f.adapter)
    await flush(); f.emit(' 4006381333931 '); f.emit('4006381333931')
    expect(f.read).toHaveBeenCalledExactlyOnceWith('4006381333931')
    expect(f.stopTrack).toHaveBeenCalled(); expect(f.stopDecode).toHaveBeenCalledOnce()
    expect(f.video.srcObject).toBeNull(); expect(f.error).not.toHaveBeenCalled()
    dispose(); expect(f.stopDecode).toHaveBeenCalledOnce()
  })
  it('close before the lazy import resolves never requests permission', async () => {
    const f = fixture(), loading = deferred<CameraAdapter>()
    const dispose = startCamera(f.video, f.read, f.error, () => loading.promise)
    dispose(); loading.resolve(f.adapter); await flush()
    expect(f.adapter.acquire).not.toHaveBeenCalled(); expect(f.read).not.toHaveBeenCalled()
  })
  it('a permission grant arriving after close releases its tracks without decoding', async () => {
    const f = fixture(), permission = deferred<MediaStream>(); f.adapter.acquire = () => permission.promise
    const dispose = startCamera(f.video, f.read, f.error, async () => f.adapter)
    await flush(); dispose(); permission.resolve(f.stream); await flush()
    expect(f.stopTrack).toHaveBeenCalledOnce(); expect(f.adapter.decode).not.toHaveBeenCalled()
    expect(f.video.srcObject).toBeNull()
  })
  it('decoder startup completing after unmount is also stopped', async () => {
    const f = fixture(), decoding = deferred<CameraControls>(); f.adapter.decode = () => decoding.promise
    const dispose = startCamera(f.video, f.read, f.error, async () => f.adapter)
    await flush(); dispose(); decoding.resolve({ stop: f.stopDecode }); await flush()
    expect(f.stopDecode).toHaveBeenCalledOnce(); expect(f.stopTrack).toHaveBeenCalledOnce()
  })
  it('denied/unavailable camera shows one error and no leaked stream', async () => {
    const f = fixture(); f.adapter.acquire = async () => { throw new Error('denied') }
    startCamera(f.video, f.read, f.error, async () => f.adapter); await flush()
    expect(f.error).toHaveBeenCalledOnce(); expect(f.read).not.toHaveBeenCalled()
    expect(f.video.srcObject).toBeNull()
  })
  it('decoder errors release an already acquired stream', async () => {
    const f = fixture(); f.adapter.decode = async () => { throw new Error('decoder failed') }
    startCamera(f.video, f.read, f.error, async () => f.adapter); await flush()
    expect(f.stopTrack).toHaveBeenCalledOnce(); expect(f.error).toHaveBeenCalledOnce()
  })
})
