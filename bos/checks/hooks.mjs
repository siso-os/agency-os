// The app's own names, known to `node --test` as its build knows them: `@siso-blocks/*` by tsconfig.json's paths, `.tsx` made into JavaScript by
// the same compiler vite uses (rolldown), and a stylesheet as nothing. Loaded with `node --import ./blocks/bos/checks/hooks.mjs --test <files>`.
import { existsSync, readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const APP = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const paths = (() => { try { return JSON.parse(readFileSync(join(APP, 'tsconfig.json'), 'utf8')).compilerOptions.paths ?? {} } catch { return {} } })()
/** rolldown comes with vite in every app. Without it a `.tsx` file is read for its names only, each a function that draws nothing. */
const compile = await import('rolldown/utils').then((one) => one.transformSync ?? one.transform).catch(() => import('rolldown/experimental').then((one) => one.transformSync).catch(() => undefined))

registerHooks({
  resolve(name, context, next) {
    const at = paths[name]?.[0]
    if (at) return { url: pathToFileURL(join(APP, at)).href, shortCircuit: true }
    if (/\.(css|svg|png|jpe?g|webp|woff2?)(\?.*)?$/.test(name)) return { url: `data:text/javascript,export default ${JSON.stringify(name)}`, shortCircuit: true }
    try { return next(name, context) } catch (error) {
      // The build reads `./chart` as `./chart.tsx` or `./chart/index.ts`, as a bundler does.
      if (error?.code !== 'ERR_MODULE_NOT_FOUND' || !/^\.{1,2}\//.test(name) || !context.parentURL?.startsWith('file:')) throw error
      const base = resolve(dirname(fileURLToPath(context.parentURL)), name), found = ['.ts', '.tsx', '.js', '/index.ts', '/index.tsx', '/index.js'].map((end) => base + end).find((one) => existsSync(one))
      if (!found) throw error
      return { url: pathToFileURL(found).href, shortCircuit: true }
    }
  },
  load(url, context, next) {
    if (!url.startsWith('file://') || !/\.tsx$/.test(url)) return next(url, context)
    const file = fileURLToPath(url), source = readFileSync(file, 'utf8')
    if (compile) {
      const { code, errors } = compile(file, source, { lang: 'tsx', jsx: { runtime: 'automatic' } })
      if (!errors?.length) return { format: 'module', source: code, shortCircuit: true }
    }
    const names = new Set([...source.matchAll(/\bexport\s+(?:async\s+)?(?:function|const|let|class)\s+([A-Za-z_$][\w$]*)/g)].map((one) => one[1]))
    return { format: 'module', source: [...names].map((one) => `export const ${one} = () => null`).concat('export default () => null').join('\n'), shortCircuit: true }
  },
})

/** A file of this app, as `import()` takes it. */
export const app = (path) => pathToFileURL(join(APP, path)).href
export const has = (path) => existsSync(join(APP, path))
