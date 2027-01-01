// origin: siso build. Self-contained server-only readers for Knowledge quick captures: SSRF-guarded web/link fetching,
// bounded office/HTML/PDF/text extraction, and local-only OCR/speech helpers. Zero external imports outside `node:*`.
import { execFile, spawnSync } from 'node:child_process'
import { lookup, type LookupAddress } from 'node:dns'
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises'
import http, { type IncomingMessage } from 'node:http'
import https from 'node:https'
import { BlockList, isIP, type LookupFunction } from 'node:net'
import { homedir, tmpdir } from 'node:os'
import { extname, join } from 'node:path'
import { inflateRawSync } from 'node:zlib'

export interface LinkPut { bytes: Buffer; name: string; title?: string; origin: string }
export interface ReadOut { kind: string; title?: string; text: string; how: string }
export interface SeenOut { text: string; how: string }

const inner = new BlockList()
for (const cidr of [
  '0.0.0.0/8', '10.0.0.0/8', '100.64.0.0/10', '127.0.0.0/8',
  '169.254.0.0/16', '172.16.0.0/12', '192.0.0.0/24', '192.168.0.0/16',
  '198.18.0.0/15', '224.0.0.0/3',
]) { const [net, bits] = cidr.split('/') as [string, string]; inner.addSubnet(net, Number(bits), 'ipv4') }
for (const [net, bits] of [
  ['::', 96], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8],
  ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['2001::', 32], ['2002::', 16], ['0100::', 64],
] as const) inner.addSubnet(net, bits, 'ipv6')

export const isInner = (address: string): boolean => {
  const clean = address.trim().replace(/^\[|\]$/g, '').split('%')[0] ?? ''
  const four = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/i.exec(clean)?.[1]
  return four ? inner.check(four) : /^::ffff:/i.test(clean) || inner.check(clean, isIP(clean) === 6 ? 'ipv6' : 'ipv4')
}

const guarded: LookupFunction = (host, options, done) => lookup(host, { all: true }, (error, all) => {
  if (error || !all.length) return done(new Error(`no site answers at ${host}`), '', 4)
  if (all.some(({ address }) => isInner(address))) return done(new Error('that address is inside our own network'), '', 4)
  if (options.all) (done as unknown as (err: null, list: LookupAddress[]) => void)(null, all)
  else done(null, all[0]!.address, all[0]!.family)
})

const safeDecode = (text: string): string => { try { return decodeURIComponent(text) } catch { return text } }
const isLocalHost = (host: string): boolean => {
  const h = host.toLowerCase().replace(/\.$/, '')
  return h === 'localhost' || h.endsWith('.localhost') || h.endsWith('.local') || h.endsWith('.internal')
}

function once(at: URL, signal: AbortSignal): Promise<IncomingMessage> {
  if (!/^https?:$/.test(at.protocol) || at.username || at.password || at.port) throw new Error('only an ordinary web address can be saved')
  const host = at.hostname.replace(/^\[|\]$/g, '')
  if (isLocalHost(host) || (isIP(host) && isInner(host))) throw new Error('that address is inside our own network')
  return new Promise((good, bad) => {
    const req = (at.protocol === 'https:' ? https : http).get(at, {
      lookup: guarded,
      signal,
      timeout: 25_000,
      headers: { 'user-agent': 'Mozilla/5.0 (compatible; reader)', accept: 'text/html,application/pdf,*/*;q=0.8', 'accept-encoding': 'identity' },
    }, good)
    req.on('socket', (socket) => {
      const checkPeer = () => {
        const remote = socket.remoteAddress
        if (remote && isInner(remote)) req.destroy(new Error('that address is inside our own network'))
      }
      if (socket.remoteAddress) checkPeer()
      socket.on('connect', checkPeer)
    })
    req.on('error', (error) => bad(signal.aborted || error.name === 'AbortError' ? new Error('that site took too long') : error))
    req.on('timeout', function (this: http.ClientRequest) { this.destroy(new Error('that site took too long')) })
  })
}

async function ask(address: string): Promise<{ bytes: Buffer; type: string; at: string }> {
  let at = new URL(address)
  const signal = AbortSignal.timeout(25_000)
  for (let hop = 0; hop < 6; hop++) {
    const answer = await once(at, signal), status = answer.statusCode ?? 0, next = answer.headers.location
    if (status >= 300 && status < 400 && next) { answer.resume(); at = new URL(next, at); continue }
    if (status !== 200) { answer.destroy(); throw new Error(`the page said ${status}`) }
    const all: Buffer[] = []; let size = 0
    try {
      for await (const some of answer as AsyncIterable<Buffer>) {
        if (signal.aborted) { answer.destroy(); throw new Error('that site took too long') }
        size += some.length
        if (size > 30_000_000) { answer.destroy(); throw new Error('that page is over 30 MB') }
        all.push(some)
      }
    } catch (error) {
      answer.destroy()
      throw signal.aborted ? new Error('that site took too long') : error
    }
    return { bytes: Buffer.concat(all), type: answer.headers['content-type'] ?? '', at: at.href }
  }
  throw new Error('that address keeps sending us on')
}

