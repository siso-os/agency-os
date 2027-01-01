import { expect, it, vi } from 'vitest'
import { bare } from '../workspace/src/bare.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held, Role } from '../workspace/src/base/model.ts'
import { canCapture, isSafeHttpUrl, makeCaptureDoc, markCaptureRetry } from '../workspace/src/docs/capture-core.ts'
import { readCapture, runPendingCaptures } from '../workspace/src/docs/capture-server.ts'
import { findDocs } from '../workspace/src/docs/passages.ts'
import { openDoor } from '../workspace/src/masks/door.ts'

const ownerRole: Role = {
  id: 'owner',
  name: 'Chủ',
  icon: 'Shield',
  order: 1,
  opens: ['docs'],
  parts: { docs: { sees: 'all', add: true, change: true } },
  tables: {},
  by: 'owner',
  at: 1,
}

function makeBox() {
  const held: Held = bare({ name: 'Cửa Hàng Mẫu', lang: 'vi' }, { id: 'owner', name: 'Anh Minh' })
  held.doc = []
  held.role = [ownerRole]
  held.person!.push({ id: 'staff', name: 'Lan', role: 'Bán hàng', team: '', email: '', access: 'member', roles: ['owner'] })
  const box = new Box(memorySource(held), held)
  box.me = 'owner'
  return box
}

it('creates private dated capture docs with safe URL checks and retry state', () => {
  const box = makeBox()
  const owner = box.one('person', 'owner')!
  expect(canCapture(box, owner, true)).toBe(true)

  expect(isSafeHttpUrl('javascript:alert(1)')).toBeUndefined()
  expect(isSafeHttpUrl('file:///etc/passwd')).toBeUndefined()
  expect(isSafeHttpUrl('https://user:pass@example.com/a')).toBeUndefined()
  expect(isSafeHttpUrl('example.test/goi-y')).toBe('https://example.test/goi-y')

  const now = new Date('2026-12-31T08:15:00Z').getTime()
  const typed = makeCaptureDoc(box, { kind: 'type', text: 'Ý tưởng kệ gỗ\nĐặt ở tầng 2', now, lang: 'vi' })
  expect(typed.only).toEqual(['owner'])
  expect(typed.made).toBe(now)
  expect(typed.title).toBe('Ý tưởng kệ gỗ')
  expect(typed.capture).toMatchObject({ kind: 'type', status: 'done' })

  const photo = makeCaptureDoc(box, { kind: 'photo', fileId: 'f1', fileName: 'hoa-don.jpg', mime: 'image/jpeg', size: 1234, now, lang: 'vi' })
  expect(photo.only).toEqual(['owner'])
  expect(photo.title).toMatch(/^Ảnh /)
  expect(photo.capture).toMatchObject({ kind: 'photo', status: 'pending', fileId: 'f1', fileName: 'hoa-don.jpg' })

  box.patch('doc', photo.id, { capture: { ...photo.capture!, status: 'failed', error: 'Lỗi thử' } })
  markCaptureRetry(box, box.one('doc', photo.id)!)
  expect(box.one('doc', photo.id)?.capture).toMatchObject({ status: 'pending', retryCount: 1, error: undefined })
})

