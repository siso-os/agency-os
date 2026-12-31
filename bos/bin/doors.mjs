// origin: siso build. Who hands out what in the kit: an import followed through every door to the file a name is written in.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

export const json = (path) => JSON.parse(readFileSync(path, 'utf8'))
export const near = (from, to) => { const path = relative(dirname(from), to).split(sep).join('/'); return path.startsWith('.') ? path : `./${path}` }
export const listed = (names) => names.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '').split(',').map((one) => one.trim()).filter(Boolean).map((one) => { const type = /^type\s/.test(one), [name, as = name] = one.replace(/^type\s+/, '').split(/\s+as\s+/); return { name, as, type } })

const FROM = /^export (type )?\{([^}]*)\} from ['"]([^'"]+)['"]/gm, ALL = /^export \* from ['"]([^'"]+)['"]/gm
/** The import a name of this file came by, where it is not the file's own. */
const brought = (source, name) => { for (const [, names, spec] of source.matchAll(/^import (?:type )?(?:[\w$]+, )?\{([^}]*)\} from ['"]([^'"]+)['"]/gm)) for (const one of listed(names)) if (one.as === name) return { spec, name: one.name } }

/** Door resolution bound to one kit checkout, so an older kit tree can be read without sharing caches with today's. */
export function doorsAt(kitRoot) {
  const KIT = resolve(kitRoot), at = (path) => join(KIT, path)
  const UI = json(at('ui/package.json')), BOS = json(at('bos/package.json')), ICONS = at('bos/src/icons/index.ts')
  const texts = new Map(), found = new Map()
  const text = (file) => { if (!texts.has(file)) texts.set(file, readFileSync(file, 'utf8')); return texts.get(file) }
  /** The file an import names: one beside it, a door of one of the kit's packages, our icons for lucide's; null for an npm package. */
  function where(spec, file) {
    const bare = spec.split('?')[0]
    if (bare.startsWith('.')) { const to = resolve(dirname(file), bare); return [to, `${to}.ts`, `${to}.tsx`, join(to, 'index.ts')].find((one) => existsSync(one) && /\.\w+$/.test(one)) ?? (() => { throw new Error(`${relative(KIT, file)} asks for ${spec}, which is not there`) })() }
    if (bare === 'lucide-react') return ICONS
    for (const [folder, pack] of [['ui', UI], ['bos', BOS]]) if (bare === pack.name || bare.startsWith(`${pack.name}/`)) {
      const sub = `.${bare.slice(pack.name.length)}`, hit = pack.exports[sub] ?? Object.entries(pack.exports).flatMap(([part, to]) => (part.endsWith('*') && sub.startsWith(part.slice(0, -1)) ? [to.slice(0, -1) + sub.slice(part.length - 1)] : []))[0]
      if (!hit) throw new Error(`${relative(KIT, file)} asks for ${spec}, which ${pack.name} does not hand out`)
      return at(join(folder, hit))
    }
    return null
  }
  /** Where a name is written, however many doors hand it on: its file, its name there, and the stylesheets those doors put on. */
  function origin(file, name) {
    const key = `${file}\0${name}`; if (found.has(key)) return found.get(key)
    found.set(key, null)
    const source = text(file), with_ = [...source.matchAll(/^import ['"](\.[^'"]+\.css)['"]/gm)].map((one) => resolve(dirname(file), one[1]))
    const go = () => {
      for (const [, , names, spec] of source.matchAll(FROM)) for (const one of listed(names)) if (one.as === name) { const to = where(spec, file); return to ? passed(origin(to, one.name) ?? { file: to, name: one.name, css: [] }) : { file, name, css: [] } }
      if (new RegExp(`^export (?:declare )?(?:default )?(?:async )?(?:abstract )?(?:function\\*?|const|let|class|enum|interface|type|namespace) ${name}\\b`, 'm').test(source)) return { file, name, css: [] }
      const all = new RegExp(`^export \\* as ${name} from ['"]([^'"]+)['"]`, 'm').exec(source), whole = all && where(all[1], file); if (whole) return { file: whole, name: '*', css: [] }
      for (const [, names] of source.matchAll(/^export (?:type )?\{([^}]*)\}(?! from)/gm)) for (const one of listed(names)) if (one.as === name) { const got = brought(source, one.name), to = got && where(got.spec, file); return to ? passed(origin(to, got.name) ?? { file: to, name: got.name, css: [] }) : { file, name, css: [] } }
      for (const [, spec] of source.matchAll(ALL)) { const to = where(spec, file), hit = to && origin(to, name); if (hit) return passed(hit) }
      // `export const a = 1, b = 2`
      return new RegExp(`^export (?:const|let) [^\\n]*[,{]\\s*${name}\\b`, 'm').test(source) ? { file, name, css: [] } : null
    }
    const passed = (hit) => ({ ...hit, css: [...with_, ...hit.css] }), out = go()
    found.set(key, out); return out
  }
  const isDoor = (file) => /^export (\*|(type )?\{[^}]*\}) from/m.test(text(file))
  return { KIT, at, UI, BOS, ICONS, text, where, origin, isDoor }
}

const own = doorsAt(resolve(dirname(fileURLToPath(import.meta.url)), '../..'))
export const { KIT, at, UI, BOS, ICONS, text, where, origin, isDoor } = own
