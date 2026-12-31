import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, test } from 'vitest'

// The build turns `animation: 340ms ease both` into `animation: none`, for it names no move. Where the name is set by another rule nothing
// moved in any built app, while it did in the workshop: from 24 to 30 December no page slid on a phone. Such a rule says each part by itself.
const PLAIN = /^(?:-?[\d.]+m?s|-?[\d.]+|linear|ease(?:-in)?(?:-out)?|step-(?:start|end)|infinite|normal|(?:alternate-)?reverse|alternate|forwards|backwards|both|running|paused|(?:cubic-bezier|steps|linear|calc)\(.*\))$/
/** Cut at `sep`, but never inside brackets. */
const cut = (text: string, sep: RegExp) => { const out = ['']; let deep = 0; for (const c of text) { deep += Number(c === '(') - Number(c === ')'); if (!deep && sep.test(c)) out.push(''); else out[out.length - 1] += c } return out.map((one) => one.trim()).filter(Boolean) }
const nameless = (css: string) => [...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/(?:^|[{;\s])animation\s*:\s*([^;}]+)/g)].map(([, value]) => value!.trim()).filter((value) => cut(value, /,/).some((one) => cut(one, /\s/).every((word) => PLAIN.test(word))))

test('knows a move without a name', () => {
  expect(nameless('a { animation: 340ms cubic-bezier(.3, .7, .2, 1) both; }')).toHaveLength(1)
  expect(nameless('a { animation: ws-up 340ms ease both, 2s linear; }')).toHaveLength(1)
  expect(nameless('a { animation: ws-up 340ms cubic-bezier(.3, .7, .2, 1) both; } b { animation: none } c { animation-duration: 340ms }')).toEqual([])
})
test('every move the workspace makes is still there after the build', () => {
  const bos = join(import.meta.dirname, '..')
  expect(readdirSync(bos, { recursive: true, encoding: 'utf8' }).filter((file) => file.endsWith('.css') && !file.includes('node_modules')).flatMap((file) => nameless(readFileSync(join(bos, file), 'utf8')).map((rule) => `${file}: ${rule}`))).toEqual([])
})
