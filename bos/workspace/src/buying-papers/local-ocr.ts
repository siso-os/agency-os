// origin: siso build. Reads a photo or a PDF of an invoice on the machine this runs on, with programs installed there: pdftotext for a PDF that carries its
// words, pdftoppm and tesseract for a scan or a photo. No program is asked over a shell, no paper leaves the machine, and none is kept: each lies in a
// folder of its own that is thrown away after. Server only, so it is never imported by a page (`door.ts` opens it when it is asked for).
import { execFile } from 'node:child_process'
import { constants } from 'node:fs'
import { access, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { LocalOcr } from './ocr.ts'

export type OcrWhy = 'unavailable' | 'type' | 'size' | 'late' | 'busy' | 'failed'
export class LocalOcrError extends Error {
  readonly why: OcrWhy
  constructor(why: OcrWhy, message: string) { super(message); this.name = 'LocalOcrError'; this.why = why }
}
export interface OcrOptions {
  /** Where the programs may lie, the first that has one wins. Never the PATH of whoever started this. */ folders?: readonly string[]
  /** All the time one paper gets, in milliseconds. */ longest?: number
  /** Where papers lie while they are read. */ room?: string
}
export const MAX_IMAGE_PIXELS = 60_000_000
const FOLDERS = ['/usr/bin', '/usr/local/bin', '/opt/homebrew/bin'], LONGEST = 45_000, MOST = 25 * 1024 * 1024, MOST_WORDS = 2_000_000, PAGES = 10, SIDE = 3_508, DOTS = MAX_IMAGE_PIXELS, WAITING = 4
type Tool = 'pdftotext' | 'pdftoppm' | 'tesseract'

async function find(tool: Tool, folders: readonly string[]): Promise<string | undefined> {
  for (const folder of folders) { const path = join(folder, tool); try { await access(path, constants.X_OK); return path } catch { /* not here */ } }
  return undefined
}
async function need(tool: Tool, folders: readonly string[]): Promise<string> {
  const path = await find(tool, folders); if (!path) throw new LocalOcrError('unavailable', `${tool} is not installed on this machine.`); return path
}
/** Starts one program with its words apart: nothing here is ever read by a shell. */
function run(path: string, words: readonly string[], cwd: string, until: number): Promise<string> {
  const left = until - Date.now()
  if (left <= 0) return Promise.reject(new LocalOcrError('late', 'That took too long to read.'))
  return new Promise((done, fail) => {
    execFile(path, [...words], { cwd, timeout: left, killSignal: 'SIGKILL', maxBuffer: MOST_WORDS, encoding: 'utf8', shell: false, windowsHide: true, env: { LC_ALL: 'C.UTF-8', HOME: cwd, TMPDIR: cwd, OMP_THREAD_LIMIT: '1', ...(process.env.TESSDATA_PREFIX ? { TESSDATA_PREFIX: process.env.TESSDATA_PREFIX } : {}) } }, (error, out) => {
      if (!error) done(out)
      else fail(error.killed && Date.now() >= until - 50 ? new LocalOcrError('late', 'That took too long to read.') : new LocalOcrError('failed', 'The paper could not be read.'))
    })
  })
}

type What = 'pdf' | 'png' | 'jpeg'
/** What it is by its own first bytes, never by its name: tesseract would take a text file as a list of files and addresses to open. */
export function whatIs(bytes: Uint8Array): What | undefined {
  const starts = (...head: number[]) => head.every((byte, n) => bytes[n] === byte)
  return starts(0x25, 0x50, 0x44, 0x46, 0x2d) ? 'pdf' : starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a) ? 'png' : starts(0xff, 0xd8, 0xff) ? 'jpeg' : undefined
}
/** Reads pixel dimensions from PNG, JPEG, GIF, WebP, or BMP headers before any decoder touches the file. */
export function imagePixels(bytes: Uint8Array): { width: number; height: number; pixels: number } | undefined {
  const starts = (...head: number[]) => bytes.length >= head.length && head.every((byte, n) => bytes[n] === byte)
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const pair = (w: number, h: number) => ({ width: w, height: h, pixels: w * h })
  // PNG
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) {
    if (bytes.length < 24 || bytes[12] !== 0x49 || bytes[13] !== 0x48 || bytes[14] !== 0x44 || bytes[15] !== 0x52) return undefined
    return pair(view.getUint32(16, false), view.getUint32(20, false))
  }
  // GIF87a / GIF89a
  if (starts(0x47, 0x49, 0x46, 0x38) && bytes.length >= 6 && (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61) {
    return bytes.length >= 10 ? pair(view.getUint16(6, true), view.getUint16(8, true)) : undefined
  }
  // BMP
  if (starts(0x42, 0x4d)) {
    return bytes.length >= 26 ? pair(Math.abs(view.getInt32(18, true)), Math.abs(view.getInt32(22, true))) : undefined
  }
  // WebP (VP8X / VP8L / VP8 )
  if (starts(0x52, 0x49, 0x46, 0x46) && bytes.length >= 16 && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
    const chunk = String.fromCharCode(bytes[12]!, bytes[13]!, bytes[14]!, bytes[15]!)
    if (chunk === 'VP8X' && bytes.length >= 30) {
      const w = 1 + (bytes[24]! | (bytes[25]! << 8) | (bytes[26]! << 16))
      const h = 1 + (bytes[27]! | (bytes[28]! << 8) | (bytes[29]! << 16))
      return pair(w, h)
    }
    if (chunk === 'VP8L' && bytes.length >= 25) {
      const n = view.getUint32(21, true)
      return pair(1 + (n & 0x3fff), 1 + ((n >>> 14) & 0x3fff))
    }
    if (chunk === 'VP8 ' && bytes.length >= 30 && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
      return pair(view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff)
    }
    return undefined
  }
  // JPEG
  if (starts(0xff, 0xd8, 0xff)) {
    for (let at = 2; at + 9 <= bytes.length;) {
      if (bytes[at] !== 0xff) return undefined
      const mark = bytes[at + 1]!
      if (mark === 0xff) { at += 1; continue }
      if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark)) {
        return pair(view.getUint16(at + 7, false), view.getUint16(at + 5, false))
      }
      if (at + 4 > bytes.length) return undefined
      at += 2 + view.getUint16(at + 2, false)
    }
    return undefined
  }
  return undefined
}
/** How many dots a picture says it has, before anything opens it. */
function dotsOf(bytes: Uint8Array, _what: 'png' | 'jpeg'): number | undefined {
  return imagePixels(bytes)?.pixels
}

