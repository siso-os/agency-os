// One set of screen parts (../src/parts). The desk (../src/desk) began as a copy of them; a fix then landed in one copy
// and not the other. A desk file is a door to the part, or holds what only the desk has: never most of a second copy.
import { readdirSync, readFileSync } from 'node:fs'
import { basename, dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const SRC = resolve(dirname(fileURLToPath(import.meta.url)), '../src'), DESK = join(SRC, 'desk')
const under = (folder: string): string[] => readdirSync(folder, { withFileTypes: true }).flatMap((one) => (one.isDirectory() ? under(join(folder, one.name)) : [join(folder, one.name)]))
/** The lines that say something: no comments, no blank lines, and a class renamed to the desk's is still the same line. */
const said = (file: string) => readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\b(dk|da)-/g, 'ds-').split('\n').map((line) => line.trim()).filter((line) => line && !line.startsWith('//'))
function share(of: string, other: string) {
  const left = new Map<string, number>()
  for (const line of said(other)) left.set(line, (left.get(line) ?? 0) + 1)
  const lines = said(of)
  let same = 0
  for (const line of lines) if (left.get(line)) { left.set(line, left.get(line)! - 1); same++ }
  return lines.length ? same / lines.length : 0
}

describe('the desk keeps no second copy of a part', () => {
  it('no file of the desk is more than half the same as a file of its name outside it', () => {
    const rest = under(SRC).filter((file) => !file.startsWith(DESK + '/') && /\.(tsx?|css)$/.test(file))
    const twins = under(DESK).filter((file) => /\.(tsx?|css)$/.test(file)).flatMap((file) => rest.filter((other) => basename(other) === basename(file) && share(file, other) > 0.5)
      .map((other) => `${relative(SRC, file)} is ${Math.round(share(file, other) * 100)}% ${relative(SRC, other)}: make it a door to that file`))
    expect(twins).toEqual([])
  })
})
