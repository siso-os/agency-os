// Files over 25 MB, each for a named purpose. The purpose says which types and how large; the first bytes have to be what
// was said; and the pieces are counted as they come, so a file that lies about its size stops early.
import { createHash, type Hash } from 'node:crypto'
import { must, Refusal } from './refusal.ts'

const MB = 1024 * 1024
export type Purpose = Readonly<{ types: readonly string[]; maxBytes: number }>
/** A house may give its own table; these are a start. No type here can run in a browser (no HTML, no SVG). */
export const PURPOSES: Readonly<Record<string, Purpose>> = Object.freeze({
  avatar: { types: ['image/jpeg', 'image/png', 'image/webp'], maxBytes: 5 * MB },
  evidence: { types: ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'], maxBytes: 50 * MB },
  document: { types: ['application/pdf', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'text/csv'], maxBytes: 100 * MB },
  recording: { types: ['audio/mpeg', 'audio/wav', 'audio/mp4'], maxBytes: 500 * MB },
  video: { types: ['video/mp4', 'video/webm'], maxBytes: 2048 * MB },
})
/** Above this a file comes in pieces. */
export const ONE_PIECE = 25 * MB
export const PIECE = 8 * MB
const WINDOW = 64 * 1024 + 22, HEAD = 4096

const ascii = (bytes: Uint8Array, from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to))
const starts = (bytes: Uint8Array, ...want: number[]) => bytes.length >= want.length && want.every((one, at) => bytes[at] === one)
const isZip = (b: Uint8Array) => starts(b, 0x50, 0x4b, 3, 4)
/** Phone photos (HEIC, AVIF) come in the same box as a film, under their own brand. */
const isMp4 = (b: Uint8Array) => ascii(b, 4, 8) === 'ftyp' && !/^(?:hei|hev|mif1|msf1|avi)/.test(ascii(b, 8, 12))
const MAGIC: Readonly<Record<string, (bytes: Uint8Array) => boolean>> = {
  'image/jpeg': b => starts(b, 0xff, 0xd8, 0xff),
  'image/png': b => starts(b, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a),
  'image/webp': b => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WEBP',
  'application/pdf': b => ascii(b, 0, 5) === '%PDF-',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': isZip,
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': isZip,
  'audio/mpeg': b => ascii(b, 0, 3) === 'ID3' || (b[0] === 0xff && ((b[1] ?? 0) & 0xe0) === 0xe0 && ((b[1] ?? 0) & 0x06) !== 0),
  'audio/wav': b => ascii(b, 0, 4) === 'RIFF' && ascii(b, 8, 12) === 'WAVE',
  'audio/mp4': isMp4,
  'video/mp4': isMp4,
  'video/webm': b => starts(b, 0x1a, 0x45, 0xdf, 0xa3),
  // Text has no signature: what it may not be is one of the others, and it holds no zero byte (checked in every piece).
  'text/csv': b => !starts(b, 0x4d, 0x5a) && !starts(b, 0x7f, 0x45, 0x4c, 0x46) && !isZip(b) && ascii(b, 0, 5) !== '%PDF-',
}
/** What a browser would open as a page is in the first bytes; a script stuck on behind is in the last. A PDF
 *  may quote a page in its notes, and nothing opens it as one: it begins with its own signature. */
const PAGE = /<(?:!doctype\s+html|html|script|svg|iframe)\b|<\?php/i, SCRIPT = /<script\b|<\?php/i

/** A zip is read from its end, so one can hide behind any other file. Its closing record has to end exactly at the end. */
function zipAtEnd(tail: Uint8Array): boolean {
  for (let at = tail.length - 22; at >= 0; at--) {
    if (tail[at] === 0x50 && tail[at + 1] === 0x4b && tail[at + 2] === 5 && tail[at + 3] === 6 && at + 22 + tail[at + 20]! + tail[at + 21]! * 256 === tail.length) return true
  }
  return false
}

export type UploadPlan = Readonly<{ purpose: string; name: string; type: string; size: number; sha256: string; pieces: number; pieceBytes: number }>

