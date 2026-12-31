// What one module draws on the page of another brings its own styles: the page of an order never opens Delivery, and the line about the parcel read
// "Not sent yetSwift Parcel" until somebody had been there. Asked of the source: every class of ours in the piece has a rule in a file it loads by itself.
import { readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

const SRC = join(dirname(fileURLToPath(import.meta.url)), '../workspace/src'), read = (file: string) => readFileSync(join(SRC, file), 'utf8')
/** The style files a file loads: its own, and those of the parts of the same module and of the base that it draws. */
function stylesOf(file: string, seen = new Set<string>()): string[] {
  if (seen.has(file)) return []; seen.add(file)
  return [...read(file).matchAll(/(?:from|import)\s+'(\.[^']+)'/g)].map((one) => relative(SRC, join(SRC, dirname(file), one[1]!))).flatMap((to) => (to.endsWith('.css') ? [to] : to.endsWith('.tsx') && dirname(to) === dirname(file) ? stylesOf(to, seen) : []))
}
const classesIn = (text: string) => [...new Set([...text.matchAll(/className="([^"]+)"/g)].flatMap((one) => one[1]!.split(' ')).filter((one) => one.startsWith('ws-')))]
const missing = (file: string, text = read(file)) => { const rules = stylesOf(file).map(read).join('\n'); return classesIn(text).filter((one) => !new RegExp(`\\.${one}(?![\\w-])`).test(rules)) }

it.each(['deliver/on-order.tsx', 'customers/owes.tsx'])('%s has a style for everything it draws', (file) => {
  expect(classesIn(read(file)).length).toBeGreaterThan(0); expect(missing(file)).toEqual([])
})
it.each(['deliver/parts.tsx', 'after/parts.tsx'])('%s: the state of a parcel or a repair is a dot and a word wherever it stands', (file) => {
  const state = read(file).split('\n').find((line) => /export (function|const) State\b/.test(line))!
  expect(classesIn(state)).toEqual(['ws-dlv-state']); expect(missing(file, state)).toEqual([])
})
it('the sums of a customer share their class with nobody', () => {
  expect(read('inbox/inbox.css')).not.toContain('.ws-cust-owes')
  expect(read('customers/owes.css').match(/\.ws-(?!cust-owes)[\w-]+/g)).toBeNull()
})
