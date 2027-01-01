// origin: siso build. Verifies static file serving supports HTTP Range (206/416) for Safari video playback and serves .vtt as text/vtt.
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { pages } from '../workspace/src/server/start.ts'

const dirs: string[] = []
afterEach(() => { while (dirs.length) rmSync(dirs.pop()!, { recursive: true, force: true }) })

function makeSite() {
  const root = mkdtempSync(join(tmpdir(), 'bos-pages-range-'))
  dirs.push(root)
  mkdirSync(join(root, 'help-video'), { recursive: true })
  const mp4 = Buffer.from(Array.from({ length: 256 }, (_, i) => i))
  writeFileSync(join(root, 'help-video', 'dang-nhap.mp4'), mp4)
  writeFileSync(join(root, 'help-video', 'dang-nhap.vi.vtt'), 'WEBVTT\n\n00:00.000 --> 00:02.000\nXin chào\n')
  writeFileSync(join(root, 'secret.txt'), 'nope')
  return { root, mp4, handle: pages(root) }
}

describe('pages() static serving for help films', () => {
  it('serves .vtt as text/vtt; charset=utf-8 and advertises Accept-Ranges', async () => {
    const { handle } = makeSite()
    const res = await handle(new Request('http://localhost/help-video/dang-nhap.vi.vtt'), '127.0.0.1')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe('text/vtt; charset=utf-8')
    expect(res.headers.get('accept-ranges')).toBe('bytes')
    expect(await res.text()).toContain('WEBVTT')
  })

  it('answers byte ranges with 206 Partial Content and exact bytes for GET and HEAD', async () => {
    const { handle, mp4 } = makeSite()
    const part = await handle(new Request('http://localhost/help-video/dang-nhap.mp4', { headers: { range: 'bytes=0-99' } }), '127.0.0.1')
    expect(part.status).toBe(206)
    expect(part.headers.get('content-type')).toBe('video/mp4')
    expect(part.headers.get('accept-ranges')).toBe('bytes')
    expect(part.headers.get('content-range')).toBe('bytes 0-99/256')
    expect(part.headers.get('content-length')).toBe('100')
    expect(Buffer.from(await part.arrayBuffer()).equals(mp4.subarray(0, 100))).toBe(true)

    const tail = await handle(new Request('http://localhost/help-video/dang-nhap.mp4', { headers: { range: 'bytes=-16' } }), '127.0.0.1')
    expect(tail.status).toBe(206)
    expect(tail.headers.get('content-range')).toBe('bytes 240-255/256')
    expect(Buffer.from(await tail.arrayBuffer()).equals(mp4.subarray(240))).toBe(true)

    const open = await handle(new Request('http://localhost/help-video/dang-nhap.mp4', { headers: { range: 'bytes=250-' } }), '127.0.0.1')
    expect(open.status).toBe(206)
    expect(open.headers.get('content-range')).toBe('bytes 250-255/256')
    expect(Buffer.from(await open.arrayBuffer()).equals(mp4.subarray(250))).toBe(true)

    const head = await handle(new Request('http://localhost/help-video/dang-nhap.mp4', { method: 'HEAD', headers: { range: 'bytes=0-9' } }), '127.0.0.1')
    expect(head.status).toBe(206)
    expect(head.headers.get('content-length')).toBe('10')
    expect((await head.arrayBuffer()).byteLength).toBe(0)
  })

  it('returns 416 for unsatisfiable ranges, 200 for malformed/multi-range, and keeps path traversal closed', async () => {
    const { handle, mp4 } = makeSite()
    const bad = await handle(new Request('http://localhost/help-video/dang-nhap.mp4', { headers: { range: 'bytes=999-1000' } }), '127.0.0.1')
    expect(bad.status).toBe(416)
    expect(bad.headers.get('content-range')).toBe('bytes */256')

    const multi = await handle(new Request('http://localhost/help-video/dang-nhap.mp4', { headers: { range: 'bytes=0-1, 4-5' } }), '127.0.0.1')
    expect(multi.status).toBe(200)
    expect((await multi.arrayBuffer()).byteLength).toBe(mp4.length)

    const trav = await handle(new Request('http://localhost/help-video/%2e%2e/../etc/passwd'), '127.0.0.1')
    expect(trav.status).toBe(404)
  })
})
