#!/usr/bin/env node
// Fills this folder from the UI Hub's art index: node take.mjs   (node take.mjs --check only says what differs)
// list.json names what the OS shows itself, by the hub's own ids; a whole set is `art:<set>`. The pictures and index.ts are
// written from the index and never by hand, so an id means the same picture here and in the art catalogue. A business
// takes from all the rest with `siso uihub find <what it shows> art` and `siso uihub take <id> <folder>`.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url)), HUB = resolve(HERE, '../../../../ui')
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex')
const TICK = (text) => `'${text.replace(/[\\']/g, '\\$&')}'`

/** Every picture on the list, with the file it takes: the SVG, or the small picture when the OS never shows it larger. */
export function wanted(art, list) {
  const got = list.flatMap((id) => {
    const some = art.items.filter((item) => item.id === id || `art:${item.set}` === id)
    if (!some.length) throw new Error(`${id} is not in the hub's art index`)
    return some
  })
  return [...new Set(got)].map((item) => {
    if (item.mark) throw new Error(`${item.id} carries our mark, so a business cannot show it`)
    const file = item.files.svg ?? item.files['400']
    return { item, file, name: `${item.set}/${item.name}.${file.path.split('.').pop()}` }
  })
}

export const written = (all) => `// Written by take.mjs from list.json and the UI Hub's art index (packages/ui/art); change the list, not this file.
// A picture is loaded only by the page that shows it.
export interface TakenArt { id: string; url: string; /** What it shows, for its alt text and for search. */ shows: string; /** The ground it needs, when it is lost on the other one. */ on?: 'dark' | 'light'; /** One colour: it takes the colour of the text when the SVG is drawn in the page, or as a mask. */ ink?: true }

export const TAKEN_ART: TakenArt[] = [
${all.map(({ item, name }) => `  { id: ${TICK(item.id)}, url: new URL(${TICK(`./${name}`)}, import.meta.url).href, shows: ${TICK(item.shows)}${item.on ? `, on: '${item.on}'` : ''}${item.ink ? ', ink: true' : ''} },`).join('\n')}
]

/** The picture with this id. */
export const takenArt = (id: string): TakenArt | undefined => TAKEN_ART.find((one) => one.id === id)
`

async function bytes(art, { item, file }) {
  const near = item.files.svg && join(HUB, item.here ?? '')
  if (near && existsSync(near)) return readFileSync(near)
  const answer = await fetch(art.base + file.path, { signal: AbortSignal.timeout(30_000) })
  if (!answer.ok) throw new Error(`${file.path}: the media store answered ${answer.status}`)
  return Buffer.from(await answer.arrayBuffer())
}

/** What is wrong with the folder, in words. */
export function wrong(art, list) {
  const all = wanted(art, list), out = [], texts = [...new Set(all.map(({ item }) => item.text).filter(Boolean))].map((text) => `LICENCE-${text}.txt`)
  for (const { file, name } of all) if (!existsSync(join(HERE, name)) || sha(readFileSync(join(HERE, name))) !== file.sha256) out.push(`${name} is missing or not the hub's`)
  const known = new Set([...all.map(({ name }) => name), ...texts, 'index.ts', 'stills.ts', 'list.json', 'take.mjs', 'unit.json'])
  for (const one of readdirSync(HERE, { recursive: true, withFileTypes: true })) { const name = one.isFile() && relative(HERE, join(one.parentPath, one.name)); if (name && !known.has(name)) out.push(`${name} is not on the list`) }
  for (const name of texts) if (!existsSync(join(HERE, name))) out.push(`${name} is missing`)
  if (!existsSync(join(HERE, 'index.ts')) || readFileSync(join(HERE, 'index.ts'), 'utf8') !== written(all)) out.push('index.ts is not what the list and the hub say')
  return out
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const art = JSON.parse(readFileSync(join(HUB, 'art/index.json'), 'utf8')), list = JSON.parse(readFileSync(join(HERE, 'list.json'), 'utf8'))
  if (!process.argv.includes('--check')) {
    const all = wanted(art, list), got = await Promise.all(all.map(async (one) => [one, await bytes(art, one)]))
    for (const [{ file, name }, body] of got) if (sha(body) !== file.sha256) throw new Error(`${name} is not the file the hub's index names`)
    for (const set of readdirSync(HERE, { withFileTypes: true })) if (set.isDirectory()) rmSync(join(HERE, set.name), { recursive: true })
    for (const [{ name }, body] of got) { mkdirSync(dirname(join(HERE, name)), { recursive: true }); writeFileSync(join(HERE, name), body) }
    for (const text of new Set(all.map(({ item }) => item.text).filter(Boolean))) writeFileSync(join(HERE, `LICENCE-${text}.txt`), readFileSync(join(HUB, `art/licences/${text}.txt`)))
    writeFileSync(join(HERE, 'index.ts'), written(all))
    console.log(`${all.length} pictures taken`)
  }
  const bad = wrong(art, list)
  if (bad.length) { console.error(bad.join('\n')); process.exit(1) }
}
