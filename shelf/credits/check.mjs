// Check source records offline, or check only material present in a proposed public copy.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(import.meta.dirname, '../..')
const read = path => readFileSync(path, 'utf8')
const sha = data => createHash('sha256').update(data).digest('hex')
const asset = /\.(?:avif|bmp|gif|ico|jpe?g|png|svgz?|tiff?|webp|mp3|mp4|wav|ogg|webm|mov|m4[av])$/i
const marker = /(?:adapted from|ported from|copied from|recoded from|port of) [^\n]*(?:\bMIT\b|BSD-|Apache-|github\.com)|uiarc\.dev|uihub: arc:|21st\.dev\/@trophyso|Evil Charts|\b(?:wacrm|Baserow)\b.*\bMIT\b/i

function* walk(dir, prefix = '') {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const file = prefix + entry.name
    if (entry.isDirectory()) {
      if (!['.git', 'node_modules', 'dist', 'coverage', '.cache'].includes(entry.name))
        yield* walk(join(dir, entry.name), file + '/')
    } else if (entry.isFile()) yield file
  }
}

/** The records of the kit, or of an exported copy: the copy has its own, and is judged by those. */
export function inventory(from = root) {
  const media = new Map(), files = new Map(), notices = new Map()
  for (const section of ['shelf', 'bos']) {
    const dir = join(from, section, 'credits')
    if (section === 'bos' && !existsSync(dir) && !existsSync(join(from, 'bos/src/scenery'))) continue
    const data = JSON.parse(read(join(dir, 'borrowed.json')))
    for (const [key, value] of Object.entries(data.files)) files.set(key, value)
    for (const [key, value] of Object.entries(data.notices)) notices.set(key, value)
    for (const line of read(join(dir, 'media.jsonl')).trim().split('\n')) {
      const row = JSON.parse(line)
      if (media.has(row.file)) throw Error('Duplicate media ' + row.file)
      media.set(row.file, row)
    }
  }
  return { media, files, notices }
}

export function check({ media, files, notices } = inventory(), stage) {
  const dir = stage || root, errors = [], seen = new Set(), vendor = new Set()
  const path = file => join(dir, file)
  function picture(file, bytes) {
    seen.add(file)
    const row = media.get(file)
    if (!row) return errors.push('Missing media record ' + file)
    if (row.sha256 !== sha(bytes)) errors.push('Changed media ' + file)
    if (!row.added || !row.how || !row.evidence || !row.page ||
        !['documented', 'review', 'replace'].includes(row.status) ||
        (row.status === 'documented' && (!row.licence || !row.by))) errors.push('Incomplete media record ' + file)
    if (stage && row.status !== 'documented') errors.push('Held media ' + file)
  }
  function notice(name) {
    const row = notices.get(name)
    if (!row?.source || !row.licence || !existsSync(path(name)) || sha(readFileSync(path(name))) !== row.sha256)
      errors.push('Missing or changed notice ' + name)
  }
  const checked = new Set()
  function requireNotices(file, names) {
    if (!names?.length) errors.push('Missing borrowed record ' + file)
    for (const name of names ?? []) if (!checked.has(name)) { checked.add(name); notice(name) }
  }
  const catalogue = JSON.parse(read(path('shelf/catalogue.json')))
  for (const row of catalogue) {
    const maker = row.entry.split('/')[0]
    const terms = row.files.filter(f => f.includes('/licences/'))
    if (!terms.includes(maker + '/licences/' + maker.replace(/-2$/, '') + '.txt'))
      errors.push('Missing maker notice ' + row.id)
    requireNotices(row.id, terms.map(f => 'shelf/vendor/' + f))
    for (const f of row.files) vendor.add('shelf/vendor/' + f)
  }
  const entries = [...walk(dir)]
  // Before export this one input lives in the neighbouring kit.
  if (!stage && !existsSync(path('ui-kit/siso.js'))) entries.push('ui-kit/siso.js')
  for (const file of entries) {
    if (asset.test(file)) picture(file, readFileSync(path(file)))
    if (file.startsWith('shelf/vendor/')) {
      if (!vendor.has(file)) errors.push('Unlisted vendor file ' + file)
      continue
    }
    const kit = file === 'ui-kit/siso.js'
    const src = kit && !stage && !existsSync(path(file)) ? path('../ui/kit/siso.js') : path(file)
    const text = /\.(?:[cm]?[jt]sx?|css|html)$/.test(file) ? read(src) : ''
    if (kit) {
      const sprite = JSON.parse(text.match(/const SPRITE = (".*");/)[1])
      for (const [symbol, id] of sprite.matchAll(/<symbol id="([^"]+)"[^>]*>.*?<\/symbol>/g)) picture(file + '#' + id, symbol)
    }
    let n = 0
    for (const [, payload] of text.matchAll(/data:image\/[\w.+-]+;base64,([A-Za-z0-9+/=]{48,})/g))
      picture(file + '#image-' + ++n, Buffer.from(payload, 'base64'))
    if (files.has(file) || kit || /^bos\/workspace\/src\/(?:templates\/kept\/|sample\/shop\/photos\.json|where\/vn\/(?:units|were)\.ts)/.test(file) ||
        (!file.endsWith('/catalogue.ts') && marker.test(text.split('\n', 8).join('\n'))))
      requireNotices(file, files.get(file))
  }
  if (!stage) for (const file of media.keys()) if (!seen.has(file)) errors.push('Stale media record ' + file)
  return errors
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const errors = check(inventory(), process.argv[2])
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1 }
  else console.log('PASS source records' + (process.argv[2] ? ' for selected files' : ' (includes explicit holds)'))
}
