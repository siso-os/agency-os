// origin: siso build. The squares of a code as markup, for a page of ours and for one the server draws. `--dots` says how many go across, so whoever
// lays it out can give each a whole number of pixels: between broken ones stand hair lines, and a camera trips over them.
import { code, codePath } from '../doors/qr.ts'

export function drawQr(text: string): string {
  const grid = code(text), n = grid.length + 8
  return `<svg style="--dots:${n}" viewBox="0 0 ${n} ${n}" shape-rendering="crispEdges" aria-hidden="true"><rect width="${n}" height="${n}" fill="#fff"/><path d="${codePath(grid)}" fill="#000"/></svg>`
}