function readVideo(address: string): LinkPut {
  const folder = mkdtempSync(join(tmpdir(), 'know-vid-'))
  try {
    const res = spawnSync('yt-dlp', ['--no-config', '--ignore-errors', '--skip-download', '--no-playlist', '--write-subs', '--write-auto-subs', '--sub-langs', 'en,vi,en-orig', '--sub-format', 'vtt', '--print-json', '-o', join(folder, 'v.%(ext)s'), '--', address],
      { encoding: 'utf8', maxBuffer: 50_000_000, timeout: 90_000, stdio: ['ignore', 'pipe', 'pipe'] })
    const raw = (res.stdout ?? '').trim()
    let about: { title?: string; channel?: string; description?: string; upload_date?: string } | undefined
    for (const line of raw.split('\n')) {
      const trimmed = line.trim(); if (!trimmed.startsWith('{')) continue
      try { about = JSON.parse(trimmed) as { title?: string; channel?: string; description?: string; upload_date?: string }; break } catch { /* next */ }
    }
    if (!about) throw new Error('could not read video')
    const file = readdirSync(folder).filter((name) => name.endsWith('.vtt')).sort()[0], said: string[] = []
    for (const line of file ? readFileSync(join(folder, file), 'utf8').split('\n').slice(3) : []) {
      const text = line.replace(/<[^>]+>/g, '').trim()
      if (text && !text.includes('-->') && !/^\d+$/.test(text) && said.at(-1) !== text) said.push(text)
    }
    const text = `${about.title ?? address}\n${about.channel ?? ''}${about.upload_date ? `, ${about.upload_date}` : ''}\n\n${about.description ?? ''}\n\n${said.join(' ')}`
    return { bytes: Buffer.from(text), name: 'video.txt', title: about.title ?? address, origin: address }
  } finally { rmSync(folder, { recursive: true, force: true }) }
}

export async function fetchLink(address: string): Promise<LinkPut> {
  const url = new URL(address)
  if (url.protocol === 'https:' && !url.username && !url.password && !url.port && /(^|\.)(youtube\.com|youtu\.be)$/.test(url.hostname)) return readVideo(url.href)
  const { bytes, type, at } = await ask(url.href)
  const last = safeDecode(new URL(at).pathname.split('/').filter(Boolean).at(-1) ?? url.hostname)
  const html = /html/.test(type), name = html ? `${last.replace(/\.html?$/i, '')}.html` : /pdf/.test(type) && !/\.pdf$/i.test(last) ? `${last}.pdf` : last
  return { bytes, name, origin: url.href }
}

const MOST = 20_000_000
const KINDS: Record<string, string> = {
  png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', webp: 'image', avif: 'image', heic: 'image', svg: 'image',
  mp4: 'video', mov: 'video', webm: 'video', mkv: 'video', mp3: 'sound', m4a: 'sound', wav: 'sound', ogg: 'sound', opus: 'sound',
  csv: 'table', tsv: 'table', xlsx: 'table', parquet: 'data', sqlite: 'data', db: 'data', json: 'data', jsonl: 'data',
  pdf: 'document', docx: 'document', odt: 'document', md: 'document', txt: 'document', html: 'page', htm: 'page', pptx: 'slides', eml: 'letter',
}
const NAMED: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', hellip: '…',
  rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', copy: '©', reg: '®', trade: '™', euro: '€', pound: '£',
}
const point = (n: number): string => (n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : '')
const plain = (text: string): string => text.replace(/&(?:#x([\da-f]{1,6})|#(\d{1,7})|(\w{2,8}));/gi, (all, hex, dec, name) =>
  hex ? point(parseInt(hex, 16)) : dec ? point(Number(dec)) : NAMED[name.toLowerCase()] ?? all)

function page(html: string): { title: string; text: string } {
  const title = /<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i.exec(html)?.[1] ?? /<title[^>]*>([^<]*)/i.exec(html)?.[1] ?? ''
  const about = /<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)/i.exec(html)?.[1] ?? ''
  const body = html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|noscript|svg|template|nav|footer|head)\b[\s\S]*?<\/\1\s*>/gi, ' ')
  const main = /<(main|article)\b[^>]*>([\s\S]*)<\/\1\s*>/i.exec(body)?.[2]
  const text = plain((main && main.length > 400 ? main : body).replace(/<li\b[^>]*>/gi, '\n- ').replace(/<\/(td|th)\s*>/gi, ' | ')
    .replace(/<(br|\/p|\/div|\/h[1-6]|\/tr|\/li|\/section|\/ul|\/ol|\/table)\b[^>]*>/gi, '\n').replace(/<[^>]+>/g, ' '))
    .replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim()
  return { title: plain(title).trim().slice(0, 200), text: about && !text.includes(plain(about)) ? `${plain(about)}\n\n${text}` : text }
}