/** Before a byte is sent: may this file come at all, and in how many pieces. */
export function planUpload(asked: { purpose: string; name: string; type: string; size: number; sha256: string }, purposes: Readonly<Record<string, Purpose>> = PURPOSES): UploadPlan {
  const purpose = Object.hasOwn(purposes, asked.purpose) ? purposes[asked.purpose] : undefined
  must(purpose, 'UNKNOWN_PURPOSE', 'Say what this file is for')
  const type = asked.type.toLowerCase()
  must(purpose.types.includes(type) && Object.hasOwn(MAGIC, type), 'TYPE_NOT_ALLOWED', `A file for ${asked.purpose} cannot be ${asked.type || 'of no type'}`)
  must(Number.isSafeInteger(asked.size) && asked.size > 0, 'BAD_SIZE', 'This file is empty or has no size')
  must(asked.size <= purpose.maxBytes, 'TOO_LARGE', `A file for ${asked.purpose} holds up to ${Math.floor(purpose.maxBytes / MB)} MB`)
  must(/^[0-9a-f]{64}$/.test(asked.sha256), 'BAD_DIGEST', 'The SHA-256 of the file is missing')
  must(asked.name.length > 0 && asked.name.length <= 255 && !/[\0-\x1f/\\]/.test(asked.name), 'BAD_NAME', 'This file name cannot be kept')
  const pieceBytes = asked.size > ONE_PIECE ? PIECE : asked.size
  return Object.freeze({ purpose: asked.purpose, name: asked.name, type, size: asked.size, sha256: asked.sha256, pieces: Math.ceil(asked.size / pieceBytes), pieceBytes })
}

/** Follows one upload piece by piece, holding only its first and last 64 KB. Keep each piece where nobody can open it until `finish` returned. */
export class UploadGate {
  readonly plan: UploadPlan
  #next = 0
  #bytes = 0
  #head = new Uint8Array(0)
  #tail = new Uint8Array(0)
  #hash: Hash = createHash('sha256')
  #over: Refusal | null = null

  constructor(plan: UploadPlan) { this.plan = plan }

  get received(): Readonly<{ pieces: number; bytes: number }> { return { pieces: this.#next, bytes: this.#bytes } }

  /** After one refusal the upload is dead: every later call gives the same answer. */
  #run<T>(step: () => T): T {
    if (this.#over) throw this.#over
    try { return step() } catch (error) { if (error instanceof Refusal) this.#over = error; throw error }
  }

  piece(index: number, bytes: Uint8Array): void {
    this.#run(() => {
      const { plan } = this
      must(index === this.#next && index < plan.pieces, 'PIECE_ORDER', `Piece ${this.#next} is next, not ${index}`)
      const due = index === plan.pieces - 1 ? plan.size - plan.pieceBytes * index : plan.pieceBytes
      must(bytes.length <= due, 'TOO_LARGE', 'More came than was said')
      must(bytes.length === due, 'PIECE_SHORT', `Piece ${index} is not whole`)
      const head = this.#head.length < HEAD ? joined(this.#head, bytes.subarray(0, HEAD - this.#head.length)) : this.#head
      if (index === 0) must(MAGIC[plan.type]!(head), 'TYPE_MISMATCH', `This is not ${plan.type}, whatever its name says`)
      if (plan.type.startsWith('text/')) must(!bytes.includes(0), 'TYPE_MISMATCH', 'This is not plain text')
      this.#head = head
      this.#tail = bytes.length >= WINDOW ? bytes.slice(-WINDOW) : joined(this.#tail, bytes).slice(-WINDOW)
      this.#hash.update(bytes); this.#bytes += bytes.length; this.#next += 1
    })
  }

  /** Every piece is here: only now may the file be opened by anybody. */
  finish(): Readonly<{ type: string; size: number; sha256: string }> {
    return this.#run(() => {
      const { plan } = this
      must(this.#next === plan.pieces && this.#bytes === plan.size, 'INCOMPLETE', `${this.#next} of ${plan.pieces} pieces came`)
      const { type } = plan, office = type.startsWith('application/vnd.openxmlformats')
      must(type === 'application/pdf' || (!PAGE.test(latin(this.#head)) && !SCRIPT.test(latin(this.#tail))), 'POLYGLOT', 'This file also holds a web page or a script')
      must(type === 'application/pdf' || !latin(this.#head).slice(0, 1024).includes('%PDF-'), 'POLYGLOT', 'This file is also a PDF')
      must(office === zipAtEnd(this.#tail), office ? 'TYPE_MISMATCH' : 'POLYGLOT', office ? 'This document is broken' : 'This file is also an archive')
      const sha256 = this.#hash.digest('hex')
      must(sha256 === plan.sha256, 'DIGEST_MISMATCH', 'The file changed on its way')
      this.#over = new Refusal('FINISHED', 'This upload is done')
      return { type, size: plan.size, sha256 }
    })
  }
}

function joined(a: Uint8Array, b: Uint8Array): Uint8Array<ArrayBuffer> {
  const both = new Uint8Array(a.length + b.length)
  both.set(a); both.set(b, a.length)
  return both
}
const latin = (bytes: Uint8Array) => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('latin1')
