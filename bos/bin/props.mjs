// origin: siso build. A part's props as its own source writes them, for the door (parts.mjs) and the showroom. Nothing is copied by hand,
// so what an agent reads here is what the part takes today.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

/** The text of `export interface <name> {…}` (or `type`), with everything between its braces. */
export function interfaceOf(source, name) {
  const at = source.search(new RegExp(`export (interface|type) ${name}\\b`))
  if (at < 0) return null
  let depth = 0
  for (let i = at; i < source.length; i++) {
    if (source[i] === '{') depth++
    else if (source[i] === '}' && --depth === 0) return source.slice(at, i + 1)
    else if (source[i] === '\n' && depth === 0 && source.slice(at, i).includes('=')) return source.slice(at, i)
  }
  return null
}
/** A part's own props, and the row shapes in the same file that they name. `files` are the catalogue's, from the repo's root or the kit's. */
export function propsOf(entry, kit) {
  const file = entry.files.map((one) => join(kit, one.replace(/^.*?(?=(bos|ui)\/src\/)/, ''))).find((one) => existsSync(one) && readFileSync(one, 'utf8').includes(`function ${entry.name}`))
  if (!file) return null
  // Some folders keep their shapes beside the part.
  const source = [file, ...['types.ts', 'model.ts', 'engine.ts'].map((one) => join(dirname(file), one)).filter(existsSync)].map((one) => readFileSync(one, 'utf8')).join('\n'), own = interfaceOf(source, `${entry.name}Props`)
  if (!own) return null
  const named = [...source.matchAll(/export (?:interface|type) ([A-Z]\w+)/g)].map((one) => one[1]).filter((name) => name !== `${entry.name}Props`)
  const used = [], look = (text) => { for (const name of named) if (!used.includes(name) && new RegExp(`\\b${name}\\b`).test(text)) { used.push(name); const body = interfaceOf(source, name); if (body && body.length < 1600) look(body) } }
  look(own)
  return [own, ...used.map((name) => interfaceOf(source, name)).filter((text) => text && text.length < 1600)].map((text) => text.replace(/^export /, '')).join('\n')
}
