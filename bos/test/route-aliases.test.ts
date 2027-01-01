import { describe, expect, it } from 'vitest'
import { resolveRouteAlias } from '../workspace/src/base/words.ts'

describe('route aliases', () => {
  it('maps today, evening and reports while preserving subpaths', () => {
    expect(resolveRouteAlias(['today'])).toEqual(['home'])
    expect(resolveRouteAlias(['evening'])).toEqual(['orders', 'live'])
    expect(resolveRouteAlias(['evening', 'abc'])).toEqual(['orders', 'live', 'abc'])
    expect(resolveRouteAlias(['reports'])).toEqual(['numbers'])
    expect(resolveRouteAlias(['reports', 'board'])).toEqual(['numbers', 'board'])
  })

  it('leaves canonical and unknown routes alone', () => {
    expect(resolveRouteAlias(['home'])).toBeNull()
    expect(resolveRouteAlias(['orders'])).toBeNull()
    expect(resolveRouteAlias(['unknown-page'])).toBeNull()
    expect(resolveRouteAlias([])).toBeNull()
  })
})
