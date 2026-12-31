// The page shoot.mjs opens: one part of the shelf, in the kit's colours. `build` first, so six hundred pages are quick to walk.
import { join } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import blocks from '../../../bos/vite.mjs'
import shelf from '../../vite.mjs'

export const OUT = join(import.meta.dirname, '../../node_modules/.cache/gallery')
export default {
  root: import.meta.dirname, logLevel: 'error', plugins: [tailwindcss(), blocks({ icons: 'first' }), shelf()],
  build: { outDir: OUT, emptyOutDir: true, minify: false, reportCompressedSize: false, chunkSizeWarningLimit: 9999 },
}
