// @vitest-environment jsdom
import { expect, test } from 'vitest'
import { numberAt } from '@siso-blocks/bos/ui'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Held } from '../workspace/src/base/model.ts'
import { answerTo } from '../workspace/src/numbers/facts.ts'
import { salesAsk, salesSeries } from '../workspace/src/numbers/sales-band.tsx'
import { shop } from '../workspace/src/sample/shop/open.ts'

test('the sales band shows exactly the filtered channel report in minor units over a month and a year', async () => {
  const now = Date.parse('2026-12-30T09:00Z')
  const box = new Box(memorySource(), await shop({ now, house: { lang: 'en', currency: 'USD' } }) as Held)
  for (const days of [30, 365]) {
    const answer = answerTo(box, salesAsk({ days }), now)!
    const series = salesSeries(answer)!
    expect(series.weekly).toBe(days === 365)
    expect(series.parts.reduce((sum, p) => sum + p.all.value, 0)).toBe(Math.round(answer.all! * answer.unit.scale))
    for (const part of answer.dots) {
      const bucket = numberAt(series, { part: part.key })
      expect(bucket.value).toBe(Math.round(part.value! * answer.unit.scale))
      expect(bucket.rows.map(row => row.on.id).sort()).toEqual(part.facts.map(row => row.on.id).sort())
    }
  }
})