function* zipped(bytes: Buffer, want: RegExp, most: number): Generator<{ path: string; bytes: Buffer }> {
  if (bytes.length < 22) throw new Error('it is not a whole zip')
  let end = bytes.length - 22; while (end >= 0 && end > bytes.length - 65_600 && bytes.readUInt32LE(end) !== 0x06054b50) end--
  if (end < 0 || end + 22 > bytes.length || bytes.readUInt32LE(end) !== 0x06054b50) throw new Error('it is not a whole zip')
  let at = bytes.readUInt32LE(end + 16), left = most
  if (at === 0xffffffff) throw new Error('a zip over 4 GB')
  for (let n = bytes.readUInt16LE(end + 10); n > 0; n--) {
    if (at < 0 || at + 46 > bytes.length || bytes.readUInt32LE(at) !== 0x02014b50) break
    const locked = bytes.readUInt16LE(at + 8) & 1, way = bytes.readUInt16LE(at + 10), packed = bytes.readUInt32LE(at + 20)
    const long = bytes.readUInt16LE(at + 28), extra = bytes.readUInt16LE(at + 30), comment = bytes.readUInt16LE(at + 32), head = bytes.readUInt32LE(at + 42)
    const nextAt = at + 46 + long + extra + comment
    if (nextAt > bytes.length) throw new Error('it is not a whole zip')
    const path = bytes.toString('utf8', at + 46, at + 46 + long)
    at = nextAt; if (path.endsWith('/') || !want.test(path) || (way !== 0 && way !== 8)) continue
    if (locked) throw new Error('it is locked with a password')
    if (left <= 0) throw new Error('zip too large')
    if (head < 0 || head + 30 > bytes.length || bytes.readUInt32LE(head) !== 0x04034b50) throw new Error('it is not a whole zip')
    const from = head + 30 + bytes.readUInt16LE(head + 26) + bytes.readUInt16LE(head + 28)
    if (from < 0 || from + packed > bytes.length) throw new Error('it is not a whole zip')
    const raw = bytes.subarray(from, from + packed)
    const open = way === 8 ? inflateRawSync(raw, { maxOutputLength: left }) : raw
    if (open.length > left) throw new Error('zip too large')
    left -= open.length; yield { path, bytes: open }
  }
}

const unzip = (bytes: Buffer, want: RegExp): Map<string, string> => new Map([...zipped(bytes, want, MOST * 3)].map((one) => [one.path, one.bytes.toString('utf8')]))
const inside = (xml: string): string => plain(xml.replace(/<[^>]+>/g, ''))
const byNumber = (a: string, b: string): number => Number(/\d+/.exec(a)?.[0] ?? 0) - Number(/\d+/.exec(b)?.[0] ?? 0)

function office(bytes: Buffer, ext: string): string {
  if (ext === 'docx') return [...unzip(bytes, /^word\/(document|footnotes|endnotes|comments|header\d+|footer\d+)\.xml$/)].sort(([a], [b]) => byNumber(a, b)).map(([, xml]) => inside(xml.replace(/<w:tab\/>/g, '\t').replace(/<\/w:tc>/g, ' | ').replace(/<\/w:p>|<w:br\/>/g, '\n'))).filter((s) => s.trim()).join('\n')
  if (ext === 'odt') return inside((unzip(bytes, /^content\.xml$/).get('content.xml') ?? '').replace(/<\/text:(p|h)>/g, '\n'))
  if (ext === 'pptx') return [...unzip(bytes, /^ppt\/(slides\/slide\d+|notesSlides\/notesSlide\d+)\.xml$/)].sort(([a], [b]) => byNumber(a, b)).map(([, xml]) => inside(xml.replace(/<\/a:p>/g, '\n')).trim()).filter(Boolean).join('\n\n')
  const files = unzip(bytes, /^xl\/(sharedStrings\.xml|worksheets\/[^/]+\.xml)$/)
  const shared = [...(files.get('xl/sharedStrings.xml') ?? '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map((hit) => inside(hit[1]!))
  return [...files].filter(([path]) => path.startsWith('xl/worksheets/')).sort(([a], [b]) => byNumber(a, b)).map(([, xml]) =>
    [...xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((row) =>
      [...row[1]!.matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)].map((cell) => {
        const t = /\bt="([^"]+)"/.exec(cell[1]!)?.[1], v = /<v>([\s\S]*?)<\/v>/.exec(cell[2]!)?.[1]
        if (t === 's' && v !== undefined) return shared[Number(v)] ?? ''
        if (t === 'inlineStr') return inside(cell[2]!)
        return v ? plain(v) : ''
      }).filter(Boolean).join(' | '),
    ).filter(Boolean).join('\n'),
  ).filter(Boolean).join('\n\n')
}

