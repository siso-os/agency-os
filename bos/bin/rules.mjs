// origin: siso build. The rules of a page alone: every function, list and shape its files hand out that runs without React and without a
// screen, with what those need of other files and nothing else of them. A declaration comes as it is written; the imports are written anew.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import { KIT, listed, near, origin, where } from './doors.mjs'

/** The same text with every comment and string blank, so that a word found in it is a name. What stands in `${…}` stays. */
export function bare(text) {
  let out = '', last = '', holes = []
  const blank = (to, from) => text.slice(from, to).replace(/[^\n]/g, ' ')
  for (let i = 0; i < text.length;) {
    const c = text[i], two = text.slice(i, i + 2)
    if (two === '//' || two === '/*') { const end = two === '//' ? text.indexOf('\n', i) : text.indexOf('*/', i + 2) + 2, to = end < i + 2 ? text.length : end; out += blank(to, i); i = to; continue }
    if (c === "'" || c === '"') { let j = i + 1; while (j < text.length && text[j] !== c && text[j] !== '\n') j += text[j] === '\\' ? 2 : 1; out += c + blank(j, i + 1) + (text[j] === c ? c : ''); i = text[j] === c ? j + 1 : j; last = c; continue }
    if (c === '/' && (/[(,=:[!&|?{};+\-*%~^<>]/.test(last) || !last || /\b(return|typeof|case|in|of)\s*$/.test(out))) { let j = i + 1, inside = false; while (j < text.length && text[j] !== '\n' && (inside || text[j] !== '/')) { if (text[j] === '\\') j++; else if (text[j] === '[') inside = true; else if (text[j] === ']') inside = false; j++ } out += ` ${blank(j, i + 1)}${text[j] === '/' ? ' ' : ''}`; i = text[j] === '/' ? j + 1 : j; last = '/x'; continue }
    if (c === '`' || (c === '}' && holes.at(-1) === 0)) {
      if (c === '}') holes.pop()
      let j = i + 1; while (j < text.length && text[j] !== '`' && text.slice(j, j + 2) !== '${') j += text[j] === '\\' ? 2 : 1
      out += ' ' + blank(j, i + 1); if (text[j] === '`') { out += '`'; i = j + 1; last = '`' } else { out += '  '; holes.push(0); i = j + 2; last = '{' } continue
    }
    if (c === '{' && holes.length) holes[holes.length - 1]++
    if (c === '}' && holes.length) holes[holes.length - 1]--
    out += c; if (/\S/.test(c)) last = c; i++
  }
  return out
}
const START = /^(?:export )?(?:default )?(?:declare )?(?:async )?(?:abstract )?(function\*?|const|let|var|class|enum|interface|type|namespace) /, read = new Map()
const IMPORT = /^import (type )?(?:([A-Za-z_$][\w$]*)(?:, )?)?(?:\{([^}]*)\}|\* as ([\w$]+))?(?: from )?['"]([^'"]+)['"]/
/** A file as the things that stand at the edge of it. */
function parse(file) {
  if (read.has(file)) return read.get(file)
  const text = readFileSync(file, 'utf8'), plain = bare(text), lines = text.split('\n'), bares = plain.split('\n'), chunks = [], imports = new Map(), alias = new Map(), by = new Map()
  let at = 0, above = 0
  while (at < lines.length) {
    // A comment belongs to what follows it; the file's own opening lines to the file.
    if (!bares[at].trim()) { if (!lines[at].trim()) above = at + 1; at++; continue }
    let to = at + 1; while (to < lines.length && !(lines[to] !== '' && /^[^\s)}\]|&,;:?]/.test(bares[to]) && !/^(`|extends |implements )/.test(lines[to])) && !(lines[to].startsWith('//') || lines[to].startsWith('/*'))) to++
    const one = { from: above, to, text: lines.slice(at, to).join('\n').trimEnd(), code: bares.slice(at, to).join('\n').trimStart(), says: lines.slice(above, at).join('\n'), names: [] }
    const start = START.exec(one.code), brought = IMPORT.exec(one.text)
    if (brought) { const [, type, own, names, all, spec] = brought; if (own) imports.set(own, { spec, name: 'default', type: Boolean(type) }); if (all) imports.set(all, { spec, name: '*', type: Boolean(type) }); for (const each of listed(names ?? '')) imports.set(each.as, { spec, name: each.name, type: Boolean(type) || each.type }) }
    else if (/^export (type )?\{/.test(one.code) && !/\} from/.test(one.code)) for (const each of listed(/\{([^}]*)\}/.exec(one.code)[1])) alias.set(each.as, each.name)
    else if (!/^export /.test(one.code) || start) {
      one.type = /^(interface|type)$/.test(start?.[1] ?? '')
      if (start && /const|let|var/.test(start[1])) { const flat = one.code.slice(start[0].length); one.names = /^[{[]/.test(flat) ? flat.slice(0, flat.indexOf('=')).match(/[\w$]+/g) : [...topLevel(flat).matchAll(/(?:^(?=\S)|,)\s*([\w$]+)\s*(?=[:=]|$)/gm)].map((hit) => hit[1]) }
      else if (start) one.names = [/^[\w$]+/.exec(one.code.slice(start[0].length))?.[0]].filter(Boolean)
      one.names.forEach((name) => { if (!by.has(name)) by.set(name, []); by.get(name).push(chunks.length) }); one.said = new Set(one.code.match(/(?<![\w$.])[A-Za-z_$][\w$]*|(?<=\.\.\.)[A-Za-z_$][\w$]*/g)); chunks.push(one)
    }
    above = at = to
  }
  const all = { text, chunks, imports, alias, by }; read.set(file, all); return all
}
/** Only what stands outside every bracket: `a = f(b = 1), c = 2` gives `a = f(), c = 2`. */
function topLevel(code) { let deep = 0, out = ''; for (const c of code) { if (/[)}\]]/.test(c)) deep--; if (!deep || (c === '\n')) out += c; if (/[({[]/.test(c)) deep++ } return out }

const LATE = /\bimport\(\s*['"]([^'"\n]+)['"]\)(\.[A-Z]\w*)?/g, BESIDE = /new URL\(['"](\.{1,2}\/[^'"\n]+)['"], import\.meta\.url\)/g
/** What one declaration leans on: other declarations, whole pictures, packages, and whether it asks for a screen. */
const edges = new Map()
function leansOn(file, n) {
  const key = `${file}\0${n}`; if (edges.has(key)) return edges.get(key)
  const { chunks, imports, by } = parse(file), one = chunks[n], out = { to: [], files: [], npm: [], screen: !one.type && /\.tsx$/.test(file), brings: [] }
  edges.set(key, out)
  for (const name of one.said) {
    if (by.has(name)) { for (const m of by.get(name)) if (m !== n) out.to.push([file, m]); continue }
    const got = imports.get(name); if (!got) continue
    const to = where(got.spec, file)
    if (!to) { out.brings.push({ as: name, ...got }); if (!got.type) { if (/^react(-dom)?(\/|$)/.test(got.spec)) out.screen = true; else out.npm.push(got.spec.split('/').slice(0, got.spec.startsWith('@') ? 2 : 1).join('/')) } continue }
    if (/\.json$/.test(to)) { out.files.push(to); out.brings.push({ as: name, ...got, file: to }); continue }
    const real = got.name === '*' ? { file: to, name: '*' } : origin(to, got.name); if (!real || !/\.tsx?$/.test(real.file)) { out.screen = true; continue }
    out.brings.push({ as: name, ...got, name: real.name, file: real.file }); out.to.push(...asked(real.file, real.name))
  }
  for (const [, spec, type] of one.text.matchAll(LATE)) { const to = where(spec, file); if (!to) { if (!type) out.npm.push(spec.split('/').slice(0, spec.startsWith('@') ? 2 : 1).join('/')) } else out.to.push(...asked(to, type ? type.slice(1) : '*')) }
  for (const [, spec] of one.text.matchAll(BESIDE)) { const to = resolve(dirname(file), spec); if (existsSync(to)) out.files.push(to) }
  return out
}
/** What a file hands on without holding it: `export { a, b } from './c.ts'`, as [names, where, the line]. */
const handed = (file) => [...parse(file).text.matchAll(/^export (?:type )?\{([^}]*)\} from ['"](\.[^'"]+)['"]/gm)].map(([line, names, spec]) => [names, spec, line])
/** The declarations a name of a file stands for; `*` is all it hands out. */
function asked(file, name) {
  const { chunks, alias, by } = parse(file)
  if (name !== '*') return (by.get(alias.get(name) ?? name) ?? []).map((n) => [file, n])
  const own = chunks.flatMap((one, n) => (/^export /.test(one.code) ? [[file, n]] : []))
  return [...own, ...handed(file).flatMap(([names, spec]) => listed(names).flatMap((one) => { const hit = origin(where(spec, file), one.name); return hit ? asked(hit.file, hit.name) : [] })), ...[...alias.values()].flatMap((each) => asked(file, each)), ...[...parse(file).text.matchAll(/^export \* from ['"]([^'"]+)['"]/gm)].flatMap(([, spec]) => asked(where(spec, file), '*'))]
}
// What leads to a screen, known once: whatever leans on it leads there too, so nobody walks that way again.
const toScreen = new Set()
function closure(starts) {
  const all = new Map(), todo = [...starts]; let screen = false
  while (todo.length) { const [file, n] = todo.pop(), key = `${file}\0${n}`; if (all.has(key)) continue; if (toScreen.has(key)) { screen = true; break } const one = leansOn(file, n); all.set(key, { file, n, ...one }); if (one.screen) { screen = true; break } todo.push(...one.to) }
  if (screen && starts.length === 1) toScreen.add(`${starts[0][0]}\0${starts[0][1]}`)
  return { all, screen }
}
/** The rules of these files: { files: Map(path in the kit → text or null), npm, own: [the page's files that have any], names: how many }. */
export function rulesOf(files) {
  const kept = new Map(), own = new Map()
  for (const file of files) parse(file).chunks.forEach((one, n) => {
    if (!/^export /.test(one.code) && !one.names.some((name) => [...parse(file).alias.values()].includes(name))) return
    // What is kept already has all it leans on kept with it.
    if (!kept.has(`${file}\0${n}`)) { const { all, screen } = closure([[file, n]]); if (screen) return; all.forEach((node, key) => kept.set(key, node)) }
    if (!one.type) own.set(file, [...(own.get(file) ?? []), ...one.names])
  })
  if (!own.size) return { files: new Map(), npm: [], own: [], names: 0 }
  const by = new Map(), out = new Map(), npm = new Set()
  // A line that runs by itself, beside something that came along, is part of how that works.
  for (const file of new Set([...kept.values()].map((one) => one.file))) parse(file).chunks.forEach((one, n) => { if (one.names.length) return; const said = [...one.said], here = [...kept.values()].filter((node) => node.file === file).flatMap((node) => parse(file).chunks[node.n].names); if (said.some((name) => here.includes(name))) { const { all, screen } = closure([[file, n]]); if (!screen) all.forEach((node, key) => kept.set(key, node)) } })
  for (const node of kept.values()) { by.set(node.file, [...(by.get(node.file) ?? []), node]); node.npm.forEach((name) => npm.add(name)); node.files.forEach((file) => out.set(path(file), null)) }
  for (const [file, nodes] of by) {
    const { text, chunks, alias } = parse(file); nodes.sort((a, b) => a.n - b.n)
    const brings = new Map(nodes.flatMap((node) => node.brings).map((one) => [one.as, one])), lines = new Map(), opening = text.split('\n')[0], names = new Set(nodes.flatMap((node) => chunks[node.n].names))
    for (const one of brings.values()) { const spec = one.file ? near(file, one.file) : one.spec, key = `${one.type ? 'import type' : 'import'} ${one.name === '*' ? `* as ${one.as}` : one.name === 'default' ? one.as : '{}'} from '${spec}'`; lines.set(key, [...(lines.get(key) ?? []), one.name === one.as ? one.as : `${one.name} as ${one.as}`]) }
    const also = [...alias].filter(([, name]) => names.has(name)), whole = nodes.length === chunks.length
    out.set(path(file), `${opening.startsWith('//') ? `${opening}\n` : ''}${whole ? '' : '// Only what these rules use of this file.\n'}${[...lines].map(([key, each]) => (key.includes('{}') ? key.replace('{}', `{ ${each.join(', ')} }`) : key)).join('\n')}\n\n${nodes.map((node) => { const one = chunks[node.n], says = one.from === 0 ? '' : one.says.trim(); return `${says ? `${says}\n` : ''}${one.text}` }).join('\n')}\n${also.length ? `export { ${also.map(([as, name]) => `${chunks.some((one) => one.type && one.names.includes(name)) ? 'type ' : ''}${as === name ? as : `${name} as ${as}`}`).join(', ')} }\n` : ''}`)
  }
  // Somebody took all of a file at once (`import * as`): the lines that hand on come along, and what they name is here by now.
  for (const node of kept.values()) for (const one of node.brings) { const lines = one.name === '*' && one.file ? handed(one.file).map(([, , line]) => line).join('\n') : ''; if (lines && !out.get(path(one.file))?.includes(lines)) out.set(path(one.file), `${out.get(path(one.file)) ?? ''}${lines}\n`) }
  return { files: out, npm: [...npm].sort(), own: [...own.keys()].map(path), names: [...own.values()].flat().length }
}
const path = (file) => relative(KIT, file).split(sep).join('/')