const languages = new Map<string, Promise<string>>()
/** Vietnamese and English where the machine has both, else English alone: figures and codes still come through, the marks on the letters do not. */
function languageOf(tesseract: string, cwd: string, until: number): Promise<string> {
  let one = languages.get(tesseract)
  if (!one) {
    one = run(tesseract, ['--list-langs'], cwd, until).then((out) => {
      const has = new Set(out.split(/\s+/)); if (!has.has('eng')) throw new LocalOcrError('unavailable', 'tesseract has no English here.')
      return has.has('vie') ? 'vie+eng' : 'eng'
    })
    languages.set(tesseract, one); one.catch(() => languages.delete(tesseract))
  }
  return one
}

async function read(bytes: Uint8Array, { folders = FOLDERS, longest = LONGEST, room = tmpdir() }: OcrOptions): Promise<string> {
  const what = whatIs(bytes), until = Date.now() + longest
  if (!what) throw new LocalOcrError('type', 'Only a PDF, a PNG or a JPEG can be read here.')
  if (bytes.length > MOST) throw new LocalOcrError('size', 'That file is too large to read.')
  if (what !== 'pdf') { const dots = dotsOf(bytes, what); if (!dots || dots > DOTS) throw new LocalOcrError('size', 'That picture is too large to read.') }
  const first = await need(what === 'pdf' ? 'pdftotext' : 'tesseract', folders), here = await mkdtemp(join(room, 'paper-'))
  try {
    const paper = join(here, `paper.${what === 'jpeg' ? 'jpg' : what}`); await writeFile(paper, bytes, { mode: 0o600 })
    let pages = [paper]
    if (what === 'pdf') {
      const words = await run(first, ['-layout', '-nopgbrk', '-enc', 'UTF-8', '-l', String(PAGES), paper, '-'], here, until)
      if ((words.match(/[\p{L}\p{N}]/gu)?.length ?? 0) >= 20) return words
      const pdftoppm = await need('pdftoppm', folders); await need('tesseract', folders)
      await run(pdftoppm, ['-png', '-gray', '-scale-to', String(SIDE), '-l', String(PAGES), paper, join(here, 'page')], here, until)
      pages = (await readdir(here)).filter((name) => /^page-\d+\.png$/.test(name)).sort((a, z) => Number(a.replace(/\D/g, '')) - Number(z.replace(/\D/g, ''))).map((name) => join(here, name))
    }
    const tesseract = await need('tesseract', folders), language = await languageOf(tesseract, here, until), out: string[] = []
    for (const page of pages) out.push(await run(tesseract, [page, 'stdout', '-l', language, '--psm', '6', '-c', 'preserve_interword_spaces=1'], here, until))
    return out.join('\n')
  } finally { await rm(here, { recursive: true, force: true }) }
}

/** What this machine can read, and in which languages. */
export async function ocrStand({ folders = FOLDERS }: OcrOptions = {}): Promise<{ words: boolean; pictures: boolean; missing: Tool[] }> {
  const tools: Tool[] = ['pdftotext', 'pdftoppm', 'tesseract'], has = await Promise.all(tools.map((tool) => find(tool, folders)))
  return { words: !!has[0], pictures: !!has[2], missing: tools.filter((_, n) => !has[n]) }
}

let going: Promise<unknown> = Promise.resolve(), waiting = 0
/** The reader of this machine. One paper at a time, for reading takes a whole processor; a few wait, more are told to come back. */
export function localOcr(options: OcrOptions = {}): LocalOcr {
  return {
    execution: 'on-box',
    extract(document) {
      if (waiting >= WAITING) return Promise.reject(new LocalOcrError('busy', 'Other papers are being read. Try again in a minute.'))
      waiting += 1
      const mine = going.then(() => read(document, options)).finally(() => { waiting -= 1 })
      going = mine.catch(() => undefined); return mine
    },
  }
}
