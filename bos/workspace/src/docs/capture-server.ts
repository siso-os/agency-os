// Server-only background reader for quick captures. Self-contained readers (`capture-readers.ts`) keep `bos` standalone.
// Never sends user audio to any outside service unless `house.knowledgeAiSpeech === true` AND an AI key is configured.
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { providerById } from '@siso-blocks/loop'
import { fetchLink, isInner, readBytes, seeFile } from './capture-readers.ts'
export { fetchLink, isInner }
import { imagePixels, localOcr, MAX_IMAGE_PIXELS, ocrStand, whatIs } from '../buying-papers/local-ocr.ts'
import type { Box } from '../base/box.ts'
import type { Doc, Lang } from '../base/model.ts'
import type { CaptureMeta } from './kinds.ts'
import type { Keep } from '../server/sql.ts'
import type { Vault } from '../server/vault.ts'
import { isAutoTitle } from './capture-core.ts'

const MAX_EXTRACTED = 80_000
const SAY = {
  noFile: {
    vi: 'Không tìm thấy bản gốc trên máy chủ. Bạn có thể tải lên lại.',
    en: 'Original file was not found on the server. Please upload it again.',
  },
  noUrl: {
    vi: 'Địa chỉ liên kết không hợp lệ.',
    en: 'Link address is not valid.',
  },
  noOcr: {
    vi: 'Máy chủ chưa có bộ đọc chữ từ ảnh. Ảnh gốc vẫn được giữ nguyên.',
    en: 'Text recognition from images is not available on this server. Original image kept.',
  },
  tooBig: {
    vi: 'Ảnh có độ phân giải quá lớn để đọc. Ảnh gốc vẫn được giữ nguyên.',
    en: 'That picture is too large to read. Original image kept.',
  },
  emptyOcr: {
    vi: 'Không thấy chữ rõ ràng trong ảnh. Ảnh gốc vẫn được giữ nguyên.',
    en: 'No clear text was found in this image. Original image kept.',
  },
  noSpeech: {
    vi: 'Máy chủ chưa bật chuyển ghi âm thành chữ. Bản ghi gốc vẫn được giữ nguyên. Chủ cửa hàng có thể bật tuỳ chọn dùng khoá AI trong Cài đặt.',
    en: 'Voice transcription is not enabled on this server. Original audio kept. The owner can enable optional AI transcription in Settings.',
  },
  aiSpeechFail: {
    vi: 'Dịch vụ AI chưa chuyển được bản ghi âm sang chữ. Bản ghi gốc vẫn được giữ nguyên.',
    en: 'The configured AI service could not transcribe this recording. Original audio kept.',
  },
  linkFail: {
    vi: 'Không tải được nội dung từ liên kết này. Liên kết gốc vẫn được giữ nguyên.',
    en: 'Could not read the page behind this link. Original link kept.',
  },
  fileFail: {
    vi: 'Chưa đọc được nội dung chữ trong tệp này. Tệp gốc vẫn được giữ nguyên.',
    en: 'Could not extract text from this file. Original file kept.',
  },
} as const

export interface ReadResult {
  status: 'done' | 'failed'
  title?: string
  extracted?: string
  readHow?: string
  error?: string
}

export interface CaptureDeps {
  keep: Pick<Keep, 'file'>
  vault?: Pick<Vault, 'get'>
  aiSpeechAllowed: boolean
  lang: Lang
  home?: string
  fetchFn?: typeof fetch
  ocr?: (bytes: Uint8Array) => Promise<string>
  speech?: (file: string, home: string) => Promise<{ text: string; how: string }>
  linkReader?: (url: string) => Promise<{ bytes: Buffer; name: string; title?: string; origin: string }>
  bytesReader?: (bytes: Buffer, name: string) => { kind: string; title?: string; text: string; how: string }
}

