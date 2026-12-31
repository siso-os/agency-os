#!/usr/bin/env node
// Any of 500,000 free icons, as code under the maker’s terms. No package is added and nothing you did not ask for reaches the browser.
//   node bos/bin/icon.mjs find forklift                         names that fit our hand first, then the rest
//   node bos/bin/icon.mjs find forklift --kind colour --sheet /tmp/icons.html     a page to look at before you choose
//   node bos/bin/icon.mjs add hugeicons:forklift --notice ./LICENSE.md --source <versioned-url>
// Look in our own set first (bos/src/icons): find prints those too. A line icon is redrawn with our 1.5 px line, so it sits
// beside ours; a filled, two-tone or colour icon keeps its own drawing. Add one set at a time with its upstream grant and any NOTICE in one text file.
// Supply the versioned source URL. Keep the grant and the change note with the drawing.
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const API = 'https://api.iconify.design', HERE = dirname(fileURLToPath(import.meta.url))
const FREE = /^(MIT|MIT-0|Apache-2\.0|ISC|0BSD|BSD[\w.-]*|CC0-1\.0|Unlicense)$/

/** The families worth looking in first, best match to our own hand at the front. `all` looks in every free one. */
export const KINDS = {
  line: ['hugeicons', 'tabler', 'lucide', 'iconoir', 'mynaui', 'icon-park-outline', 'carbon', 'healthicons'],
  fill: ['ph', 'mingcute', 'tabler', 'ri', 'icon-park-solid', 'mdi'],
  duotone: ['ph', 'icon-park-twotone', 'kubai-duotone'],
  colour: ['fluent-color', 'withicons-suite', 'withicons-soft3d', 'withicons-clay', 'icon-park', 'fluent-emoji-flat', 'noto'],
  logo: ['logos', 'thesvg-color', 'simple-icons', 'devicon', 'token-branded'],
  flag: ['circle-flags', 'flag', 'flagpack'],
  moving: ['line-md', 'svg-spinners', 'meteocons'],
}

const SHAPES = new Set(['path', 'circle', 'rect', 'ellipse', 'line', 'polyline', 'polygon'])
const TAGS = new Set([...SHAPES, 'g', 'defs', 'linearGradient', 'radialGradient', 'stop', 'clipPath', 'mask', 'pattern', 'symbol', 'use', 'animate', 'animateTransform', 'animateMotion', 'set', 'mpath', 'filter',
  'feBlend', 'feColorMatrix', 'feComposite', 'feFlood', 'feGaussianBlur', 'feMerge', 'feMergeNode', 'feOffset', 'feTurbulence'])
const KEEP = /^(viewBox|gradientUnits|gradientTransform|spreadMethod|patternUnits|patternTransform|clipPathUnits|maskUnits|maskContentUnits|preserveAspectRatio|attributeName|repeatCount|repeatDur|keyTimes|keySplines|keyPoints|calcMode|stdDeviation|baseFrequency|numOctaves|filterUnits)$/
const camel = (name) => KEEP.test(name) ? name : name.replace(/[-:]([a-z])/g, (_, letter) => letter.toUpperCase())

