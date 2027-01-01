import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held } from '../workspace/src/base/model.ts'
import { imagePixels } from '../workspace/src/buying-papers/local-ocr.ts'
import { isSafeHttpUrl } from '../workspace/src/docs/capture-core.ts'
import { fetchLink, isInner, readCapture } from '../workspace/src/docs/capture-server.ts'
import { draft } from '../workspace/src/docs/draft.ts'
import type { Doc } from '../workspace/src/docs/kinds.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'
import { sees } from '../workspace/src/server/sight.ts'

function hugePng(w: number, h: number): Uint8Array {
  const b = new Uint8Array(32)
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
  const v = new DataView(b.buffer)
  v.setUint32(16, w, false)
  v.setUint32(20, h, false)
  return b
}

function hugeGif(w: number, h: number): Uint8Array {
  const b = new Uint8Array(16)
  b.set([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]) // GIF89a
  const v = new DataView(b.buffer)
  v.setUint16(6, w, true)
  v.setUint16(8, h, true)
  return b
}

function hugeWebpX(w: number, h: number): Uint8Array {
  const b = new Uint8Array(32)
  b.set([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x58])
  const wm = w - 1, hm = h - 1
  b[24] = wm & 0xff; b[25] = (wm >> 8) & 0xff; b[26] = (wm >> 16) & 0xff
  b[27] = hm & 0xff; b[28] = (hm >> 8) & 0xff; b[29] = (hm >> 16) & 0xff
  return b
}