function pdfText(bytes: Buffer): { text: string; how: string } {
  const folder = mkdtempSync(join(tmpdir(), 'know-pdf-')), file = join(folder, 'one.pdf')
  try {
    writeFileSync(file, bytes, { mode: 0o600 })
    const res = spawnSync('pdftotext', ['-layout', file, '-'], { encoding: 'utf8', maxBuffer: MOST * 2, timeout: 60_000, stdio: ['ignore', 'pipe', 'pipe'] })
    if (res.error) return { text: '', how: 'no PDF reader here' }
    if (res.status !== 0) return { text: '', how: 'could not read PDF' }
    const text = String(res.stdout ?? '').split('\f').map((p, n) => ({ n, p: p.replace(/^\s*\n|\s+$/g, '') })).filter(({ p }) => p.trim()).map(({ n, p }) => `--- Page ${n + 1} ---\n${p}`).join('\n\n')
    return { text, how: text ? 'pdftotext' : 'a scan: no words in it' }
  } finally { rmSync(folder, { recursive: true, force: true }) }
}

const looksWritten = (bytes: Buffer): boolean => {
  const head = bytes.subarray(0, 8192)
  if (head.includes(0)) return false
  const text = head.toString('utf8'), broken = text.slice(0, -4).split('\uFFFD').length - 1
  return broken <= text.length / 200
}

