import { expect, it } from 'vitest'
import { defaults, naming, validNames } from '../workspace/src/marketing/adverts/names.ts'
import { creative, CREATIVE } from '../workspace/src/marketing/adverts/creative.ts'
import type { Campaign } from '../workspace/src/marketing/adverts/campaigns.ts'

const data = (rates: number[], formats = ['Video', 'Image', 'Carousel', 'Text']): Campaign[] => rates.map((rate,i) => ({
  id: String(i), name: formats[i % formats.length] + '_Broad_' + (i % 2 ? 'Comfort' : 'Price'), until: '2026-02-28', net: 'google',
  days: [{ day: '2026-02-28', spent: 10000, results: rate * 1000, sales: rate * 10000, orders: 1000 }],
}))
it('matches whole Unicode words and real dates, and never fills missing attributes', () => {
  const read = naming()
  expect(read('BRANDX_VIDEO_SMALL_290226_HOOK')).toEqual({ brand: null, format: 'video', audience: null, date: null, angle: 'HOOK' })
  expect(read('THANH_NEWS_NONSTICK_010125Z')).toMatchObject({ audience: null, format: null, date: null })
  expect(read('Ảnh-All-290224')).toEqual({ brand: null, format: 'image', audience: 'broad', date: '2024-02-29', angle: null })
  expect(read('')).toEqual({ brand: null, format: null, audience: null, angle: null, date: null })
})
it('uses only this workspace’s aliases, and rejects ambiguous and empty rules', () => {
  const dict = { ...defaults, brand: 'Blue=Đồ Xanh', format: 'story=Story', audience: 'local=near me' }
  expect(naming(dict)('do_xanh_story_NEAR-ME')).toMatchObject({ brand: 'Blue', format: 'story', audience: 'local' })
  expect(naming()('do_xanh_story_NEAR-ME').brand).toBeNull()
  expect(validNames(defaults)).toBe(true)
  expect(validNames({ ...dict, brand: 'a=word\nb=WOrd' })).toBe(false)
  expect(validNames({ ...dict, brand: '=unknown' })).toBe(false)
})
it('keeps a campaign as one observation even across many days, suppressing small and low-coverage groups', () => {
  const group = data([4,2,4,2,4,2,4,2], ['Video','Carousel','Image'])
  group[2]!.days = Array.from({ length: 8 }, () => group[2]!.days[0]!)
  const table = creative(group)[0]!
  expect(table.rows.find(row => row.label === 'image')).toMatchObject({ campaigns: 2, status: 'insufficient' })
  expect(creative(group.slice(0,5))).toEqual([])
  expect(creative(data([1,2,3,4,5,6,0,0,0,0,0,0,0]))).toEqual([])
  expect(creative(group).find(t => t.attribute === 'brand')?.unknown).toEqual({ count: 8, spent: 150000 })
})
it('finds no winner when campaign noise explains the difference', () => {
  const noisy = data([2.3,2.65,2.45,2.6,2.65,2.35,2.55,2.4,2.55,2.5,2.45,2.5])
  const table = creative(noisy)[0]!
  expect(table.tau2).toBe(0)
  expect(table.winner).toBeNull()
  expect(table.rows.every(row => row.adjusted === table.average && row.status === 'level')).toBe(true)
})
it('requires raw and adjusted evidence, widening ranges across all attributes and metrics', () => {
  const groups = data([4,1,4,1,4,1,4,1], ['Video','Text'])
  const first = creative(groups)[0]!
  expect(first.winner).toBe('VIDEO')
  expect(first.rows[0]!.daily).toBeGreaterThan(0)
  expect(first.rows[1]!.status).toBe('worse')
  const wider = first.rows[0]!.high! - first.rows[0]!.low!
  const only = creative(groups.map(one => ({ ...one, days: one.days.map(day => ({ ...day, results: 0 })) })))[0]!
  expect(wider).toBeGreaterThan(only.rows[0]!.high! - only.rows[0]!.low!)
  expect(creative(groups, defaults, { ...CREATIVE, share: .51 })[0]!.winner).toBeNull()
})
