// Tests for downloading all photos of one product or a selected list of products as one valid ZIP
// with clear, collision-free file names and graceful skipping when a photo cannot be fetched.
import { describe, expect, it, vi } from 'vitest'
import type { Box } from '../workspace/src/base/box.ts'
import type { Kept } from '../workspace/src/base/model.ts'
import { fetchPicBytes } from '../workspace/src/goods-pics/pics-bring.ts'
import { buildPicsZip, collectPicsForZip, picsZipName } from '../workspace/src/goods-pics/pics-zip.ts'

/** Minimal ZIP reader for local file headers (method 0 stored, UTF-8 names). */
function readZip(bytes: Uint8Array): { name: string; bytes: Uint8Array }[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const decoder = new TextDecoder()
  const out: { name: string; bytes: Uint8Array }[] = []
  let offset = 0
  while (offset + 30 <= bytes.length && view.getUint32(offset, true) === 0x04034b50) {
    const flags = view.getUint16(offset + 6, true)
    const method = view.getUint16(offset + 8, true)
    expect(flags & 0x0800).toBe(0x0800)
    expect(method).toBe(0)
    const size = view.getUint32(offset + 18, true)
    const nameLen = view.getUint16(offset + 26, true)
    const extraLen = view.getUint16(offset + 28, true)
    const nameStart = offset + 30
    const dataStart = nameStart + nameLen + extraLen
    const name = decoder.decode(bytes.slice(nameStart, nameStart + nameLen))
    out.push({ name, bytes: bytes.slice(dataStart, dataStart + size) })
    offset = dataStart + size
  }
  expect(view.getUint32(offset, true)).toBe(0x02014b50)
  return out
}

const kept = (id: string, name: string, type = 'image/jpeg', url?: string): Kept => ({
  id, name, type, size: 4, folder: null, by: 'ann', at: 1, ...(url ? { url } : {}),
})

describe('product photo bulk ZIP download', () => {
  it('plans clear flat names for one product and per-product folders with dedupe for multiple products', () => {
    const files: Kept[] = [
      kept('f1', 'IMG_001.jpg'),
      kept('f2', 'IMG_002.png', 'image/png'),
      kept('f3', 'IMG_003.webp', 'image/webp'),
    ]
    const one = { id: 'p1', code: 'DEN-01', name: 'Đèn bàn học gỗ sồi', pictures: ['kept:f1', 'kept:f2', 'https://cdn.example.com/extra.jpg?v=2'] }
    const singlePlan = collectPicsForZip([one], files)
    expect(picsZipName([one])).toBe('den-01-den-ban-hoc-go-soi-photos.zip')
    expect(singlePlan.map((p) => p.entryName)).toEqual([
      'den-01-den-ban-hoc-go-soi-1.jpg',
      'den-01-den-ban-hoc-go-soi-2.png',
      'den-01-den-ban-hoc-go-soi-3.jpg',
    ])

    const two = { id: 'p2', code: 'DEN-01', name: 'Đèn bàn học gỗ sồi', pictures: ['kept:f3'] }
    const multiPlan = collectPicsForZip([one, two], files)
    expect(picsZipName([one, two])).toBe('product-photos-2.zip')
    expect(multiPlan.map((p) => p.entryName)).toEqual([
      'den-01-den-ban-hoc-go-soi/den-01-den-ban-hoc-go-soi-1.jpg',
      'den-01-den-ban-hoc-go-soi/den-01-den-ban-hoc-go-soi-2.png',
      'den-01-den-ban-hoc-go-soi/den-01-den-ban-hoc-go-soi-3.jpg',
      'den-01-den-ban-hoc-go-soi/den-01-den-ban-hoc-go-soi-1.webp',
    ])
  })

  it('writes a valid ZIP archive preserving exact bytes and deduplicating colliding filenames', () => {
    const a = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1])
    const b = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 2])
    const zip = buildPicsZip([
      { name: 'den-01/den-01-1.jpg', bytes: a },
      { name: 'den-01/den-01-1.jpg', bytes: b },
    ], Date.UTC(2026, 11, 31, 4, 0, 0))
    const entries = readZip(zip)
    expect(entries).toHaveLength(2)
    expect(entries[0]!.name).toBe('den-01/den-01-1.jpg')
    expect([...entries[0]!.bytes]).toEqual([...a])
    expect(entries[1]!.name).toBe('den-01/den-01-1 (2).jpg')
    expect([...entries[1]!.bytes]).toEqual([...b])
  })

  it('loads kept blobs from box.source.openFile and gracefully returns null on missing or failed remote photo', async () => {
    const sample = new Uint8Array([1, 2, 3, 4])
    const fakeBox = {
      source: {
        openFile: vi.fn(async (id: string) => (id === 'f1' ? new Blob([sample], { type: 'image/jpeg' }) : null)),
      },
    } as unknown as Box
    expect([...(await fetchPicBytes(fakeBox, { ref: 'kept:f1', file: kept('f1', 'a.jpg') }))!]).toEqual([1, 2, 3, 4])
    expect(await fetchPicBytes(fakeBox, { ref: 'kept:missing', file: kept('missing', 'b.jpg') })).toBeNull()

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response(null, { status: 404 }))
    try {
      expect(await fetchPicBytes(fakeBox, { ref: 'https://cdn.example.com/gone.jpg' })).toBeNull()
    } finally {
      fetchSpy.mockRestore()
    }
  })
})