/** One icon's drawing as JSX. Throws on anything that is not a drawing: these files come from strangers. */
export function toJsx(body, { line = false, id = 'i' } = {}) {
  let out = '', rest = body.trim()
  while (rest) {
    const close = /^<\/([a-zA-Z]+)>\s*/.exec(rest)
    if (close) { if (!TAGS.has(close[1])) throw new Error(`</${close[1]}> is not part of a drawing`); out += `</${close[1]}>`; rest = rest.slice(close[0].length); continue }
    const open = /^<([a-zA-Z]+)((?:\s+[\w:-]+="[^"<>{}]*")*)\s*(\/?)>\s*/.exec(rest)
    if (!open || !TAGS.has(open[1])) throw new Error(`not a drawing: ${rest.slice(0, 60)}`)
    const [all, tag, given, own] = open
    let attributes = ''
    for (const [, name, value] of given.matchAll(/([\w:-]+)="([^"]*)"/g)) {
      if (/^on/i.test(name) || name === 'style' || name === 'class') throw new Error(`${name} is not taken from a stranger's file`)
      if (/href$/.test(name) && !value.startsWith('#')) throw new Error('a drawing may point only inside itself')
      if (/url\(/.test(value) && !/^url\(#[\w-]+\)$/.test(value)) throw new Error('a drawing may point only inside itself')
      if (line && name === 'stroke-width') continue
      const mine = name === 'id' ? `${id}-${value}` : /href$/.test(name) ? `#${id}-${value.slice(1)}` : value.replace(/^url\(#/, `url(#${id}-`)
      attributes += ` ${/href$/.test(name) ? 'href' : camel(name)}="${mine}"`
    }
    if (line && SHAPES.has(tag)) attributes += ' vectorEffect="non-scaling-stroke"'
    out += `<${tag}${attributes}${own ? ' /' : ''}>`
    rest = rest.slice(all.length)
  }
  return out
}

/** A line icon: strokes in the text's colour on a 24 box, and nothing filled. Those are redrawn with our own line. */
export const isLine = (body, box) => box === 24 && /stroke="currentColor"/.test(body) && !/fill="(?!none)/.test(body) && !/stroke-width="0?\.[0-4]/.test(body)

const HEAD = `// Icons taken into this app with \`node <blocks>/bos/bin/icon.mjs add <set:name>\`. Keep the upstream terms with each icon.
// The grant and changes stand over each one. Use the kit's own icons (@siso-blocks/bos/icons) first.
import type { ReactElement, ReactNode, SVGProps } from 'react'

type IconProps = SVGProps<SVGSVGElement> & { size?: number | string }
const icon = (box: string, body: ReactNode) => ({ size = 24, strokeWidth: _, children, ...rest }: IconProps): ReactElement => (
  <svg width={size} height={size} viewBox={box} strokeWidth={1.5} aria-hidden={rest['aria-label'] || rest['aria-labelledby'] || rest.role ? undefined : true} {...rest}>{body}{children}</svg>
)
`
const pascal = (text) => { const name = text.replace(/(^|[^a-zA-Z0-9]+)([a-zA-Z0-9])/g, (_, __, letter) => letter.toUpperCase()); return /^\d/.test(name) ? `Icon${name}` : name }

const ask = async (path) => {
  const response = await fetch(`${API}${path}`, { signal: AbortSignal.timeout(20_000) })
  if (!response.ok) throw new Error(`the icon index answered ${response.status}`)
  return response.json()
}

/** Our own drawings whose name or second name holds one of the words. */
export function ours(words) {
  const names = ['arrows', 'actions', 'states', 'people', 'goods', 'money', 'papers', 'media', 'places', 'shop', 'trades']
    .flatMap((file) => [...readFileSync(resolve(HERE, `../src/icons/${file}.ts`), 'utf8').matchAll(/export const (\w+)/g)].map((m) => m[1]))
  const want = words.toLowerCase().split(/[\s-]+/).filter(Boolean)
  return names.filter((name) => want.some((word) => name.toLowerCase().includes(word)))
}

async function find(words, { kind = 'line', limit = 32, sheet }) {
  const mine = ours(words)
  if (mine.length) console.log(`ours, already drawn: ${mine.join(', ')}\n    import { ${mine[0]} } from '@siso-blocks/bos/icons'`)
  const sets = kind === 'all' ? null : KINDS[kind]
  if (sets === undefined) throw new Error(`--kind is one of ${Object.keys(KINDS).join(', ')}, all`)
  const got = await ask(`/search?query=${encodeURIComponent(words)}&limit=${kind === 'all' ? 200 : 128}${sets ? `&prefixes=${sets.join(',')}` : ''}`)
  const order = (name) => { const at = sets?.indexOf(name.split(':')[0]) ?? 0; return at < 0 ? 99 : at }
  const suits = (name) => kind === 'duotone' ? !name.startsWith('ph:') || name.endsWith('-duotone') : kind === 'fill' ? /fill|solid|:mdi|^mdi:/.test(name) : kind === 'line' ? !/-(fill|filled|bold|solid|duotone)$/.test(name) : true
  const rows = got.icons.filter((name) => FREE.test(got.collections[name.split(':')[0]]?.license?.spdx ?? '') && suits(name)).sort((a, b) => order(a) - order(b)).slice(0, limit)
  if (!rows.length) return void console.log(`nothing free called "${words}". One plain English noun finds more; --kind all looks in every set.`)
  for (const name of rows) { const set = got.collections[name.split(':')[0]]; console.log(`${name.padEnd(44)} ${set.license.spdx.padEnd(11)} ${set.name}`) }
  if (sheet) {
    writeFileSync(sheet, `<!doctype html><meta charset="utf-8"><title>${words.replace(/[<&]/g, '')}</title><style>body{font:13px system-ui;margin:24px;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px}figure{margin:0;padding:14px;border:1px solid #ddd;border-radius:10px;display:grid;justify-items:center;gap:8px}figcaption{word-break:break-all;text-align:center}</style>${rows.map((name) => `<figure><img width="48" height="48" src="${API}/${name.replace(':', '/')}.svg"><img width="18" height="18" src="${API}/${name.replace(':', '/')}.svg"><figcaption>${name}</figcaption></figure>`).join('')}`)
    console.log(`\nlook at them: ${resolve(sheet)}`)
  }
  console.log(`\ntake one: node bos/bin/icon.mjs add ${rows[0]} --notice <file> --source <versioned-url>`)
}

export function iconNotice(licence, source, grant) {
  if (!/^https:\/\/[^\s]+$/.test(source ?? '') || !grant?.trim())
    throw new Error('add requires --source <versioned-url> and --notice <grant-and-NOTICE-file>')
  const complete = {
    MIT: /copyright[\s\S]*permission is hereby granted[\s\S]*software is provided/i,
    'MIT-0': /permission is hereby granted[\s\S]*software is provided/i,
    'Apache-2.0': /Apache License[\s\S]*END OF TERMS AND CONDITIONS/i,
    ISC: /copyright[\s\S]*permission to use[\s\S]*software is provided/i,
    '0BSD': /permission to use[\s\S]*software is provided/i,
    BSD: /copyright[\s\S]*redistribution and use[\s\S]*software is provided/i,
    'CC0-1.0': /CC0 1\.0[\s\S]*waiver[\s\S]*limitations/i,
    Unlicense: /free and unencumbered software[\s\S]*software is provided/i,
  }
  if (!complete[licence.split('-')[0] === 'BSD' ? 'BSD' : licence]?.test(grant))
    throw new Error('Missing full upstream terms for ' + licence)
  return [source, ...grant.trim().split(/\r\n|[\n\r\u2028\u2029]/)].map(line => '// ' + line).join('\n')
}

async function add(names, { as, to = 'src/icons/taken.tsx', notice, source }) {
  if (new Set(names.map(name => name.split(':')[0])).size !== 1) throw new Error('Add one set with its own notice at a time')
  const grant = notice && readFileSync(notice, 'utf8')
  if (as && names.length > 1) throw new Error('--as names one icon')
  const file = resolve(to)
  let text = existsSync(file) ? readFileSync(file, 'utf8') : HEAD
  if (!text.includes('const icon = (box: string')) throw new Error(`${to} is not a file this command made. Give another with --to.`)
  for (const full of names) {
    const [, set, name] = /^([a-z0-9-]+):([a-z0-9-]+)$/.exec(full) ?? (() => { throw new Error(`"${full}" is not a <set>:<name>. Find one first.`) })()
    const [about, got] = await Promise.all([ask(`/collections?prefixes=${set}`), ask(`/${set}.json?icons=${name}`)])
    const info = about[set], licence = info?.license?.spdx ?? 'none given'
    if (!info) throw new Error(`no set is called ${set}`)
    if (!FREE.test(licence)) throw new Error(`${info.name} is ${licence}: unsupported terms.`)
    const real = got.aliases?.[name]?.parent ?? name, one = got.icons?.[real]
    if (!one) throw new Error(`${info.name} has no icon called ${name}`)
    const wide = one.width ?? got.width ?? 16, high = one.height ?? got.height ?? 16, left = one.left ?? 0, top = one.top ?? 0
    const called = as ?? pascal(name)
    if (new RegExp(`export const ${called}\\b`).test(text)) { console.log(`${called} is already in ${to}`); continue }
    const line = isLine(one.body, wide)
    const terms = iconNotice(licence, source, grant)
    text += `\n${terms}\n// Changed to JSX with scoped IDs${line ? ", 1.5px non-scaling strokes" : ": original styling"}.\n/** ${full}. ${info.name}, ${licence}${info.author?.name ? `, by ${info.author.name}` : ''}. */\nexport const ${called} = /* @__PURE__ */ icon('${left} ${top} ${wide} ${high}', <>${toJsx(one.body, { line, id: `${set}-${name}` })}</>)\n`
    console.log(`${called}  from ${full} (${licence})${line ? ', drawn with our line' : ''}`)
  }
  mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text)
  console.log(`in ${to}`)
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const [verb, ...rest] = process.argv.slice(2), opts = {}, words = []
  for (let i = 0; i < rest.length; i++) rest[i].startsWith('--') ? (opts[rest[i].slice(2)] = rest[++i]) : words.push(rest[i])
  try {
    if (verb === 'find' && words.length) await find(words.join(' '), { ...opts, limit: Number(opts.limit) || undefined })
    else if (verb === 'add' && words.length) await add(words, opts)
    else { console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 9).map((l) => l.replace(/^\/\/ ?/, '')).join('\n')); process.exit(verb ? 2 : 0) }
  } catch (error) { console.error(`icon: ${error.message}`); process.exit(1) }
}
