#!/usr/bin/env node
// origin: siso build. The stylesheet of the shop on the web, made once here and sent out as plain CSS: a business that stands on its own
// needs no plugin for it. `node bos/bin/shop-sheet.mjs` writes it, `--check` says whether it is the newest.
import { readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const SHOP = resolve(dirname(fileURLToPath(import.meta.url)), '../workspace/src/shop')
export const SHEET = resolve(SHOP, 'sheet.css')
/** Out of `shop.css` and every class the pages of the shop name. */
export async function makeSheet() {
  const [{ build }, { default: tailwind }] = await Promise.all([import('vite'), import('@tailwindcss/vite')])
  const { output } = await build({ root: SHOP, configFile: false, logLevel: 'silent', plugins: [tailwind()], build: { write: false, minify: false, cssMinify: 'lightningcss', rollupOptions: { input: resolve(SHOP, 'shop.css') } } })
  const made = output.find((one) => one.type === 'asset' && one.fileName.endsWith('.css'))
  if (!made) throw new Error('No stylesheet came out of shop.css')
  return `/* Made by bos/bin/shop-sheet.mjs out of shop.css and the pages in ui/. Change those, not this. */\n${String(made.source).trim()}\n`
}
if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const made = await makeSheet(), had = (() => { try { return readFileSync(SHEET, 'utf8') } catch { return '' } })()
  if (process.argv.includes('--check')) { if (made !== had) { console.error('sheet.css is old: node bos/bin/shop-sheet.mjs'); process.exit(1) } console.log('sheet.css is the newest') }
  else { writeFileSync(SHEET, made); console.log(`sheet.css: ${Math.round(made.length / 1024)} KB`) }
}