const cleanExtracted = (text: string) => text.replace(/\r\n/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim().slice(0, MAX_EXTRACTED)
const firstLineTitle = (text: string) => {
  const line = text.split('\n').map(s => s.trim()).find(s => s.length >= 4)
  return line ? Array.from(line).slice(0, 96).join('') : undefined
}
const cleanUserError = (why: string, fallback: string) => {
  // Strip any internal tool or library names from messages a shop user might read.
  if (/tesseract|whisper|ffmpeg|yt-dlp|poppler|pdftotext|pdftoppm|osascript|data-os/i.test(why)) return fallback
  return fallback
}

async function transcribeWithOpenAi(bytes: Uint8Array, fileName: string, mime: string, vault: Pick<Vault, 'get'> | undefined, lang: Lang, fetchFn: typeof fetch): Promise<ReadResult | null> {
  const creds = await vault?.get('ai-openai')
  const key = creds?.key?.trim()
  const base = (creds?.url?.trim() || providerById('openai')?.baseUrl || '').replace(/\/+$/, '')
  if (!key || !base) return null
  try {
    const form = new FormData()
    form.append('file', new Blob([bytes as BlobPart], { type: mime || 'audio/webm' }), fileName || 'recording.webm')
    form.append('model', 'whisper-1')
    form.append('language', lang === 'vi' ? 'vi' : 'en')
    const res = await fetchFn(`${base}/audio/transcriptions`, {
      method: 'POST',
      headers: { authorization: `Bearer ${key}` },
      body: form,
      signal: AbortSignal.timeout(60_000),
    })
    if (!res.ok) return { status: 'failed', error: SAY.aiSpeechFail[lang] }
    const data = await res.json() as { text?: string }
    const text = cleanExtracted(data.text ?? '')
    if (!text) return { status: 'failed', error: SAY.aiSpeechFail[lang] }
    return { status: 'done', extracted: text, title: firstLineTitle(text), readHow: 'ai-audio' }
  } catch {
    return { status: 'failed', error: SAY.aiSpeechFail[lang] }
  }
}

export async function readCapture(doc: Doc, deps: CaptureDeps): Promise<ReadResult> {
  const cap = doc.capture
  if (!cap || cap.kind === 'type') return { status: 'done' }
  const { lang, home = tmpdir() } = deps
  const reader = deps.bytesReader ?? readBytes

  if (cap.kind === 'link') {
    if (!cap.sourceUrl) return { status: 'failed', error: SAY.noUrl[lang] }
    try {
      const put = await (deps.linkReader ?? fetchLink)(cap.sourceUrl)
      const parsed = reader(put.bytes, put.name)
      const text = cleanExtracted(parsed.text)
      if (!text) return { status: 'failed', error: SAY.linkFail[lang] }
      const title = (put.title || parsed.title || firstLineTitle(text))?.slice(0, 120)
      return { status: 'done', extracted: text, ...(title ? { title } : {}), readHow: 'link' }
    } catch (error) {
      return { status: 'failed', error: cleanUserError(String((error as Error)?.message ?? ''), SAY.linkFail[lang]) }
    }
  }

  if (!cap.fileId) return { status: 'failed', error: SAY.noFile[lang] }
  const stored = await deps.keep.file(cap.fileId)
  if (!stored?.bytes?.length) return { status: 'failed', error: SAY.noFile[lang] }
  const fileName = cap.fileName || `capture${extname(cap.mime ?? '') || ''}`

  if (cap.kind === 'photo') {
    const dims = imagePixels(stored.bytes)
    if (!dims || dims.width === 0 || dims.height === 0 || dims.pixels > MAX_IMAGE_PIXELS) {
      return { status: 'failed', error: SAY.tooBig[lang] }
    }
    try {
      let text = ''
      if (deps.ocr) {
        text = await deps.ocr(stored.bytes)
      } else if (whatIs(stored.bytes) && (await ocrStand()).pictures) {
        text = await localOcr().extract(stored.bytes, stored.type)
      } else {
        const dir = await mkdtemp(join(tmpdir(), 'know-cap-'))
        try {
          const ext = extname(fileName) || '.img'
          const filePath = join(dir, `one${ext}`)
          await writeFile(filePath, stored.bytes, { mode: 0o600 })
          const seen = await seeFile(filePath, 'image', home)
          if (!seen.text && /nothing here|install|could not/i.test(seen.how)) {
            return { status: 'failed', error: SAY.noOcr[lang] }
          }
          text = seen.text
        } finally { await rm(dir, { recursive: true, force: true }) }
      }
      const cleaned = cleanExtracted(text)
      if (!cleaned) return { status: 'failed', error: SAY.emptyOcr[lang] }
      return { status: 'done', extracted: cleaned, title: firstLineTitle(cleaned), readHow: 'image-text' }
    } catch {
      return { status: 'failed', error: SAY.noOcr[lang] }
    }
  }

  if (cap.kind === 'speak') {
    const dir = await mkdtemp(join(tmpdir(), 'know-cap-'))
    try {
      const ext = extname(fileName) || '.webm'
      const filePath = join(dir, `voice${ext}`)
      await writeFile(filePath, stored.bytes, { mode: 0o600 })
      const seen = await (deps.speech ?? ((p, h) => seeFile(p, 'sound', h)))(filePath, home)
      const localText = cleanExtracted(seen.text)
      if (localText) return { status: 'done', extracted: localText, title: firstLineTitle(localText), readHow: 'local-audio' }
    } catch { /* fall through to opt-in check */ }
    finally { await rm(dir, { recursive: true, force: true }) }

    if (deps.aiSpeechAllowed) {
      const remote = await transcribeWithOpenAi(stored.bytes, fileName, stored.type, deps.vault, lang, deps.fetchFn ?? fetch)
      if (remote) return remote
    }
    return { status: 'failed', error: SAY.noSpeech[lang] }
  }

  // kind === 'file'
  try {
    const buf = Buffer.from(stored.bytes)
    const parsed = reader(buf, fileName)
    let text = cleanExtracted(parsed.text)
    if (!text && parsed.kind === 'document' && fileName.toLowerCase().endsWith('.pdf')) {
      const stand = await ocrStand().catch(() => ({ words: false, pictures: false, missing: [] }))
      if (stand.pictures && whatIs(stored.bytes) === 'pdf') {
        text = cleanExtracted(await Promise.resolve(localOcr().extract(stored.bytes, 'application/pdf')).catch(() => ''))
      }
    }
    if (!text) return { status: 'failed', error: cleanUserError(parsed.how, SAY.fileFail[lang]) }
    const title = (parsed.title || undefined)?.slice(0, 120)
    return { status: 'done', extracted: text, ...(title ? { title } : {}), readHow: 'file-text' }
  } catch {
    return { status: 'failed', error: SAY.fileFail[lang] }
  }
}

let running = false
/** Processes pending Knowledge captures one at a time so a 2-core shop server stays responsive. */
export async function runPendingCaptures(opts: {
  box: Box
  keep: Pick<Keep, 'file'>
  vault?: Pick<Vault, 'get'>
  home?: string
  inTurn: <T>(run: () => Promise<T>) => Promise<T>
  maxPerPass?: number
}): Promise<number> {
  if (running) return 0
  running = true
  let done = 0
  try {
    const max = opts.maxPerPass ?? 3
    for (let i = 0; i < max; i++) {
      const target = await opts.inTurn(async () => {
        const doc = opts.box.all('doc').find(d => !d.bin && d.capture?.status === 'pending')
        if (!doc) return null
        opts.box.patch('doc', doc.id, { capture: { ...doc.capture!, status: 'reading', error: undefined } })
        await opts.box.settled()
        return { doc: structuredClone(doc), lang: opts.box.one('house', 'house')?.lang ?? 'vi', aiSpeechAllowed: opts.box.one('house', 'house')?.knowledgeAiSpeech === true }
      })
      if (!target) break
      const result = await readCapture(target.doc, {
        keep: opts.keep,
        vault: opts.vault,
        aiSpeechAllowed: target.aiSpeechAllowed,
        lang: target.lang,
        home: opts.home,
      })
      await opts.inTurn(async () => {
        const cur = opts.box.one('doc', target.doc.id)
        if (!cur || !cur.capture || cur.bin) return
        const nextCap: CaptureMeta = {
          ...cur.capture,
          status: result.status,
          readAt: Date.now(),
          ...(result.extracted ? { extracted: result.extracted } : {}),
          ...(result.readHow ? { readHow: result.readHow } : {}),
          ...(result.error ? { error: result.error } : { error: undefined }),
        }
        const updateTitle = result.status === 'done' && result.title && isAutoTitle(cur.title)
        opts.box.patch('doc', cur.id, {
          capture: nextCap,
          ...(updateTitle ? { title: result.title } : {}),
        })
        await opts.box.settled()
      })
      done++
    }
  } finally {
    running = false
  }
  return done
}
