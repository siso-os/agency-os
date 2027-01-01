// Everything a Vite app needs to use the kit from source, in one plugin:
//   import tailwindcss from '@tailwindcss/vite'
//   import blocks from './blocks/bos/vite.mjs'
//   export default { plugins: [tailwindcss(), blocks()] }
// It points the kit's packages at the folders beside this file, resolves their packages from the app (one React, one copy of
// each), draws the kit's own icons with our set, and keeps light-dark() as written so a dark side nav can sit on a light page.
import { execFileSync } from 'node:child_process'
import { createReadStream, existsSync, readFileSync, readdirSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const BASE = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const at = (path) => resolve(BASE, path)
const read = (folder) => JSON.parse(readFileSync(at(`${folder}/package.json`), 'utf8'))
/** The kit's packages every made app is laid with: its parts, its screens, the ways to services outside, and the loop an agent works in. */
export const PACKAGES = ['ui', 'bos', 'connect', 'loop']
// Their names are read, never written here: a partner's copy carries its own.
const UI = read('ui').name, BOS = read('bos').name
const needs = (folder) => Object.keys(read(folder).dependencies ?? {}).filter((name) => !PACKAGES.some((one) => read(one).name === name))
const plain = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** What a package of the kit hands out, as its own package.json says it, each pointed at the file beside this one. `?raw` and the like stay. */
const parts = (folder, name) => Object.entries(read(folder).exports).map(([part, file]) => {
  const asked = plain(name + part.slice(1)), to = at(join(folder, file))
  return part.endsWith('*') ? { find: new RegExp(`^${asked.slice(0, -2)}(.+)$`), replacement: `${to.slice(0, -1)}$1` } : { find: new RegExp(`^${asked}(\\?.*)?$`), replacement: `${to}$1` }
})

/** The file a name of the kit stands for (`<the kit>/connect` is connect/src/index.ts); nothing for any other name, or one its package does not give out. */
export function stands(name) {
  const folder = PACKAGES.find((one) => name === read(one).name || name.startsWith(`${read(one).name}/`)), file = folder && read(folder).exports[`.${name.slice(read(folder).name.length)}`]
  return file ? at(join(folder, file)) : undefined
}

/** The cascade's order: a page written by hand puts it in a <style> before any stylesheet. */
export const ORDER = /@layer [^;{]+;/.exec(readFileSync(at('ui/css/layers.css'), 'utf8'))[0]

/** The npm packages an app must have for the kit to build. */
export const NEEDS = [...new Set(PACKAGES.flatMap(needs))].sort()
/** The oldest browsers that draw light-dark() themselves. */
export const CSS_TARGET = ['chrome123', 'safari17.5', 'firefox120']
/** The file a page starts with: the page itself, or what it names. */
const starts = (info) => !info || info.isEntry || info.importers.some((one) => one.endsWith('.html'))

/** Every name in our set, first names and second ones. */
export const drawn = () => {
  const folder = at('bos/src/icons'), files = [...readFileSync(`${folder}/index.ts`, 'utf8').matchAll(/export \* from '(.+?)'/g)].map((one) => readFileSync(resolve(folder, one[1]), 'utf8'))
  return [...new Set(files.flatMap((text) => [...[...text.matchAll(/^export const (\w+)/gm)].map((one) => one[1]), ...[...text.matchAll(/^export \{([^}]+)\}/gm)].flatMap((one) => one[1].split(',').map((name) => name.trim().split(' as ').at(-1)).filter(Boolean))]))]
}
const FIRST = '\0our-icons-first', ICON_FILES = at('bos/src/icons') + sep
const kebab = (name) => name.replace(/([a-z])([A-Z0-9])|([A-Z])([A-Z][a-z])|([0-9])([A-Z])/g, (_, a, b, c, d, e, f) => `${a ?? c ?? e}-${b ?? d ?? f}`).toLowerCase()
/** Stamps `data-icon="<slug>"` on each icon export from its own name, keeping the PURE marker so unused icons drop out. */
export const namedIcons = (code) => {
  if (!/^export const \w+ = \/\* @__PURE__ \*\/ (?:draw|thing)\(/m.test(code)) return code
  const withNamed = code.replace(/^import \{([^}]+)\} from '\.\/draw\.tsx'/m, (all, names) => (/\bnamed\b/.test(names) ? all : `import { ${names.trim()}, named } from './draw.tsx'`))
  return withNamed.replace(/^(export const (\w+) = )(\/\* @__PURE__ \*\/ (?:draw|thing)\(.+)$/gm, (_, head, name, call) => `${head}/* @__PURE__ */ named('${kebab(name)}', ${call})`)
}

/* An index file that hands out every part makes one download of them all: whatever any page uses lands in the first file the
   browser fetches. So `import { WorkQueue } from '<the kit>'` is pointed at the file WorkQueue is written in, and each page of an
   app then brings only what it draws. A name the index does not have (a type) is left as it was. */
const DOORS = { [UI]: at('ui/src/index.ts'), [BOS]: at('bos/src/index.ts'), [`${BOS}/ui`]: at('bos/src/ui/index.ts'), [`${BOS}/desk`]: at('bos/src/desk/index.ts') }, opened = new Map()
/** What a file hands out: each name, the file it is written in, and its name there (`*` is all of that file). */
export function handsOut(file) {
  if (opened.has(file)) return opened.get(file)
  const out = new Map()
  opened.set(file, out)
  const text = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), to = (from) => DOORS[from] ?? resolve(dirname(file), from)
  for (const [, names, from] of text.matchAll(/^export \{([^}]*)\}(?: from ['"]([^'"]+)['"])?/gm)) for (const one of names.split(',').map((name) => name.trim())) {
    if (!one || one.startsWith('type ')) continue
    const [name, as = name] = one.split(/\s+as\s+/)
    out.set(as, from ? (handsOut(to(from)).get(name) ?? { file: to(from), name }) : { file, name: as })
  }
  for (const [, name] of text.matchAll(/^export (?:async )?(?:function\*?|const|let|class|enum) (\w+)/gm)) out.set(name, { file, name })
  for (const [, as, from] of text.matchAll(/^export \* as (\w+) from ['"]([^'"]+)['"]/gm)) out.set(as, { file: to(from), name: '*' })
  for (const [, from] of text.matchAll(/^export \* from ['"]([^'"]+)['"]/gm)) for (const [name, where] of handsOut(to(from))) if (!out.has(name)) out.set(name, where)
  return out
}
/** On a server a picture, film or paper beside the code has the address the page finds it at, and not the one it has on that machine's disk. */
export const addressed = (code) => { const lines = [], out = code.replace(/new URL\((['"])(\.{1,2}\/[^'"]+\.(?:webp|avif|png|jpe?g|gif|svg|mp3|mp4|webm|pdf))\1, import\.meta\.url\)\.href/g, (_, quote, file) => { lines.push(`import __at${lines.length} from ${JSON.stringify(file)};`); return `__at${lines.length - 1}` }); return lines.join('') + out }
/** The style sheets a door brings along by itself, for whatever is taken from it. */
const dressOf = (file) => [...readFileSync(file, 'utf8').matchAll(/^import ['"](\.[^'"]+\.css)['"]/gm)].map(([, css]) => `import ${JSON.stringify(resolve(dirname(file), css))}`)
const FROM_A_DOOR = new RegExp(`^import \\{([^}]*)\\} from (['"])(${Object.keys(DOORS).map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\2;?`, 'gm')
/** The same imports, each from the file that has it. Lines stay where they were, so an error still names the right one. */
export const direct = (code) => code.replace(FROM_A_DOOR, (all, names, _, from) => {
  if (/\/[/*]/.test(names)) return all
  const door = handsOut(DOORS[from]), left = [], lines = dressOf(DOORS[from])
  for (const one of names.split(',').map((name) => name.trim()).filter(Boolean)) {
    const [name, as = name] = one.split(/\s+as\s+/), where = one.startsWith('type ') ? undefined : door.get(name)
    if (!where) left.push(one)
    else lines.push(where.name === '*' ? `import * as ${as} from ${JSON.stringify(where.file)}` : `import { ${where.name === as ? as : `${where.name} as ${as}`} } from ${JSON.stringify(where.file)}`)
  }
  if (left.length) lines.push(`import { ${left.join(', ')} } from ${JSON.stringify(from)}`)
  return lines.join('; ') + '\n'.repeat(all.split('\n').length - 1)
})

/** The parts take the released kit through a file of theirs that hands all of it on. That is the same door: what a part names there is asked of the kit. */
const PARTS = [at('bos/src/parts') + sep, at('bos/src/desk/parts') + sep]
export const through = (code, id) => (PARTS.some((folder) => id.startsWith(folder)) ? code.replace(/ from (['"])\.\/kit\.ts\1/g, (_, quote) => ` from ${quote}${UI}${quote}`) : code)

/** `import './their-tokens.css?inside'`: what another app's stylesheet says of the whole page is said of its own page only (src/own/room.tsx),
 *  and its night is the house's night, not the machine's. */
export const inside = (css) => [...new Set([...css.matchAll(/@font-face\s*\{[^}]*?font-family:\s*(['"]?)([^;'"]+)\1/g)].map((one) => one[2].trim()))].reduce((all, face) => all.replace(new RegExp(`(['"]?)${plain(face)}\\1(?=\\s*[;,}])`, 'g'), `"own ${face}"`), css).replace(/@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*:root(?![\w[:])/g, "@media all { :root[data-mode='dark'] [data-own-page]").replace(/(^|[\s,{}])(?::root|html|body)(?=\s*[,{])/gm, '$1[data-own-page]')

/* The whiteboard's engine asks another site for its letters unless the app has them. They are served, and built in, from the
   package itself under <base>board-fonts/, which boards/fonts.ts points it at. Its panels wear our letters, so theirs stay out. */
const LETTERS = 'board-fonts/fonts/', ENGINE = /^(.*[\\/]@excalidraw[\\/]excalidraw[\\/]dist[\\/])(?:prod|dev)[\\/]/
const letters = (folder) => readdirSync(folder, { withFileTypes: true }).filter((one) => one.isDirectory() && one.name !== 'Assistant').flatMap(({ name }) => readdirSync(join(folder, name)).filter((file) => file.endsWith('.woff2')).map((file) => `${name}/${file}`))

/** What stands on a page until the workspace is drawn: `<div id="root" data-wait></div>`. Shapes and no words, and only after a quarter of a second, so a quick start
 *  shows none of it. It has the frame the workspace opens with, or the page would jump: dark round the sheet, `data-wait="pale"`, or `data-wait="side"` with the places down the left. */
const bars = (widths) => widths.map((w) => `<u style="--w:${w}%"></u>`).join('')
const WAIT = `<style>#root>i{--f:light-dark(oklch(.19 .04 262),oklch(.3 .043 262));--l:oklch(1 0 0/.16);position:fixed;inset:0;display:grid;grid-template-rows:46px 1fr 9px;padding:0 9px;color-scheme:light dark;background:var(--f);opacity:0;animation:wait .2s .25s forwards}#root>i>b{display:flex;align-items:center;gap:26px;padding:0 9px}#root>i>b+b{display:grid;align-content:start;gap:28px;padding:64px 50px;border-radius:18px;background:light-dark(#fff,#17191c);overflow:hidden}#root>i u{display:block;height:15px;width:var(--w,60%);border-radius:7px;background:light-dark(#ededf1,#24262a)}#root>i>b:first-child u{height:13px;width:calc(var(--w)*1.3);max-width:88px;background:var(--l)}#root[data-wait=pale]>i{--f:light-dark(#ececf0,#26282c);--l:light-dark(#dcdce2,#3a3d42)}#root[data-wait=side]>i{--f:Canvas;--l:light-dark(#ededf1,#24262a);grid-template:1fr/232px 1fr;padding:0}#root[data-wait=side]>i>b:first-child{display:grid;align-content:start;gap:16px;padding:18px;border-right:1px solid light-dark(#e6e6ea,#26282c)}#root[data-wait=side]>i>b:first-child u{height:15px;width:var(--w);max-width:none}#root[data-wait=side]>i>b+b{border-radius:0;background:none}@keyframes wait{to{opacity:1}}@media(max-width:767px){#root>i{grid-template-rows:52px 1fr 58px}#root>i>b:first-child u:nth-child(n+2){display:none}#root>i>b+b{padding:52px 18px}#root[data-wait=side]>i{grid-template:1fr/1fr}#root[data-wait=side]>i>b:first-child{display:none}}</style><i aria-hidden="true"><b>${bars([62, 46, 40, 55, 38, 58, 50, 64, 44, 56])}</b><b><u style="height:64px;--w:min(420px,78%)"></u><u style="--w:min(200px,50%)"></u>${'<u style="height:40px;--w:100%"></u>'.repeat(6)}</b></i>`
/** Puts it there. */
export const waiting = (html) => html.replace(/(<div id="root" data-wait(?:="\w*")?>)(<\/div>)/, (_, open, close) => open + WAIT + close)
/** What a build is made of, for `/health?version=1` (server/front.ts): the commit of the app, whether files had changed since, and its kit. A container has no Git: `APP_COMMIT` says it there. */
export function builtFrom(root, env = process.env) {
  const git = (...asked) => { try { return execFileSync('git', ['-C', root, ...asked], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() } catch { return '' } }
  const lock = existsSync(join(root, '.os-kit.json')) ? JSON.parse(readFileSync(join(root, '.os-kit.json'), 'utf8')) : {}, commit = env.APP_COMMIT || git('rev-parse', 'HEAD') || null
  return { commit, changed: !env.APP_COMMIT && !!commit && !!git('status', '--porcelain', '--', '.'), kit: Object.keys(lock.open ?? {}).length ? 'partial' : lock.kit ?? null }
}
/** @param {{ icons?: 'kit' | 'first' | 'everywhere' | 'lucide' }} [options] `kit`: the kit's own screens use our icons. `first`: the
 *  app's imports of lucide-react do too, and a name we have not drawn is lucide's. `everywhere`: the same, but such a name fails
 *  the build. `lucide`: leave lucide alone. */
export default function blocks({ icons = 'kit' } = {}) {
  let root = process.cwd()
  return {
    name: 'business-os-kit', enforce: 'pre',
    config(config) {
      root = resolve(config.root ?? process.cwd())
      return {
        ...(config.build?.ssr ? { define: { __APP_BUILD__: JSON.stringify(builtFrom(root)) } } : {}),
        resolve: {
          alias: PACKAGES.flatMap((folder) => parts(folder, read(folder).name)),
          // Inside the app, npm has already given each package the version it asked for; only a kit kept outside it needs telling.
          dedupe: ['react', 'react-dom', 'tailwindcss', ...(BASE.startsWith(root + sep) ? [] : NEEDS)],
        },
        build: {
          cssTarget: config.build?.cssTarget ?? CSS_TARGET,
          rolldownOptions: {
            onLog: (level, log, handle) => { if (log.code !== 'MODULE_LEVEL_DIRECTIVE' && log.code !== 'EVAL') handle(level, log) },
            // What the first page needs comes in one file. Every page that is fetched later shares some of it, and by itself the build makes a small
            // file of each such share: dozens of them, all asked for at once, and packed worse than one. An app that says how it is cut keeps its way.
            // The file that starts it all stays out: it may wait for a later page, and that page must not wait for it.
            ...(config.build?.ssr || (config.build?.rolldownOptions ?? config.build?.rollupOptions)?.output ? {} : { output: { codeSplitting: { groups: [
              { name: (id, build) => (starts(build.getModuleInfo(id)) ? null : 'first'), tags: ['$initial'], priority: 2 },
              // The home page draws a great many small parts that other pages draw too, one file each. Those a dozen places share come in one file.
              // Our scripts only: styles, and libraries that come as .mjs, put together cost more bytes than the files they save.
              { name: 'shared', test: /\.[jt]sx?$/, minShareCount: 12, priority: 1 },
            ] } } }),
          },
        },
      }
    },
    configureServer(server) {
      let folder = ''
      try { folder = join(dirname(createRequire(join(root, 'index.js')).resolve('@excalidraw/excalidraw')), 'fonts') } catch { return }
      server.middlewares.use((ask, answer, next) => {
        const path = decodeURIComponent((ask.url ?? '').split('?')[0]), from = path.indexOf(LETTERS), name = path.slice(from + LETTERS.length)
        if (from < 0 || !/^\w+\/[\w-]+\.woff2$/.test(name) || !existsSync(join(folder, name))) return next()
        answer.setHeader('content-type', 'font/woff2'); createReadStream(join(folder, name)).pipe(answer)
      })
    },
    generateBundle() {
      for (const id of this.getModuleIds()) {
        const found = ENGINE.exec(id)
        if (!found) continue
        const folder = join(found[1], 'prod/fonts')
        for (const name of letters(folder)) this.emitFile({ type: 'asset', fileName: LETTERS + name, source: readFileSync(join(folder, name)) })
        return
      }
    },
    // The cascade's order, before any stylesheet: a host may import the kit's parts before its own CSS.
    transformIndexHtml: (html) => ({ html: waiting(html), tags: [{ tag: 'style', injectTo: 'head-prepend', children: ORDER }] }),
    async resolveId(source, importer) {
      // What the letters of a paper are is a file beside the package on Node, and a build leaves that file behind. Its other half has it inside.
      if (source === '#binary-trie') { const found = await this.resolve(source, importer, { skipSelf: true }); return found && { ...found, id: found.id.replace(/\.node\.js$/, '.browser.js') } }
      if (source !== 'lucide-react' || icons === 'lucide' || !importer) return null
      const inside = [at('ui'), at('bos')].some((folder) => importer.startsWith(folder + sep)) && !importer.includes(`${sep}node_modules${sep}`) && !importer.startsWith(root + sep + 'src')
      if (icons === 'everywhere' || inside) return at('bos/src/icons/index.ts')
      return icons === 'first' && importer !== FIRST ? FIRST : null
    },
    transform(written, id, how) {
      // The drawing board asks for `unload`, which Chrome refuses and reports as an error; `pagehide` says the same and is allowed.
      if (/[\\/]@excalidraw[\\/]excalidraw[\\/]/.test(id) && /(['"])unload\1/.test(written)) return { code: written.replace(/(['"])unload\1/g, '$1pagehide$1'), map: null }
      if (/\.css\?(.*&)?inside\b/.test(id)) return { code: inside(written), map: null }
      if (id.startsWith(ICON_FILES) && /\.ts(\?|$)/.test(id) && !id.endsWith(`${sep}index.ts`)) return { code: namedIcons(written), map: null }
      const code = through(written, id)
      const own = /\.[cm]?[jt]sx?(\?|$)/.test(id) && (!id.includes(`${sep}node_modules${sep}`) || id.startsWith(root + sep)) && code.search(FROM_A_DOOR) >= 0 ? { code: direct(code), map: null } : null
      return how?.ssr && (id.startsWith(BASE + sep) || id.startsWith(root + sep + 'src')) && code.includes('import.meta.url') ? { code: addressed(own?.code ?? code), map: null } : own
    },
    // A name written out wins over the same name in `export *`, so ours stand in front and lucide fills the gaps.
    load: (id) => (id === FIRST ? `export * from 'lucide-react'\nexport { ${drawn().join(', ')} } from ${JSON.stringify(at('bos/src/icons/index.ts'))}` : null),
  }
}
