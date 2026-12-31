// "next friday", "thu 6 toi": a day said in English or Vietnamese, and what is no day is not guessed at.
import { describe, expect, it } from 'vitest'
import { addMonthsTo, firstDayIn, monthFirstIn, sayDay, sayDays, sayTime, twelveIn } from '../src/date/say-date.ts'

const today = '2026-12-30' // a Wednesday
const says = (typed: string, more = {}) => sayDays(typed, { today, ...more })

describe('a day as it is said', () => {
  it.each([
    ['today', '2026-12-30'], ['hôm nay', '2026-12-30'], ['Tomorrow', '2026-12-31'], ['mai', '2026-12-31'], ['ngày mai', '2026-12-31'], ['ngày kia', '2027-01-01'], ['hom qua', '2026-12-29'],
    ['friday', '2027-01-01'], ['fri', '2027-01-01'], ['wed', '2026-12-30'], ['next friday', '2027-01-08'], ['this friday', '2027-01-01'], ['last friday', '2026-12-25'], ['friday next week', '2027-01-08'],
    ['thu 6 toi', '2027-01-01'], ['thứ 6 tới', '2027-01-01'], ['Thứ sáu tuần sau', '2027-01-08'], ['t6', '2027-01-01'], ['chủ nhật', '2027-01-03'], ['cn tuan sau', '2027-01-10'], ['thu', '2026-12-31'], ['thứ 2 tuần trước', '2026-12-21'],
    ['in 3 days', '2027-01-02'], ['3 days ago', '2026-12-27'], ['3 ngày nữa', '2027-01-02'], ['2 tuần nữa', '2027-01-13'], ['two weeks', '2027-01-13'], ['1 tháng trước', '2026-11-30'], ['+5d', '2027-01-04'], ['a month from now', '2027-01-30'],
    ['next week', '2027-01-04'], ['tuần sau', '2027-01-04'], ['next month', '2027-01-01'], ['end of month', '2026-12-31'], ['cuối tháng', '2026-12-31'], ['cuối tháng sau', '2027-01-31'], ['đầu tháng sau', '2027-01-01'], ['cuối tuần', '2027-01-02'], ['weekend', '2027-01-02'], ['eom', '2026-12-31'], ['next year', '2027-01-01'], ['sang năm', '2027-01-01'],
    ['12/3', '2027-03-12'], ['20/11', '2026-11-20'], ['12/3/2025', '2025-03-12'], ['5.2.27', '2027-02-05'], ['12 mar', '2027-03-12'], ['Mar 12', '2027-03-12'], ['march 12th 2030', '2030-03-12'], ['15 tháng 3', '2027-03-15'], ['ngày 15 tháng 3 năm 2028', '2028-03-15'], ['tháng 3', '2027-03-01'],
    ['31', '2026-12-31'], ['the 15th', '2027-01-15'], ['ngày 5', '2027-01-05'], ['thu 7 jan', '2027-01-07'], ['Fri 8 Jan 2027', '2027-01-08'], ['2027-02-28', '2027-02-28'], ['thứ 6, 8/1', '2027-01-08'],
  ])('%s', (typed, day) => { expect(says(typed)[0]).toBe(day) })
  it('gives both days "next friday" may be', () => { expect(says('next friday')).toEqual(['2027-01-08', '2027-01-01']); expect(says('thu 6 toi')).toEqual(['2027-01-01', '2027-01-08']) })
  it.each(['', 'soon', 'a', '32', '31/2/2027', '45/45', 'thu 9', 'week', 'Lan', '2027-02-30'])('makes no day of "%s"', (typed) => { expect(says(typed)).toEqual([]) })
  it('reads a day in figures with the month first where the United States do, and keeps the other reading second', () => {
    const us = (typed: string) => sayDays(typed, { today, weekStart: 0, monthFirst: true })
    expect(us('3/4')).toEqual(['2027-03-04', '2027-04-03']); expect(us('3/4/2027')).toEqual(['2027-03-04', '2027-04-03']); expect(us('3/14')).toEqual(['2027-03-14']); expect(us('14/3')).toEqual(['2027-03-14']); expect(us('5/5')).toEqual(['2027-05-05'])
  })
  it('knows the week, the clock and the day order of a country by its time zone', () => {
    const of = (zone: string) => [firstDayIn(zone), twelveIn(zone), monthFirstIn(zone)]
    expect(of('America/New_York')).toEqual([0, true, true]); expect(of('America/Toronto')).toEqual([0, true, false]); expect(of('Australia/Sydney')).toEqual([1, true, false])
    expect(of('Europe/London')).toEqual([1, false, false]); expect(of('Asia/Ho_Chi_Minh')).toEqual([1, false, false]); expect(of('America/Sao_Paulo')).toEqual([0, false, false])
  })
  it('looks back where only the past makes sense', () => { expect(sayDay('friday', { today, lean: 'last' })).toBe('2026-12-25'); expect(sayDay('12/3', { today, lean: 'last' })).toBe('2026-03-12') })
  it('counts the week from the day the country does', () => { expect(sayDay('next week', { today, weekStart: 0 })).toBe('2027-01-03'); expect([firstDayIn('Asia/Ho_Chi_Minh'), firstDayIn('Europe/London'), firstDayIn('America/New_York'), firstDayIn('Asia/Tokyo'), firstDayIn('Africa/Cairo'), firstDayIn('America/Argentina/Buenos_Aires')]).toEqual([1, 1, 0, 0, 6, 1]) })
  it('keeps the end of a month at its end', () => { expect(addMonthsTo('2027-01-31', 1)).toBe('2027-02-28') })
})
describe('a time as it is said', () => {
  it.each([['9', '09:00'], ['930', '09:30'], ['9:30', '09:30'], ['3pm', '15:00'], ['12am', '00:00'], ['12 pm', '12:00'], ['15h30', '15:30'], ['3h chiều', '15:00'], ['7 giờ tối', '19:00'], ['9 rưỡi', '09:30'], ['9h rưỡi sáng', '09:30'], ['noon', '12:00'], ['at 4.15 p.m.', '16:15'], ['half past 4 pm', '16:30'], ['1h trưa', '13:00']])('%s', (typed, at) => { expect(sayTime(typed)).toBe(at) })
  it.each(['', '25', '9:75', '13pm', 'soon'])('makes no time of "%s"', (typed) => { expect(sayTime(typed)).toBeNull() })
})
