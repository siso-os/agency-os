// The workspace's own code, run in plain Node with nothing installed: what a business opens with, and its server. For a check that has to
// use the real thing and cannot wait for a build. What a page needs (React, styles) is an empty stand-in, so nothing here draws.
//   node bin/lay.mjs open <ready-made>    that business with its server, open to customers, on a port of this machine, for the test of
//                                         another system. The first line it prints is where it is and a way in for its owner; `down` and
//                                         `up` on its input make it stop answering and answer again. It ends, and keeps nothing, with its input.
import { mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { createServer } from 'node:http'
import { registerHooks } from 'node:module'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { direct, stands } from '../vite.mjs'

const REACT = 'Activity Children Component Fragment PureComponent StrictMode Suspense cache cloneElement createContext createElement createRef forwardRef isValidElement lazy memo startTransition use useActionState useCallback useContext useDebugValue useDeferredValue useEffect useEffectEvent useId useImperativeHandle useInsertionEffect useLayoutEffect useMemo useOptimistic useReducer useRef useState useSyncExternalStore useTransition'
const module = (source) => ({ url: `data:text/javascript,${encodeURIComponent(source)}`, shortCircuit: true })
const STANDS_IN = [[/^react$/, `const none = () => {}; export default {}; ${REACT.split(' ').map((name) => `export const ${name} = none`).join('; ')}`], [/^@[\w-]+\/bos\/marks$/, "export const isMark = () => false, markSvg = () => ''"], [/^@[\w-]+\/(ui|bos)\b(?!\/(?:region|papercut\/cuts|pictures\/shop)$)/, 'export default {}'], [/\?(raw|inline)$/, "export default ''"],
  // What a made app opens with is its own; the kit has none.
  [/^\.\.\/first\.ts$/, 'export const first = async () => ({})']]

/** The pictures in a file's own folder, as Vite would name them: a list of them that comes back empty is a fault there, not a stand-in. */
const picturesBeside = (url) => Object.fromEntries(readdirSync(new URL('.', url)).filter((name) => name.endsWith('.webp')).map((name) => [`./${name}`, `/${name}`]))

let hooked = false
/** One file of `workspace/src`, as it is. */
export async function work(file) {
  if (!hooked) registerHooks({
    resolve: (name, from, next) => { const other = STANDS_IN.find(([shape]) => shape.test(name)); if (other) return module(other[1]); const file = stands(name); return file ? { url: pathToFileURL(file).href, shortCircuit: true } : next(name, from) },
    // A file that draws is only the names it gives.
    // The kit's own way to point an import at the one file that has it, so no part that draws comes along. A made app's own folder is empty here.
    // A sheet of looks is nothing.
    load: (url, how, next) => {
      if (/^file:.*\.css$/.test(url)) return { format: 'module', shortCircuit: true, source: '' }
      if (/^file:.*\.tsx$/.test(url)) return { format: 'module', shortCircuit: true, source: [...readFileSync(new URL(url), 'utf8').matchAll(/^export (?:async )?(?:const|function|class|let) (\w+)/gm)].map(([, name]) => `export const ${name} = () => null`).join('\n') }
      const got = next(url, how); if (!/^file:.*\.ts$/.test(url) || !got.source) return got
      const source = direct(String(got.source)); return { ...got, source: source.includes('import.meta.glob') ? `import.meta.glob ??= (shape) => (shape === './*.webp' ? ${JSON.stringify(picturesBeside(url))} : {}); ${source}` : source }
    },
  })
  hooked = true
  return import(new URL(`../workspace/src/${file}`, import.meta.url).href)
}
/** A business said as data, laid down as a new workspace: what is in it, and everything in it that does not hold. */
export async function lay(kept, { house = { name: 'Trial' }, rows = false } = {}) {
  const { withReady, KEPT } = await work('ready/open.ts'), { bare } = await work('bare.ts'), { faultsIn } = await work('server/sound.ts')
  KEPT.set('trial', kept)
  const held = await withReady(bare(house), 'trial', { rows })
  return { held, faults: faultsIn(held) }
}

async function open(name) {
  const { held } = await lay(JSON.parse(readFileSync(new URL(`../workspace/src/ready/all/${name}.json`, import.meta.url), 'utf8')), { house: { name: 'Trial', zone: 'UTC' } })
  for (const site of held.site ?? []) site.on = true
  const { serve } = await work('server/server.ts'), { sqliteKeep } = await work('server/keep.ts'), { onNode } = await work('server/start.ts')
  const data = mkdtempSync(join(tmpdir(), 'bos-open-')), os = await serve({ keep: sqliteKeep(data), first: () => held }), node = onNode((request, from) => os.fetch(request, from))
  let up = true
  const server = createServer((request, response) => (up ? node(request, response) : request.socket.destroy()))
  await new Promise((ready) => server.listen(0, '127.0.0.1', ready))
  console.log(JSON.stringify({ address: `http://127.0.0.1:${server.address().port}`, link: (await os.link()).split('/').at(-1) }))
  for await (const said of createInterface({ input: process.stdin })) { up = said !== 'down'; console.log(up ? 'up' : 'down') }
  server.close(); server.closeAllConnections(); await os.close(); rmSync(data, { recursive: true, force: true })
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  if (process.argv[2] === 'open' && process.argv[3]) await open(process.argv[3])
  else { console.error('lay: node bin/lay.mjs open <ready-made>, such as salon'); process.exitCode = 1 }
}
