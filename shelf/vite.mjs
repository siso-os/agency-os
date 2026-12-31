// The shelf for a Vite page that draws it: `virtual:shelf` hands out the catalogue and load(id), one file fetched for each part;
// `virtual:shelf-count` is only how many there are.
// An app does not need this: it takes one part with bos/bin/parts.mjs and imports the file.
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const HERE = import.meta.dirname, HEIGHTS = join(HERE, 'intake/heights.json'), ID = '\0shelf', COUNT = '\0shelf-count'
export const rows = () => JSON.parse(readFileSync(join(HERE, 'catalogue.json'), 'utf8'))
export default function shelf() {
  return {
    name: 'shelf',
    // One React for all, but every other package as the shelf has it: the kit's copy is older than some of these expect.
    configResolved(config) { for (const one of [config, ...Object.values(config.environments ?? {})]) one.resolve?.dedupe?.splice(0, Infinity, 'react', 'react-dom') },
    resolveId: (id) => (id === 'virtual:shelf' ? ID : id === 'virtual:shelf-count' ? COUNT : null),
    load(id) {
      if (id === COUNT) return `export default ${rows().length}`
      if (id !== ID) return null
      const all = rows(), tall = existsSync(HEIGHTS) ? JSON.parse(readFileSync(HEIGHTS, 'utf8')) : {}, files = [...new Set(all.map((row) => row.entry))]
      return `const files = {${files.map((file) => `${JSON.stringify(file)}: () => import(${JSON.stringify(join(HERE, 'vendor', file))})`).join(',\n')}}
export const rows = ${JSON.stringify(all.map(({ files: own, ...row }) => ({ ...row, count: own.length, tall: tall[row.id] })))}
export const load = async (id) => { const row = rows.find((one) => one.id === id); if (!row) throw new Error('no such part'); const Part = (await files[row.entry]())[row.draws]; if (!Part) throw new Error(row.draws + ' is not in ' + row.entry); return { default: Part } }`
    },
  }
}
