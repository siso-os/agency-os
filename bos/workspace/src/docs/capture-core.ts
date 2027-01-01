// Pure capture and private-note draft helpers (browser + server safe).
import type { Box } from '../base/box.ts'
import { newId, type Doc, type Lang, type Person } from '../base/model.ts'
import type { CaptureKind } from './kinds.ts'
import { makeDoc } from './pages.ts'
import { limitsOf } from '../roles/limits.ts'
import { lotOf } from '../roles/things.ts'
import type { Block } from './write.ts'

export function paper(text: string) {
  const [first = '', ...lines] = text.split(/\r?\n/)
  const title = Array.from(first).slice(0, 120).join('')
  if (first.length > title.length) lines.unshift(first.slice(title.length))
  const body: Block[] = lines.map(line => ({
    id: newId(),
    type: 'paragraph',
    content: line ? [{ type: 'text', text: line, styles: {} }] : [],
  }))
  return { title, body }
}

/** Whether this person may save a private Knowledge capture right now. */
export function canCapture(box: Box, me: Person, hasDocs: boolean): boolean {
  return !box.still && !me.left && !me.talent && me.access !== 'guest' && hasDocs &&
    limitsOf(box, me).every(({ roles, withheld }) => !withheld?.includes('docs.add') &&
      roles.some(role => { const lot = lotOf(role, 'docs'); return lot.sees !== 'none' && lot.add }))
}

function shortDate(at: number, lang: Lang): string {
  const d = new Date(at)
  const dd = String(d.getDate()).padStart(2, '0'), mm = String(d.getMonth() + 1).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0'), mi = String(d.getMinutes()).padStart(2, '0')
  return lang === 'vi' ? `${dd}/${mm} ${hh}:${mi}` : `${mm}/${dd} ${hh}:${mi}`
}

export function captureTitle(kind: CaptureKind, detail: string | undefined, at: number, lang: Lang): string {
  const clean = (detail ?? '').trim()
  if (kind === 'type' && clean) return Array.from(clean.split(/\r?\n/)[0]!).slice(0, 120).join('')
  if (kind === 'link' && clean) {
    try {
      const host = new URL(clean).hostname.replace(/^www\./, '')
      return lang === 'vi' ? `Liên kết: ${host}` : `Link: ${host}`
    } catch { /* fall through */ }
  }
  if (kind === 'file' && clean) {
    const base = clean.replace(/\.[^.]+$/, '').trim()
    if (base) return base.slice(0, 120)
  }
  const stamp = shortDate(at, lang)
  if (lang === 'vi') {
    if (kind === 'photo') return `Ảnh ${stamp}`
    if (kind === 'speak') return `Ghi âm ${stamp}`
    if (kind === 'link') return `Liên kết ${stamp}`
    if (kind === 'file') return `Tệp ${stamp}`
    return `Ghi chú ${stamp}`
  }
  if (kind === 'photo') return `Photo ${stamp}`
  if (kind === 'speak') return `Voice note ${stamp}`
  if (kind === 'link') return `Link ${stamp}`
  if (kind === 'file') return `File ${stamp}`
  return `Note ${stamp}`
}

export function isAutoTitle(title: string): boolean {
  return /^(Ảnh|Ghi âm|Liên kết|Tệp|Ghi chú|Photo|Voice note|Link|File|Note)\b/i.test(title.trim())
}