export function readBytes(bytes: Buffer, name: string): ReadOut {
  const ext = extname(name).slice(1).toLowerCase(), kind = KINDS[ext] ?? (looksWritten(bytes) ? 'document' : 'file')
  try {
    if (ext === 'pdf') return { kind, ...pdfText(bytes) }
    if (['docx', 'xlsx', 'pptx', 'odt'].includes(ext)) return { kind, text: office(bytes, ext).trim().slice(0, MOST), how: 'office' }
  } catch (error) { return { kind, text: '', how: `could not read it: ${(error as Error).message}` } }
  if (kind === 'image' || kind === 'video' || kind === 'sound' || !looksWritten(bytes)) return { kind, text: '', how: 'kept, not read' }
  const text = bytes.subarray(0, MOST).toString('utf8').replace(/^\uFEFF/, '')
  if (kind === 'page' || /^\s*<(!doctype html|html)\b/i.test(text)) return { kind: 'page', ...page(text), how: 'page' }
  const title = ext === 'md' || !ext ? (/^#\s+(.+)$/m.exec(text.slice(0, 4000))?.[1]?.replace(/[*_`]/g, ''))?.trim().slice(0, 200) : undefined
  return { kind, ...(title ? { title } : {}), text, how: 'text' }
}

const LONGEST = 1_800_000, PAGES = 300
const run = (cmd: string, args: readonly string[]): Promise<string> => new Promise((done, fail) => execFile(cmd, args, { encoding: 'utf8', maxBuffer: 80_000_000, timeout: LONGEST }, (error, out) => (error ? fail(error) : done(out))))
const has = async (cmd: string): Promise<boolean> => run('/bin/sh', ['-c', `command -v ${cmd}`]).then(() => true, () => false)

const MAC = `ObjC.import('Vision'); ObjC.import('Quartz'); ObjC.import('AppKit')
function words(on) { const ask = $.VNRecognizeTextRequest.alloc.init; ask.recognitionLevel = 0; ask.usesLanguageCorrection = true; ask.recognitionLanguages = $(['vi-VT', 'en-US']); on.performRequestsError($([ask]), null)
  const got = ask.results, out = []; for (let n = 0; !got.isNil() && n < got.count; n++) out.push(ObjC.unwrap(got.objectAtIndex(n).topCandidates(1).objectAtIndex(0).string)); return out.join('\\n') }
function run([file, scan]) {
  const at = $.NSURL.fileURLWithPath(file); if (!scan) return words($.VNImageRequestHandler.alloc.initWithURLOptions(at, $({})))
  const all = $.PDFDocument.alloc.initWithURL(at), out = []
  for (let n = 0; !all.isNil() && n < Math.min(all.pageCount, ${PAGES}); n++) { const page = all.pageAtIndex(n), box = page.boundsForBox(0).size, by = 2200 / Math.max(box.width, box.height); out.push(words($.VNImageRequestHandler.alloc.initWithDataOptions(page.thumbnailOfSizeForBox($.NSMakeSize(box.width * by, box.height * by), 0).TIFFRepresentation, $({})))) }
  return out.join('\\n\\n')
}`

async function paper(file: string, scan: boolean): Promise<SeenOut> {
  if (process.platform === 'darwin') return { text: (await run('osascript', ['-l', 'JavaScript', '-e', MAC, file, ...(scan ? ['scan'] : [])])).trim(), how: 'read by eye' }
  if (!await has('tesseract')) return { text: '', how: 'nothing here reads pictures' }
  const known = (await run('tesseract', ['--list-langs'])).split('\n')
  const readOne = (img: string): Promise<string> => run('tesseract', [img, 'stdout', '-l', ['vie', 'eng'].filter((one) => known.includes(one)).join('+') || 'eng'])
  if (!scan) return { text: (await readOne(file)).trim(), how: 'read by eye' }
  const folder = await mkdtemp(join(tmpdir(), 'know-ocr-'))
  try {
    await run('pdftoppm', ['-r', '200', '-gray', '-l', String(PAGES), file, join(folder, 'p')])
    const out: string[] = []
    for (const p of (await readdir(folder)).sort()) out.push((await readOne(join(folder, p))).trim())
    return { text: out.join('\n\n'), how: 'read by eye' }
  } finally { await rm(folder, { recursive: true, force: true }) }
}

function ears(home: string): string | undefined {
  if (process.env.DATA_OS_EARS) return process.env.DATA_OS_EARS
  for (const folder of [join(home, 'model'), join(homedir(), '.local/share/whisper.cpp'), join(homedir(), '.cache/whisper.cpp')]) {
    if (existsSync(folder)) {
      const all = readdirSync(folder).filter((name) => /^ggml-(large|medium|small).*\.bin$/.test(name)).sort()
      if (all[0]) return join(folder, all[0])
    }
  }
  return undefined
}

function spoken(vtt: string): string {
  const out: string[] = []; let minute = -1, last = ''
  for (const part of vtt.split(/\n\n+/)) {
    const [, h = '0', m = '0', words = ''] = /^(?:(\d+):)?(\d+):\d+\.\d+ -->.*\n([\s\S]+)/.exec(part) ?? [], now = Number(h) * 60 + Number(m), text = words.replace(/\s+/g, ' ').trim()
    if (!text || text === last || /^[[(].*[\])]$/.test(text)) continue
    if (now > minute) { out.push(`[${Math.floor(now / 60) ? `${Math.floor(now / 60)}:` : ''}${String(now % 60).padStart(2, '0')}:00] ${text}`); minute = now } else out[out.length - 1] += ` ${text}`
    last = text
  }
  return out.join('\n')
}

async function speech(file: string, home: string): Promise<SeenOut> {
  const model = ears(home), way = await has('whisper-cli') ? 'whisper-cli' : ''
  if (!model || !way || !await has('ffmpeg')) return { text: '', how: 'nothing here hears' }
  const folder = await mkdtemp(join(tmpdir(), 'know-ears-')), wav = join(folder, 'one.wav')
  try {
    try { await run('ffmpeg', ['-v', 'error', '-i', file, '-vn', '-ar', '16000', '-ac', '1', wav]) } catch { return { text: '', how: 'no sound in it' } }
    await run(way, ['-m', model, '-l', 'auto', '-np', '-ovtt', '-of', join(folder, 'said'), '-f', wav])
    return { text: spoken(await readFile(join(folder, 'said.vtt'), 'utf8')), how: 'heard' }
  } finally { await rm(folder, { recursive: true, force: true }) }
}

export async function seeFile(file: string, kind: string, home: string): Promise<SeenOut> {
  try { return kind === 'sound' || kind === 'video' ? await speech(file, home) : await paper(file, kind === 'document') }
  catch (error) { return { text: '', how: `could not be made out: ${(error as Error).message.split('\n')[0]!.slice(0, 120)}` } }
}
