// origin: a partner's tests, taken over and set on the box. The reports of three advert managers, read by day; what is not one, or not by day, is refused
// with the line that is wrong; and the same file twice adds nothing.
import { describe, expect, it } from 'vitest'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { sample } from '../workspace/src/sample.ts'
import { readReport, takeReport, type Refused, type Report } from '../workspace/src/marketing/adverts/file.ts'

const how = { currency: 'GBP', today: '2026-12-24' }, read = (rows: string[][], more = how) => readReport(rows, more), good = (rows: string[][], more = how) => { const got = read(rows, more); if ('wrong' in got) throw new Error(JSON.stringify(got)); return got as Report }
const META = ['Campaign name', 'Day', 'Impressions', 'Link clicks', 'Results', 'Amount spent (GBP)', 'Purchases conversion value']
const meta = [META, ['Lamps', '2026-12-01', '12,400', '310', '9', '41.20', '388.00'], ['Lamps', '2026-12-02', '11,900', '280', '7', '39.75', '301.50'], ['Pans', '2026-12-01', '4,000', '90', '', '12.00', '']]
describe('a report of an advert manager', () => {
  it('reads Facebook by day, in the money its heading says', () => {
    const got = good(meta); expect(got).toMatchObject({ net: 'facebook', currency: 'GBP', from: '2026-12-01', until: '2026-12-02', rows: 3 })
    expect(got.adverts[0]).toEqual({ name: 'Lamps', days: [{ day: '2026-12-01', spent: 4120, shown: 12400, pressed: 310, got: 9, earned: 38800 }, { day: '2026-12-02', spent: 3975, shown: 11900, pressed: 280, got: 7, earned: 30150 }] }); expect(got.adverts[1]!.days[0]).toMatchObject({ got: 0, earned: 0 })
  })
  it('reads the Vietnamese one, where money has no cents and a dot parts the thousands', () => {
    const got = good([['Tên chiến dịch', 'Ngày', 'Số tiền đã chi tiêu (VND)', 'Lượt hiển thị', 'Lượt click vào liên kết', 'Kết quả'], ['Nồi', '2026-12-01', '1.250.000', '20.100', '312', '4'], ['Nồi', '2026-12-02', '980.000', '18.300', '290', '3']], { currency: 'VND', today: '2026-12-24' })
    expect(got.currency).toBe('VND'); expect(got.adverts[0]!.days.map((one) => [one.spent, one.shown])).toEqual([[1250000, 20100], [980000, 18300]])
  })
  it('reads Google under its title lines, adds up the ad groups of a day and leaves the totals out', () => {
    const got = good([['Campaign report'], ['1 December 2026 - 2 December 2026'], ['Day', 'Campaign', 'Currency code', 'Cost', 'Impr.', 'Clicks', 'Conversions', 'Conv. value'], ['2026-12-01', 'Search', 'EUR', '10.50', '100', '10', '1.50', '60.00'], ['2026-12-01', 'Search', 'EUR', '4.50', '50', '5', '0.50', '20.00'], ['Total: Account', '--', 'EUR', '15.00', '150', '15', '2.00', '80.00']])
    expect(got).toMatchObject({ net: 'google', currency: 'EUR', rows: 2 }); expect(got.adverts).toEqual([{ name: 'Search', days: [{ day: '2026-12-01', spent: 1500, shown: 150, pressed: 15, got: 2, earned: 8000 }] }])
  })
  it('knows TikTok from Google by its name column', () => { expect(good([['Campaign name', 'By Day', 'Cost', 'Currency', 'Impressions', 'Clicks (destination)', 'Conversions'], ['Clip', '2026-12-03', '20.00', 'USD', '900', '30', '2']])).toMatchObject({ net: 'tiktok', currency: 'USD' }) })
  it('takes one line a day given as a span, and refuses a span of many', () => {
    const head = ['Campaign name', 'Reporting starts', 'Reporting ends', 'Amount spent (GBP)']; expect(good([head, ['Lamps', '2026-12-01', '2026-12-01', '4.00']]).adverts[0]!.days[0]!.day).toBe('2026-12-01'); expect(read([head, ['Lamps', '2026-12-01', '2026-12-07', '28.00']])).toEqual({ wrong: 'by-day' })
  })
  it('says what is wrong, and on which line of the file', () => {
    expect(read([['Name', 'Phone'], ['A', '1']])).toEqual({ wrong: 'none' }); expect(read([META])).toEqual({ wrong: 'empty' }); expect(read([['Day', 'Amount spent (GBP)'], ['2026-12-01', '4']])).toEqual({ wrong: 'name' })
    expect(read([...meta, ['Lamps', 'soon', '1', '1', '1', '1.00', '']]) as Refused).toMatchObject({ wrong: 'day', row: 5, said: 'soon' }); expect(read([...meta, ['Lamps', '2026-12-03', '1', '1', '1', 'much', '']]) as Refused).toMatchObject({ wrong: 'amount', row: 5, said: 'much' })
    expect(read([['Day', 'Campaign', 'Currency code', 'Cost'], ['2026-12-01', 'A', 'EUR', '1.00'], ['2026-12-01', 'B', 'USD', '1.00']])).toMatchObject({ wrong: 'mixed', row: 3 })
  })
  it('is written in once: the same file again adds nothing, a newer one changes its days, and one undo takes it back', () => {
    const box = new Box(memorySource(), sample()); expect(takeReport(box, good(meta))).toEqual({ made: 2, added: 3, changed: 0 }); expect(takeReport(box, good(meta))).toEqual({ made: 0, added: 0, changed: 0 })
    const id = box.all('advert').find((one) => one.name === 'Lamps')!.id; box.patch('advert', id, { good: 'g1' })
    expect(takeReport(box, good([META, ['Lamps', '2026-12-02', '11,900', '280', '8', '39.75', '340.00'], ['Lamps', '2026-12-03', '10,000', '250', '6', '38.00', '250.00']]))).toEqual({ made: 0, added: 1, changed: 1 })
    expect(box.one('advert', id)).toMatchObject({ good: 'g1' }); expect(box.one('advert', id)!.days.map((one) => one.got)).toEqual([9, 8, 6]); box.undo(); expect(box.one('advert', id)!.days.map((one) => one.got)).toEqual([9, 7])
  })
})