export function isSafeHttpUrl(raw: string): string | undefined {
  const trimmed = raw.trim()
  if (!trimmed) return undefined
  if (/^[a-z][a-z0-9+.-]*:/i.test(trimmed) && !/^https?:\/\//i.test(trimmed)) return undefined
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
  try {
    const url = new URL(withScheme)
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return undefined
    if (url.username || url.password || url.port) return undefined
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '')
    if (!host || host.endsWith('.')) return undefined
    if (host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local') || host.endsWith('.internal')) return undefined
    if (host.includes(':') || /^\d+\.\d+\.\d+\.\d+$/.test(host)) return undefined
    return url.href
  } catch {
    return undefined
  }
}

export interface CaptureInput {
  id?: string
  kind: CaptureKind
  title?: string
  text?: string
  url?: string
  fileId?: string
  fileName?: string
  mime?: string
  size?: number
  now?: number
  lang: Lang
}

/** Creates a private Knowledge doc (`only: [me]`), dated immediately, queued for background reading when needed. */
export function makeCaptureDoc(box: Box, input: CaptureInput): Doc {
  const now = input.now ?? Date.now()
  const id = input.id ?? newId()
  const me = box.me
  const text = (input.text ?? '').trim()
  const sourceUrl = input.kind === 'link' && input.url ? isSafeHttpUrl(input.url) : undefined
  const detail = input.kind === 'type' ? text : input.kind === 'link' ? sourceUrl : input.fileName
  const title = input.title?.trim() || captureTitle(input.kind, detail, now, input.lang)
  const parsed = input.kind === 'type' ? paper(input.text ?? '') : sourceUrl ? paper(sourceUrl) : { title, body: [] }
  const status = input.kind === 'type' ? 'done' : 'pending'
  const icon = input.kind === 'photo' ? 'Image:action'
    : input.kind === 'speak' ? 'Mic:action'
    : input.kind === 'link' ? 'Link:action'
    : input.kind === 'file' ? 'Paperclip:action'
    : 'FileText:action'
  return makeDoc(box, {
    id,
    title: input.kind === 'type' ? (input.title?.trim() || parsed.title || title) : title,
    icon,
    body: parsed.body,
    only: [me],
    by: me,
    at: now,
    made: now,
    capture: {
      kind: input.kind,
      status,
      ...(input.fileId ? { fileId: input.fileId } : {}),
      ...(input.fileName ? { fileName: input.fileName } : {}),
      ...(input.mime ? { mime: input.mime } : {}),
      ...(input.size !== undefined ? { size: input.size } : {}),
      ...(sourceUrl ? { sourceUrl } : {}),
    },
  })
}

export function markCaptureRetry(box: Box, doc: Doc): void {
  if (!doc.capture) return
  box.patch('doc', doc.id, {
    capture: {
      ...doc.capture,
      status: 'pending',
      error: undefined,
      retryCount: (doc.capture.retryCount ?? 0) + 1,
    },
  })
}

/** A draft owns one id for its entire life, including a refused first write. */
export function draft(box: Box) {
  const id = newId(), owner = box.me
  let cleared: string | undefined
  let sent: string | undefined, expected: ReturnType<typeof paper> | undefined
  return {
    id,
    get started() { return sent !== undefined },
    save(text: string) {
      if (sent === undefined && !text.trim()) return
      if (box.me !== owner || box.still) throw new Error('Access changed')
      const doc = box.one('doc', id)
      if (doc && (doc.only?.length !== 1 || doc.only[0] !== owner || doc.bin)) throw new Error('Access changed')
      if (doc && sent === text && expected && doc.title === expected.title && doc.body === expected.body) return
      const next = paper(text)
      if (doc) box.patch('doc', id, { ...next, at: Date.now() })
      else makeDoc(box, { id, only: [owner], ...next, capture: { kind: 'type', status: 'done' } })
      if (!text.trim() && sent?.trim()) cleared = sent
      if (text.trim()) cleared = undefined
      expected = next
      sent = text
    },
    get canRestore() { return cleared !== undefined },
    restore() {
      if (cleared === undefined || sent === undefined || box.me !== owner || box.still || !this.matches(sent)) return
      this.save(cleared)
    },
    matches(text: string) {
      const doc = box.one('doc', id)
      if (!doc || doc.bin || doc.only?.length !== 1 || doc.only[0] !== owner) return false
      return text === sent && !!expected && doc.title === expected.title &&
        (doc.body === expected.body || JSON.stringify(doc.body) === JSON.stringify(expected.body))
    },
  }
}
