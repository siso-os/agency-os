// uihub: siso:house-sections
// Offline previews only. Each output directory is complete and carries only that client's assets.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { landing, origins } from '../../workspace/src/outside/sections/sections.ts'

const here = fileURLToPath(new URL('.', import.meta.url))
const art = resolve(process.argv[2] ?? '../../2026-12-26-astra-art')
const dest = resolve(process.argv[3] ?? 'drafts')
const read = name => readFileSync(join(here,name), 'utf8')
const css = read('houses.css') + read('../../workspace/src/outside/sections/sections.css')
const text = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const seen = new Set()
for (const name of ['shop','agency','cafe']) {
  const page = JSON.parse(read(name + '.json'))
  const {logo,lang} = page
  if (!/^[a-z-]+$/.test(logo) || !['en','vi'].includes(lang)) throw Error('Invalid house')
  const out = join(dest,name)
  mkdirSync(out,{recursive:true})
  const assets = new Set()
  function copy(from, file) {
    copyFileSync(join(art,from,file), join(out,file))
    assets.add(file)
    return file
  }
  const {body,links} = landing(page, {
    picture: key => copy('photos', key + '.webp'), demo:true,
    day:'Sample times · Monday, 4 January 2027 · London', slots:['09:00','11:30','15:00'],
    bookingNote:'Preview only. This opens the agency calendar when connected. No appointment was made.',
    letterNote:'Preview only. No address was saved and no email was sent.'
  })
  for (const mark of ['wordmark.svg','wordmark-dark.svg']) copy('logo/' + logo,mark)
  page.sections.forEach(s=>seen.add(s.kind))
  const palette = ['surface','ink','action-ink'].map(token=>{
    const pair = page.colours[token]
    if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(c=>typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c))) throw Error('Invalid palette')
    return `--sys-${token}:light-dark(${pair.join(',')})`
  }).join(';')
  const nav = links.map(l=>`<a href="${l.href}">${text(l.words)}</a>`).join('')
  const html = `<!doctype html><html lang="${lang}" data-house="${logo}"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${text(page.name)}</title><style>:root{${palette}}
${css}</style></head>
<body><header><a href="#${page.sections[0].id}"><picture><source media="(prefers-color-scheme:dark)" srcset="wordmark-dark.svg"><img src="wordmark.svg" alt="${text(page.name)}"></picture></a><nav>${nav}</nav></header>
${body}</body></html>`
  writeFileSync(join(out,'index.html'),html)
  console.log(`${name}/index.html   ${page.sections.length} sections, ${assets.size} local assets`)
}
if (seen.size !== Object.keys(origins).length) throw Error('Missing section example')
console.log(`${seen.size} section kinds · 3 client drafts · no scripts`)
