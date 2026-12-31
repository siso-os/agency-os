// Puts a script and what it uses of the app in one file that plain node runs: node workspace-moving-business.bundle.mjs <script.ts> <out.mjs>
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { rolldown } from 'rolldown'

const [from, to] = process.argv.slice(2).map((one) => resolve(one)), RAW = '\0raw:'
const raw = {
  name: 'raw',
  // In one file, a module that waits while it loads can end up waiting for itself. So the foundation is there from the start, from where it lies here.
  // What is measured is the app itself, built as always; this file only asks.
  transform(code, id) {
    if (!id.endsWith('/server/foundation.ts')) return
    const there = /`((?:\.\.\/)+packages)\//.exec(code)
    if (!there) throw new Error('foundation.ts asks for its packages another way now: say here where they are')
    const now = code.replace("await load('foundation').catch(() => undefined)", 'loaded').replace("await load('reserve')", 'loaded')
    if (/await load/.test(now) || !now.includes('installed = loaded')) throw new Error('foundation.ts loads in another way now')
    return `import * as loaded from ${JSON.stringify(resolve(dirname(id), there[1], 'foundation.js'))}\n${now}`
  },
  resolveId(asked, by) { if (asked.endsWith('?inline')) return asked; if (asked.endsWith('?raw')) { const path = asked.slice(0, -4); return RAW + (path.startsWith('.') ? resolve(dirname(by), path) : createRequire(by).resolve(path)) } },
  load(id) { if (id.endsWith("?inline")) return { code: `export default ""`, moduleType: "js" }; if (id.startsWith(RAW)) return { code: `export default ${JSON.stringify(readFileSync(id.slice(RAW.length), 'utf8'))}`, moduleType: 'js' }; if (/\.(css|svg|png|jpg|webp|woff2|ttf)(\?.*)?$/.test(id)) return { code: 'export default ""', moduleType: 'js' } },
}
const all = await rolldown({ input: from, platform: 'node', plugins: [raw], logLevel: 'silent' })
await all.write({ file: to, format: 'esm', codeSplitting: false }); await all.close()