it('reads photos, links, files via data-os and keeps originals with clean Vietnamese errors on failure', async () => {
  const box = makeBox()
  const png10x10 = new Uint8Array([
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
    0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52,
    0, 0, 0, 10, 0, 0, 0, 10,
  ])
  const files = new Map<string, { bytes: Uint8Array<ArrayBuffer>; type: string; by: string }>([
    ['img-ok', { bytes: png10x10, type: 'image/png', by: 'owner' }],
    ['img-empty', { bytes: png10x10, type: 'image/png', by: 'owner' }],
    ['txt-1', { bytes: new Uint8Array(new TextEncoder().encode('# Quy định giao hàng\nGiao trước 17h mỗi ngày ở quận 1.')), type: 'text/markdown', by: 'owner' }],
  ])
  const keep = { file: async (id: string) => files.get(id) ?? null }

  const photoOk = makeCaptureDoc(box, { kind: 'photo', fileId: 'img-ok', fileName: 'note.png', mime: 'image/png', lang: 'vi' })
  const rOk = await readCapture(photoOk, {
    keep,
    aiSpeechAllowed: false,
    lang: 'vi',
    ocr: async () => 'Bàn ăn gỗ sồi\nGiá bán tham khảo mẫu mới',
  })
  expect(rOk).toMatchObject({ status: 'done', title: 'Bàn ăn gỗ sồi', readHow: 'image-text' })

  const photoBad = makeCaptureDoc(box, { kind: 'photo', fileId: 'img-empty', fileName: 'blur.png', mime: 'image/png', lang: 'vi' })
  const rBad = await readCapture(photoBad, {
    keep,
    aiSpeechAllowed: false,
    lang: 'vi',
    ocr: async () => '   ',
  })
  expect(rBad.status).toBe('failed')
  expect(rBad.error).toContain('giữ nguyên')
  expect(rBad.error).not.toMatch(/tesseract|whisper|ffmpeg|yt-dlp|data-os|openai/i)

  const linkDoc = makeCaptureDoc(box, { kind: 'link', url: 'https://example.com/bai-viet', lang: 'vi' })
  const rLink = await readCapture(linkDoc, {
    keep,
    aiSpeechAllowed: false,
    lang: 'vi',
    linkReader: async (url) => ({
      bytes: Buffer.from('<html><head><title>Cach bao quan go</title></head><body><h1>Cach bao quan go</h1><p>Lau bang khan am moi tuan.</p></body></html>'),
      name: 'bai-viet.html',
      title: 'Cách bảo quản gỗ',
      origin: url,
    }),
  })
  expect(rLink.status).toBe('done')
  expect(rLink.title).toBe('Cách bảo quản gỗ')
  expect(rLink.extracted).toContain('Lau bang khan am')

  const fileDoc = makeCaptureDoc(box, { kind: 'file', fileId: 'txt-1', fileName: 'giao-hang.md', mime: 'text/markdown', lang: 'vi' })
  const rFile = await readCapture(fileDoc, { keep, aiSpeechAllowed: false, lang: 'vi' })
  expect(rFile.status).toBe('done')
  expect(rFile.extracted).toContain('Giao trước 17h')
})

it('never sends voice notes to an AI key while disabled, noAi, or ZERO_EGRESS, and transcribes through masks/door only when owner opts in', async () => {
  const box = makeBox()
  const files = new Map<string, { bytes: Uint8Array<ArrayBuffer>; type: string; by: string }>([
    ['aud-1', { bytes: new Uint8Array([1, 2, 3, 4]), type: 'audio/webm', by: 'owner' }],
  ])
  const keep = { file: async (id: string) => files.get(id) ?? null, secrets: { get: async () => null, put: async () => {} } }
  const vault = { get: async (id: string) => (id === 'ai-openai' ? { key: 'sample-vault-value' } : null) }
  const fetchOff = vi.fn<typeof fetch>()
  const voice = makeCaptureDoc(box, { kind: 'speak', fileId: 'aud-1', fileName: 'ghi-am.webm', mime: 'audio/webm', lang: 'vi' })
  const doorOff = await openDoor({ keep, box, vault, zeroEgress: () => false, fetch: fetchOff })

  const denied = await readCapture(voice, {
    keep,
    aiSpeechAllowed: false,
    lang: 'vi',
    transcribeAudio: (req) => doorOff.transcribeAudio(req),
    speech: async () => ({ text: '', how: 'nothing here hears: install whisper.cpp' }),
  })
  expect(fetchOff).not.toHaveBeenCalled()
  expect(denied.status).toBe('failed')
  expect(denied.error).toContain('Bản ghi gốc vẫn được giữ nguyên')
  expect(denied.error).not.toMatch(/whisper|ffmpeg|tesseract|data-os|openai/i)

  // Even if caller forgets aiSpeechAllowed, masks/door still refuses while house switch is off, ZERO_EGRESS=1, or doc is noAi.
  const bypassed = await readCapture(voice, {
    keep,
    aiSpeechAllowed: true,
    lang: 'vi',
    transcribeAudio: (req) => doorOff.transcribeAudio(req),
    speech: async () => ({ text: '', how: 'nothing here hears' }),
  })
  expect(fetchOff).not.toHaveBeenCalled()
  expect(bypassed.status).toBe('failed')

  box.patch('house', 'house', { knowledgeAiSpeech: true })
  const doorZero = await openDoor({ keep, box, vault, zeroEgress: () => true, fetch: fetchOff })
  expect((await doorZero.transcribeAudio({ doc: voice, bytes: new Uint8Array([1, 2]), fileName: 'a.webm', mime: 'audio/webm', lang: 'vi' }))).toBeNull()
  expect(fetchOff).not.toHaveBeenCalled()

  box.patch('doc', voice.id, { noAi: true })
  const fetchOn = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify({ text: 'Nhắc gọi nhà cung cấp đèn gốm sáng mai' }), { status: 200 }))
  const doorOn = await openDoor({ keep, box, vault, zeroEgress: () => false, fetch: fetchOn })
  expect((await doorOn.transcribeAudio({ doc: box.one('doc', voice.id)!, bytes: new Uint8Array([1, 2]), fileName: 'a.webm', mime: 'audio/webm', lang: 'vi' }))).toBeNull()
  expect(fetchOn).not.toHaveBeenCalled()

  box.patch('doc', voice.id, { noAi: false })
  const allowed = await readCapture(box.one('doc', voice.id)!, {
    keep,
    aiSpeechAllowed: true,
    lang: 'vi',
    transcribeAudio: (req) => doorOn.transcribeAudio(req),
    speech: async () => ({ text: '', how: 'nothing here hears' }),
  })
  expect(fetchOn).toHaveBeenCalledTimes(1)
  expect(String(fetchOn.mock.calls[0]![0])).toBe('https://api.openai.com/v1/audio/transcriptions')
  expect(allowed).toMatchObject({ status: 'done', extracted: 'Nhắc gọi nhà cung cấp đèn gốm sáng mai', readHow: 'ai-audio' })
})

