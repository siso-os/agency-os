// origin: siso build. The pages a workspace has, read from its source without running it: the rows of `all.tsx`, and each module that brings its own row in a folder
// (`pages.tsx` names them). The installer, the list of parts and the tests ask here, so a module that moves into its folder is never lost to one of them.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'

const LABEL = /\blabel:\s*t\('([^']+)', '([^']+)'\)/, PAGE = /\bpage:\s*late\(\(\)\s*=>\s*import\('\.\/([^']+)'\)/
/** @param {string} src the workspace's source folder  @returns {{ id: string, en: string, vi: string, file: string, aside: boolean }[]} in the order of the menu; `file` counts from `src` */
export function placesIn(src) {
  const read = (file) => readFileSync(join(src, file), 'utf8'), found = existsSync(join(src, 'pages.tsx')) ? [...read('pages.tsx').matchAll(/from '\.\/([^']+)'/g)] : []
  const own = found.flatMap(([, file]) => {
    const row = read(file), id = /\bid:\s*'([\w-]+)'/.exec(row)?.[1], label = LABEL.exec(row), page = PAGE.exec(row)?.[1]
    if (!id || !label || !page) throw new Error(`${file}: a module's row needs an id, a label in both languages and a page`)
    return [{ id, en: label[1], vi: label[2], file: join(dirname(file), page), aside: /\baside: true\b/.test(row) }]
  })
  const out = []
  for (const line of read('all.tsx').split('\n')) {
    if (line.includes('Object.values(GATHERED_PAGE_MAP)')) { out.push(...own); continue }
    const row = /^ {2}\{ id: '([\w-]+)', /.exec(line), label = row && LABEL.exec(line), page = /import\('\.\/([^']+)'\)/.exec(line)
    if (row && label && page) out.push({ id: row[1], en: label[1], vi: label[2], file: page[1], aside: line.includes('aside: true') })
  }
  return out
}
