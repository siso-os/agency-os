#!/usr/bin/env node
// origin: siso build. One scale for the whole app: text sizes, weights, corners and icon sizes come from the look (ui/tokens/default.css),
// never from a number somebody typed. A page where every card has corners of its own looks unfinished, and nobody can say why.
//   node bos/bin/one-scale.mjs            says what is off the scale, with the value to use
//   node bos/bin/one-scale.mjs --fix      puts it on the scale
import { readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = fileURLToPath(new URL('../..', import.meta.url))
const pick = (steps, n) => steps.find(([to]) => n <= to)?.[1]
const WEIGHT = [[459, 'body'], [549, 'strong'], [689, 'display'], [1000, 'heavy']]
/** Under 3 px it is the end of a bar; over 26 px it is a shape of its own. Both stay as they are. */
const CORNER = [[4, 'tick'], [7, 'chip'], [10, 'control'], [13, 'field'], [17, 'surface'], [20, 'panel'], [26, 'sheet']]
/** 16 px is what a field on a phone needs, or the phone zooms in; from 25 px a figure has a size of its own. */
const TEXT = [[12.9, 'xs'], [13.9, 'sm'], [15.9, 'md'], [16, undefined], [18.4, 'lg'], [21.4, 'xl'], [24.9, '2xl'], [28, '3xl']]
const EVEN = { 13: 14, 15: 16, 17: 18, 19: 20, 21: 22, 23: 24, 25: 26, 27: 28 }

const corner = (n) => (n < 3 || n > 26 ? undefined : `var(--sys-radius-${pick(CORNER, n)})`)
const text = (n) => { const name = n < 11 ? undefined : pick(TEXT, n); return name && `var(--sys-text-${name})` }
const weight = (n) => `var(--sys-weight-${pick(WEIGHT, n)})`

/** One stylesheet on the scale, and what had to change for it. */
export function onScale(css) {
  const off = [], say = (was, now) => { if (was.trim() !== now.trim()) off.push([was.trim(), now.trim()]); return now }
  let out = css
    .replace(/(?<![\w-])font-weight:\s*(\d{3})(?=\s*[;}!])/g, (all, n) => say(all, `font-weight: ${weight(+n)}`))
    .replace(/(?<![\w-])font:\s*([^;}]+)/g, (all, value) => {
      if (/^(inherit|initial)/.test(value)) return all
      const strong = value.replace(/^((?:italic\s+)?)(\d{3})(?=\s)/, (_, first, n) => first + weight(+n))
      return say(all, `font: ${strong.replace(/(^|\s)(\d+(?:\.\d+)?)px(?=[/\s])/, (was, gap, n) => (text(+n) ? gap + text(+n) : was))}`)
    })
    .replace(/(?<![\w-])font-size:\s*(\d+(?:\.\d+)?)px(?=\s*[;}!])/g, (all, n) => (text(+n) ? say(all, `font-size: ${text(+n)}`) : all))
    .replace(/(?<![\w-])(border-(?:[a-z]+-){0,2}radius):\s*([^;}]+)/g, (all, name, value) => (/var\(|calc|%|max|min/.test(value.replace(/var\(--sys-radius-[a-z]+\)/g, '')) ? all : say(all, `${name}: ${value.replace(/(\d+(?:\.\d+)?)px/g, (was, n) => corner(+n) ?? was)}`)))
  // An icon of an odd size stands half a pixel off in a box of an even one, and its lines go soft.
  out = out.replace(/([^{}]*(?:svg|glyph)[^{}]*)\{([^{}]*)\}/g, (all, where, body) => `${where}{${body.replace(/(?<![\w-])((?:inline|block)-size|width|height|--g):\s*(\d+)px/g, (was, name, n) => (EVEN[n] ? say(was, `${name}: ${EVEN[n]}px`) : was))}}`)
  return { css: out, off }
}
/** The same for an icon's size in the markup. */
export function iconsOnScale(code) {
  const off = []
  return { css: code.replace(/<([A-Z]\w*)\b([^<>]*?)\bsize=\{(\d+)\}/g, (all, name, mid, n) => { const now = EVEN[n]; if (!now || /^(Face|Person|Avatar|Ring|Dial|Picture|Photo|Qr)/.test(name)) return all; off.push([`${name} size={${n}}`, `size={${now}}`]); return `<${name}${mid}size={${now}}` }), off }
}
/** Left alone: the web shop and the made-up brands (they have looks of their own), and what the kit does not draw. */
const OWN = /\/(shop\/brand|shop-brand|shop\/shop\.css|apps)(\/|$)/
export function* sheets(dir) { for (const one of readdirSync(dir, { withFileTypes: true })) { const at = join(dir, one.name); if (one.isDirectory()) { if (!/^(node_modules|dist)/.test(one.name)) yield* sheets(at) } else if (/\.(css|tsx)$/.test(one.name) && !OWN.test(at)) yield at } }
export function offScale(dir, fix = false) {
  const all = []
  for (const at of sheets(dir)) { const was = readFileSync(at, 'utf8')
    // A sheet a tool writes is as good as what it is made of, and that is looked at itself.
    if (was.startsWith('/* Made by ')) continue
    const { css, off } = at.endsWith('.css') ? onScale(was) : iconsOnScale(was); if (off.length) { all.push(...off.map(([is, use]) => ({ file: relative(HERE, at), is, use }))); if (fix) writeFileSync(at, css) } }
  return all
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const fix = process.argv.includes('--fix'), dirs = process.argv.slice(2).filter((one) => !one.startsWith('--')), all = (dirs.length ? dirs : [join(HERE, 'bos/workspace/src')]).flatMap((dir) => offScale(dir, fix))
  for (const one of all.slice(0, fix ? 0 : 40)) console.log(`${one.file}: ${one.is}  ->  ${one.use}`)
  console.log(all.length ? `${all.length} ${fix ? 'put on the scale' : 'off the scale. `node bos/bin/one-scale.mjs --fix` puts them on it.'}` : 'one scale: nothing is off it')
  if (all.length && !fix) process.exitCode = 1
}
