// A page of the business that a customer opens carries its script as text. It must run whatever built the server.
import { expect, test } from 'vitest'
import { spoken } from '../workspace/src/base/spoken.ts'

const run = (text: string) => new Function(`return ${text}`)()

test('a function written out runs in a page of its own', () => {
  expect(run(`${spoken((a: number, b: number) => a + b)}(2,3)`)).toBe(5)
})

test('and so it does after a builder that names every inner function through its own helper', () => {
  const built = run('(from) => { const next = __name((it) => it + 1, "next"); return next(from) }')
  expect(() => run(`(${built.toString()})(1)`)).toThrow('__name')
  expect(run(`${spoken(built)}(1)`)).toBe(2)
})
