// The shelf: other people's open charts and parts, each already in the kit's colours. parts.mjs is the door to it.
// In the kit it is the folder shelf/; in an app made from the kit it is packed: blocks/shelf/shelf.json.gz says what there is and which
// box holds each file, and the boxes stand beside it. So an app carries the whole choice without a thousand loose files, and no file
// in it is too large for a checked repository.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { gunzipSync, gzipSync } from 'node:zlib'

const HERE = join(dirname(fileURLToPath(import.meta.url)), '../../shelf'), PACKED = join(HERE, 'shelf.json.gz')
/** The most a box may hold, before it is pressed: well under 256 KB on the disk. */
const FULL = 800_000
let opened
/** { rows, read(file), css, needs }: the catalogue, one file's text, the stylesheet, and the package versions the parts are drawn with. */
export function shelf() {
  if (opened) return opened
  if (existsSync(PACKED)) {
    const open = (name) => JSON.parse(gunzipSync(readFileSync(join(HERE, name)))), { boxes, ...rest } = open('shelf.json.gz'), held = {}
    return (opened = { ...rest, read: (file) => { const at = boxes.findIndex((files) => files.includes(file)); return at < 0 ? undefined : (held[at] ??= open(`box-${at + 1}.json.gz`))[file] } })
  }
  if (!existsSync(join(HERE, 'catalogue.json'))) return (opened = { rows: [], read: () => '', css: '', needs: {} })
  const json = (path) => JSON.parse(readFileSync(path, 'utf8'))
  return (opened = { rows: json(join(HERE, 'catalogue.json')), css: readFileSync(join(HERE, 'shelf.css'), 'utf8'), needs: json(join(HERE, 'package.json')).dependencies, read: (file) => readFileSync(join(HERE, 'vendor', file), 'utf8') })
}
/** The whole shelf, pressed: the list, and the files in boxes of one size. */
export function pack(into) {
  const { rows, css, needs, read } = shelf(), boxes = [{}], put = (name, held) => writeFileSync(join(into, name), gzipSync(JSON.stringify(held), { level: 9 }))
  let size = 0
  for (const file of [...new Set(rows.flatMap((row) => row.files))].sort()) {
    const text = read(file)
    if (size && size + text.length > FULL) { boxes.push({}); size = 0 }
    boxes.at(-1)[file] = text; size += text.length
  }
  mkdirSync(into, { recursive: true }); boxes.forEach((box, at) => put(`box-${at + 1}.json.gz`, box)); put('shelf.json.gz', { rows, css, needs, boxes: boxes.map((box) => Object.keys(box)) })
}
/** For find(): a shelf row in the words a part of the bank has. The two best libraries come first. */
const LOVED = ['Arc UI', 'Evil Charts']
export const asEntry = (row) => ({ id: row.id, name: row.title, names: [row.title], job: `${row.group} ${row.kind}`, summary: row.says || row.title, use_when: [row.kind], avoid_when: [], loved: LOVED.includes(row.from), row })

/** Copies one part, all it leans on and its licence into `folder`, and says what the app still has to do. */
export function take(id, folder) {
  const { rows, css, needs, read } = shelf(), row = rows.find((one) => one.id === id)
  if (!row) throw new Error(`nothing on the shelf is called ${id}`)
  const into = resolve(folder), changed = []
  for (const file of row.files) {
    const to = join(into, file), text = read(file)
    // A file this app already has, and has changed, stays as the app made it.
    if (existsSync(to)) { if (readFileSync(to, 'utf8') !== text) changed.push(file); continue }
    mkdirSync(dirname(to), { recursive: true }); writeFileSync(to, text)
  }
  if (!existsSync(join(into, 'shelf.css'))) writeFileSync(join(into, 'shelf.css'), css)
  let app = into
  while (!existsSync(join(app, 'package.json')) && dirname(app) !== app) app = dirname(app)
  const manifest = existsSync(join(app, 'package.json')) ? JSON.parse(readFileSync(join(app, 'package.json'), 'utf8')) : {}, has = { ...manifest.dependencies, ...manifest.devDependencies }
  const install = [...row.npm, ...row.npm.map((one) => `@types/${one}`)].filter((one) => needs[one] && !has[one]).map((one) => `${one}@${needs[one]}`)
  // The names its colours go by, turned on once in the app's own stylesheet.
  const main = join(app, 'src/main.css'), line = `@import "${near(relative(dirname(main), join(into, 'shelf.css')))}";`
  let styled = existsSync(main) && readFileSync(main, 'utf8').includes('shelf.css')
  if (!styled && existsSync(main)) { const was = readFileSync(main, 'utf8'), now = was.replace(/^@import .*kit\.css["'].*;$/m, (all) => `${all}\n${line}`); if (now !== was) { writeFileSync(main, now); styled = true } }
  // Checks these libraries were not written for: an app that turns one on hears it now, not at its next build.
  const config = existsSync(join(app, 'tsconfig.json')) ? readFileSync(join(app, 'tsconfig.json'), 'utf8') : '', strict = ['noUncheckedIndexedAccess', 'exactOptionalPropertyTypes', 'noUnusedLocals', 'noUnusedParameters'].filter((name) => new RegExp(`"${name}"\\s*:\\s*true`).test(config))
  const from = near(relative(join(app, 'src'), join(into, row.entry)))
  return { row, install, changed, strict, line: styled ? '' : line, code: row.draws === 'default' ? `import ${row.title.replace(/[^A-Za-z0-9]+(.)?/g, (_, next) => (next ?? '').toUpperCase()).replace(/^\d+/, '').replace(/^./, (one) => one.toUpperCase())} from '${from}'` : `import { ${row.draws} } from '${from}'` }
}
const near = (path) => { const at = path.split('\\').join('/'); return at.startsWith('.') ? at : `./${at}` }
