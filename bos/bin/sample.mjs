import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

/** Use the shop where it has examples, the agency for its departments and the pages few businesses need. */
export function sampleOf(src) {
  const kept = new Set([...readFileSync(join(src, 'sample/shop/open.ts'), 'utf8').matchAll(/'\+([a-z-]+)'/g)].map(([, id]) => id))
  const few = (folder) => folder.endsWith('/departments') || ['kinds.ts', 'kinds-kind.ts'].map((name) => join(src, folder.replace(/^bos\/workspace\/src\//, ''), name)).some((file) => existsSync(file) && /\bfew: true\b/.test(readFileSync(file, 'utf8')))
  return ({ folder, place }) => few(folder) && !kept.has(place) ? 'as=agency' : 'shop'
}
export const routeOf = (place) => place === 'print' ? 'print/order/o853' : place