it('runs background queue, preserves custom title, keeps note private, and makes extracted text searchable', async () => {
  const box = makeBox()
  const files = new Map<string, { bytes: Uint8Array<ArrayBuffer>; type: string; by: string }>([
    ['f-auto', { bytes: new Uint8Array(new TextEncoder().encode('Biển báo mẫu đèn bàn gốm men rạn')), type: 'text/plain', by: 'owner' }],
    ['f-custom', { bytes: new Uint8Array(new TextEncoder().encode('Lưu ý nhập lô bình hoa tháng sau')), type: 'text/plain', by: 'owner' }],
  ])
  const keep = { file: async (id: string) => files.get(id) ?? null }
  const auto = makeCaptureDoc(box, { kind: 'file', fileId: 'f-auto', fileName: 'ghi-chu.txt', mime: 'text/plain', lang: 'vi' })
  // Simulate auto title so reader promotes first extracted line/title.
  box.patch('doc', auto.id, { title: 'Tệp 31/12 08:15' })
  const custom = makeCaptureDoc(box, { kind: 'file', fileId: 'f-custom', fileName: 'binh.txt', mime: 'text/plain', title: 'Kế hoạch bình hoa', lang: 'vi' })

  const count = await runPendingCaptures({ box, keep, inTurn: async (run) => run() })
  expect(count).toBe(2)

  const afterAuto = box.one('doc', auto.id)!
  expect(afterAuto.capture?.status).toBe('done')
  expect(afterAuto.capture?.extracted).toContain('đèn bàn gốm men rạn')
  expect(afterAuto.only).toEqual(['owner'])

  const afterCustom = box.one('doc', custom.id)!
  expect(afterCustom.title).toBe('Kế hoạch bình hoa')
  expect(afterCustom.capture?.status).toBe('done')

  // Accent-free search finds extracted content for owner only, never staff.
  const ownerHits = findDocs(box, ['den', 'ban', 'gom'])
  expect(ownerHits.some(h => h.doc.id === auto.id)).toBe(true)
  const staffBox = makeBox()
  for (const doc of [afterAuto, afterCustom]) staffBox.put('doc', doc)
  staffBox.me = 'staff'
  const staffHits = findDocs(staffBox, ['den', 'ban', 'gom'])
  expect(staffHits).toHaveLength(0)
})
