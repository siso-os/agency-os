#!/usr/bin/env node
// The small pictures of the lists somebody chooses from: node bos/bin/small-pictures.mjs   (--check only says which are missing or left over)
// A tile is 92 px wide and its picture 2,000, so a list of them fetched 4.7 MB. Every picture that can be chosen has a small one in
// workspace/src/base/small, 176 px high (112 for the smaller clay objects) and about 5 KB. Run this after a picture is added or changed; bos/test/small-pictures.test.ts fails until then.
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, realpathSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { launch } from './look/run.mjs'

const BOS = resolve(dirname(fileURLToPath(import.meta.url)), '..'), BASE = join(BOS, 'workspace/src/base')
export const SMALL = join(BASE, 'small'), HIGH = 176
const webps = (folder) => readdirSync(folder).filter((name) => name.endsWith('.webp'))

/** The hours with the sun gone: a place with lamps has them lit. */
const DARK = ['dusk.webp', 'night.webp', 'predawn.webp']
const folders = (home) => readdirSync(home, { withFileTypes: true }).filter((one) => one.isDirectory() && one.name !== 'lamps').map((one) => [one.name, join(home, one.name)])
/** Every picture a list offers: the file, and the name of its small one, as base/small.ts asks for it. */
export async function pictures() {
  const { GROUNDS } = await import(pathToFileURL(join(BOS, 'src/pictures/index.ts')).href), { covers } = await import(pathToFileURL(join(BASE, 'covers.ts')).href)
  const { STILLS } = await import(pathToFileURL(join(BOS, 'src/taken-art/stills.ts')).href)
  // One of this app takes the place of the kit's of the same name, as in base/sky/worlds.ts.
  const KIT = join(BOS, 'src/scenery/worlds'), places = new Map([...folders(KIT), ...folders(join(BASE, 'worlds'))])
  const lampsOf = (id, folder) => [folder.startsWith(KIT) ? join(KIT, 'lamps', `${id}.webp`) : join(folder, 'lamps.webp')].find(existsSync)
  return [
    ...STILLS.map((one) => ({ from: fileURLToPath(one.url), name: `clay-${one.name}.webp`, high: 112 })),
    ...GROUNDS.map((one) => ({ from: fileURLToPath(one.url), name: `kit-${one.name.replaceAll(' ', '-')}.webp` })),
    ...covers.map((one) => ({ from: fileURLToPath(one.src), name: `cover-${one.id}.webp` })),
    ...[...places].flatMap(([id, folder]) => webps(folder).filter((file) => !['land.webp', 'lamps.webp'].includes(file)).map((file) => ({ from: join(folder, file), lamps: DARK.includes(file) ? lampsOf(id, folder) : undefined, name: `world-${id}-${file}` }))),
  ]
}
/** What does not agree: a picture with no small one, and a small one whose picture is gone. */
export async function differs() {
  const all = await pictures(), have = existsSync(SMALL) ? webps(SMALL) : []
  return { missing: all.filter((one) => !have.includes(one.name)), over: have.filter((name) => !all.some((one) => one.name === name)) }
}

/** Who made a small picture is who made the large one: its record (credits/media.jsonl) is written from the other's, so it is never told twice. */
async function record() {
  const KIT = resolve(BOS, '..'), LIST = join(BOS, 'credits/media.jsonl'), at = (file) => relative(KIT, file).split(sep).join('/'), own = at(SMALL) + '/'
  const kept = readFileSync(LIST, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)), old = new Map(kept.map((row) => [row.file, row]))
  const day = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  const small = (await pictures()).map(({ from, name }) => {
    const file = own + name, made = old.get(at(from)), sha256 = createHash('sha256').update(readFileSync(join(SMALL, name))).digest('hex'), was = old.get(file)
    if (!made) throw new Error(`No record of ${at(from)}: add its line first (shelf/credits/README.md)`)
    return was?.sha256 === sha256 ? was : { file, sha256, added: made.added, how: `${at(from)}, made small by bos/bin/small-pictures.mjs`, by: made.by, licence: made.licence, evidence: `The record of ${at(from)}; made ${day}`, page: 'Lists to choose a picture from', status: made.status }
  })
  writeFileSync(LIST, [...kept.filter((row) => !row.file.startsWith(own)), ...small].map((row) => JSON.stringify(row)).join('\n') + '\n')
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const { missing, over } = await differs()
  if (process.argv.includes('--check')) { console.log(missing.length || over.length ? `missing: ${missing.map((one) => one.name).join(', ') || 'none'}; left over: ${over.join(', ') || 'none'}` : 'every picture has its small one'); process.exit(missing.length || over.length ? 1 : 0) }
  mkdirSync(SMALL, { recursive: true }); for (const name of over) rmSync(join(SMALL, name))
  const browser = await launch(), page = await browser.newPage(), all = await pictures(); let bytes = 0
  try {
    for (const { from, lamps, name, high = HIGH } of all) {
      const small = await page.evaluate(async ([layers, high]) => {
        const [picture, ...over] = await Promise.all(layers.map(async (data) => createImageBitmap(await (await fetch(`data:image/webp;base64,${data}`)).blob()))), wide = Math.round(picture.width * high / picture.height)
        const sheet = new OffscreenCanvas(wide, high), pen = sheet.getContext('2d'); pen.imageSmoothingQuality = 'high'; for (const one of [picture, ...over]) pen.drawImage(one, 0, 0, wide, high)
        return btoa(String.fromCharCode(...new Uint8Array(await (await sheet.convertToBlob({ type: 'image/webp', quality: .72 })).arrayBuffer())))
      }, [[from, lamps].filter(Boolean).map((one) => readFileSync(one).toString('base64')), high])
      const file = Buffer.from(small, 'base64'); bytes += file.length; writeFileSync(join(SMALL, name), file)
    }
  } finally { await browser.close() }
  await record()
  console.log(`${all.length} small pictures, ${Math.round(bytes / 1024)} KB; ${over.length} left over taken away`)
}
