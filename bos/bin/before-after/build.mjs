// One build per process so the bundler is gone before the browser starts.
import { resolve } from 'node:path'
import { build } from 'vite'

const [outDir, kind] = process.argv.slice(2), kit = kind === 'kit'
const root = resolve(kit ? 'showroom' : '.')
await build({
  root, logLevel: 'error',
  // The same sample as a distributed copy of the kit, without the optional remote photo libraries.
  define: kit ? { SHOP_PICTURES: '""', AGENCY_MEDIA: '""' } : {},
  build: { outDir, reportCompressedSize: false, rollupOptions: { input: resolve(root, kit ? 'workspace.html' : 'index.html') } },
})
