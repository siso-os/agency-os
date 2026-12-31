#!/usr/bin/env node
// Our icons and marks as SVG files, for a page without React. Read out of the same lines the parts are drawn from.
//   node bos/bin/drawn.mjs icons | icons/money | marks | icon/Truck | mark/till      prints { "truck.svg": "<svg …" }
import { readFileSync, realpathSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DRAWN } from '../src/marks/drawn.ts'
import { markSvg } from '../src/marks/svg.ts'

const HERE = join(dirname(fileURLToPath(import.meta.url)), '../..')
export const kebab = (name) => name.replace(/([a-z])([A-Z0-9])|([A-Z])([A-Z][a-z])|([0-9])([A-Z])/g, (_, a, b, c, d, e, f) => `${a ?? c ?? e}-${b ?? d ?? f}`).toLowerCase()
/** Every icon with its lines, by the file it is drawn in. A line this cannot read is an error, not a gap. */
export function iconSets(kit = HERE) {
  const at = join(kit, 'bos/src/icons'), icons = {}, families = []
  for (const [, file] of readFileSync(join(at, 'index.ts'), 'utf8').matchAll(/^export \* from '\.\/(\w+)\.ts'/gm)) {
    const text = readFileSync(join(at, `${file}.ts`), 'utf8'), names = [...text.matchAll(/^export const (\w+)/gm)].map((one) => one[1])
    // The files say nothing but draw(…) and thing(…): run with these two, each gives back its lines instead of a part.
    const drawn = new Function('draw', 'thing', `${stripTypeScriptTypes(text).replace(/^import .*$/gm, '').replace(/^export \{[^}]*\}.*$/gm, '').replace(/^export (?=const)/gm, '')}\nreturn { ${names.join(', ')} }`)((line, solid, parts) => ({ line, solid, parts }), (body, cut, line, solid, dot, parts) => ({ body, cut, line, solid, dot, parts }))
    for (const name of names) { if (!['body', 'line', 'solid'].some((one) => drawn[name]?.[one]) && !drawn[name]?.parts?.length) throw new Error(`${file}.ts: ${name} has no lines`); icons[name] = { file, ...drawn[name] } }
    const second = [...text.matchAll(/^export \{([^}]+)\}/gm)].flatMap((one) => one[1].split(',').map((name) => name.trim().split(' as ')).filter((two) => two.length === 2)); for (const [first, also] of second) (icons[first].also ??= []).push(also)
    const says = text.split('\n').filter((line, n, all) => line.startsWith('//') && all.slice(0, n).every((one) => one.startsWith('//'))).map((line) => line.slice(3)).join(' ').replace(/^origin: [^.]*\.\s*/, '').replace(/\s*How to draw one:.*$/, '')
    families.push({ id: file, names, also: second.length, says })
  }
  return { icons, families }
}
/** `ink` stays the text's own colour, so the file can be put inline and wears the page's. */
export function iconSvg({ body, cut, line, solid, dot, parts }, name) {
  const by = (kind) => (parts ?? []).filter((p) => (p[2] ?? 'line') === kind).map(([ic, d]) => {
    const paint = kind === 'body' ? ' fill="currentColor" fill-opacity=".17"' : kind === 'solid' || kind === 'dot' ? ' fill="currentColor" stroke="none"' : ''
    return `<path d="${d}" data-ic="${kind} ${ic}"${paint}/>`
  }).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"${name ? ` data-icon="${name}"` : ''}>${body ? `<path d="${body}" fill="currentColor" fill-opacity=".17"/>` : ''}${by('body')}${cut ? `<path d="${cut}"/>` : ''}${by('cut')}${line ? `<path d="${line}"/>` : ''}${by('line')}${solid ? `<path d="${solid}" fill="currentColor" stroke="none"/>` : ''}${by('solid')}${dot ? `<path d="${dot}" fill="currentColor" stroke="none"/>` : ''}${by('dot')}</svg>\n`
}
/** { name of the file: svg } for one drawing, one family of icons, all icons, or all marks. */
export function svgs(what, kit = HERE) {
  const [kind, one] = what.split('/')
  if (kind === 'marks' || kind === 'mark') { const names = one ? [one] : Object.keys(DRAWN); for (const name of names) if (!Object.hasOwn(DRAWN, name)) throw new Error(`there is no mark called ${name}`); return Object.fromEntries(names.map((name) => [`${name}.svg`, `${markSvg(name, { colour: '#2a5fd0' })}\n`])) }
  const { icons } = iconSets(kit), want = Object.entries(icons).filter(([name, { file, also = [] }]) => (kind === 'icons' ? !one || file === one : [name, ...also].some((each) => each === one || kebab(each) === one)))
  if (!want.length) throw new Error(`there are no icons called ${what}`)
  return Object.fromEntries(want.map(([name, icon]) => [`${kebab(name)}.svg`, iconSvg(icon, kebab(name))]))
}
if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { console.log(JSON.stringify(svgs(process.argv[2] ?? 'icons'))) } catch (wrong) { console.error(wrong.message); process.exitCode = 1 }
}