describe('PR #2323 security reader fixes (#5, #6, #8, #11, #12)', () => {
  it('#5 revokes /p/ link when doc becomes only:[owner] via /api/changes', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'know-f5-'))
    const key = 'a'.repeat(32)
    const now = Date.now()
    const doc = (only?: string[]): Doc => ({
      id: 'doc-web-open', parent: null, order: 0, title: 'Open',
      body: [{ id: 'p1', type: 'paragraph', content: [{ type: 'text', text: 'WEB_PUBLIC_BODY', styles: {} }] }],
      by: 'owner', at: now, made: now, web: { key, by: 'owner', at: now }, ...(only ? { only } : {}),
    })
    const os = await serve({
      keep: sqliteKeep(dir),
      who: async () => 'owner',
      first: () => ({
        house: [{ id: 'house', name: 'Shop', currency: 'VND', zone: 'Asia/Ho_Chi_Minh', lang: 'vi', look: 'blue', ground: 'drawn:paper', places: ['docs'], me: 'owner' }],
        person: [{ id: 'owner', name: 'Owner', role: 'Owner', team: 'Shop', email: 'o@example.invalid', access: 'owner' }],
        doc: [doc()],
      }) as never,
    })
    try {
      expect((await os.fetch(new Request(`http://local.test/p/${key}`))).status).toBe(200)
      const ch = await os.fetch(new Request('http://local.test/api/changes', {
        method: 'POST',
        headers: { 'content-type': 'application/json', origin: 'http://local.test' },
        body: JSON.stringify({ changes: [{ id: 'c1', of: 'doc', item: 'doc-web-open', by: 'owner', at: now, was: doc(), now: doc(['owner']) }] }),
      }))
      expect(ch.status).toBe(200)
      expect((await os.fetch(new Request(`http://local.test/p/${key}`))).status).toBe(404)
    } finally {
      await os.close?.()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('#6 binds pictures imported by bring.ts to of: doc/<docId> so unrelated staff and bots cannot see them', () => {
    const src = readFileSync(resolve(import.meta.dirname, '../workspace/src/docs/bring.ts'), 'utf8')
    expect(src).toContain('of: `doc/${docId}`')
    const base = bare({ name: 'Shop', lang: 'vi' }, { id: 'owner', name: 'Owner' })
    const box = new Box(memorySource(), {
      ...base,
      person: [
        ...base.person!,
        { id: 'ops', name: 'Ops', role: 'Ops', team: 'Ops', email: 'ops@example.invalid', access: 'member' },
        { id: 'bot', name: 'Bot', role: 'Bot', team: 'AI', email: '', access: 'member', agent: true },
      ],
      doc: [{ id: 'd-priv', parent: null, order: 0, title: 'Secret', body: [], only: ['owner'], by: 'owner', at: 1, made: 1 }],
      file: [{ id: 'f-bring-pic', name: 'pic.png', folder: null, type: 'image/png', size: 10, by: 'owner', at: 1, of: 'doc/d-priv' }],
    } as unknown as Held)
    box.me = 'owner'
    const pic = box.one('file', 'f-bring-pic')!
    expect(sees(box, 'owner', 'file', pic)).toBe(true)
    expect(sees(box, 'ops', 'file', pic)).toBe(false)
    expect(sees(box, 'bot', 'file', pic)).toBe(false)
  })

  it('#8 blocks IPv4-compatible IPv6, local NAT64, Teredo, discard, password URLs, and internal hosts in isSafeHttpUrl', async () => {
    const dataOsLink = resolve(import.meta.dirname, '../../../data-os/src/link.ts')
    if (existsSync(dataOsLink)) {
      const { isInner, link: fetchLink } = (await import(/* @vite-ignore */ pathToFileURL(dataOsLink).href)) as {
        isInner: (addr: string) => boolean
        link: (url: string) => Promise<unknown>
      }
      for (const addr of ['::7f00:1', '64:ff9b:1::7f00:1', '2001::1', '0100::1', '::1', '::ffff:127.0.0.1']) {
        expect(isInner(addr), addr).toBe(true)
      }
      await expect(fetchLink('http://[::7f00:1]/')).rejects.toThrow(/own network/)
      await expect(fetchLink('http://[64:ff9b:1::7f00:1]/')).rejects.toThrow(/own network/)
      await expect(fetchLink('https://:pass@example.com/')).rejects.toThrow(/ordinary web address/)
      await expect(fetchLink('http://localhost/')).rejects.toThrow(/own network/)
    }

    const badUrls = [
      'http://127.0.0.1:41617/secret',
      'http://127.0.0.1/admin',
      'http://127.1/',
      'http://2130706433/',
      'http://0x7f000001/',
      'http://[::1]/',
      'http://[::7f00:1]/',
      'http://[::ffff:127.0.0.1]/',
      'http://[64:ff9b:1::7f00:1]/',
      'http://169.254.169.254/latest/meta-data/',
      'http://10.0.0.1/',
      'http://192.168.1.1/',
      'http://localhost/',
      'https://:pass@example.com/',
      'file:///etc/passwd',
    ]
    for (const u of badUrls) expect(isSafeHttpUrl(u), u).toBeUndefined()
    expect(isSafeHttpUrl('https://example.com/guide')).toBe('https://example.com/guide')
  })

  it('#11 rejects huge PNG/GIF/WebP dimensions on upload and before seeFile()', async () => {
    const png = hugePng(50_000, 50_000)
    const gif = hugeGif(50_000, 50_000)
    const webp = hugeWebpX(50_000, 50_000)
    expect(imagePixels(png)?.pixels).toBe(2_500_000_000)
    expect(imagePixels(gif)?.pixels).toBe(2_500_000_000)
    expect(imagePixels(webp)?.pixels).toBe(2_500_000_000)

    const capRes = await readCapture(
      { id: 'd1', parent: null, order: 0, title: 'Big', body: [], only: ['owner'], by: 'owner', at: 1, made: 1, capture: { kind: 'photo', status: 'pending', fileId: 'f1', fileName: 'bomb.gif', mime: 'image/gif' } },
      { keep: { file: async () => ({ bytes: new Uint8Array(gif), type: 'image/gif', by: 'owner' }) }, aiSpeechAllowed: false, lang: 'vi' },
    )
    expect(capRes.status).toBe('failed')
    expect(capRes.error).toContain('quá lớn')

    const dir = mkdtempSync(join(tmpdir(), 'know-f11-'))
    const os = await serve({
      keep: sqliteKeep(dir),
      who: async () => 'owner',
      first: () => ({
        house: [{ id: 'house', name: 'Shop', currency: 'VND', zone: 'Asia/Ho_Chi_Minh', lang: 'vi', look: 'blue', ground: 'drawn:paper', places: ['docs'], me: 'owner' }],
        person: [{ id: 'owner', name: 'Owner', role: 'Owner', team: 'Shop', email: 'o@example.invalid', access: 'owner' }],
      }) as never,
    })
    try {
      const rPng = await os.fetch(new Request('http://local.test/api/files/f-huge-png', { method: 'PUT', headers: { 'content-type': 'image/png', origin: 'http://local.test' }, body: png as BodyInit }))
      const rGif = await os.fetch(new Request('http://local.test/api/files/f-huge-gif', { method: 'PUT', headers: { 'content-type': 'image/gif', origin: 'http://local.test' }, body: gif as BodyInit }))
      expect(rPng.status).toBe(413)
      expect(rGif.status).toBe(413)
    } finally {
      await os.close?.()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('#12 restores live quick-note safeguards (draft, restore on clear, IME, offline wait, popstate)', () => {
    const base = bare({ name: 'Shop', lang: 'vi' }, { id: 'owner', name: 'Owner' })
    const box = new Box(memorySource(), base as unknown as Held)
    box.me = 'owner'
    const d = draft(box)
    d.save('Ý tưởng gốm sáng nay')
    expect(d.started).toBe(true)
    expect(box.one('doc', d.id)?.only).toEqual(['owner'])
    d.save('')
    expect(d.canRestore).toBe(true)
    d.restore()
    expect(box.one('doc', d.id)?.title).toBe('Ý tưởng gốm sáng nay')

    const captureSrc = [
      readFileSync(resolve(import.meta.dirname, '../workspace/src/docs/capture.tsx'), 'utf8'),
      readFileSync(resolve(import.meta.dirname, '../workspace/src/docs/use-capture.ts'), 'utf8'),
    ].join('\n')
    expect(captureSrc).toContain('onCompositionStart')
    expect(captureSrc).toContain('onCompositionEnd')
    expect(captureSrc).toContain('isComposing')
    expect(captureSrc).toContain('waitsWith')
    expect(captureSrc).toContain('popstate')
    expect(captureSrc).toContain('500')
    expect(captureSrc).toContain('canRestore')
  })
})
