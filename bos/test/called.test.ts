// What a person is called: the name they chose, else the part of their full name people use.
import { describe, expect, it } from 'vitest'
import { called, calledBy, namesThem } from '../workspace/src/base/called.ts'

describe('what a person is called', () => {
  it.each([
    ['Nora Ellis', 'Nora'], ['Nguyễn Thị Lan', 'Lan'], ['Trần Văn Đức', 'Đức'], ['Nguyen Thi Lan', 'Lan'], ['Lê Minh', 'Minh'], ['Nguyễn Thị Phương Thảo', 'Thảo'],
    ['Inês Duarte', 'Inês'], ['Zoë Kravitz', 'Zoë'], ['Mrs Hale', 'Mrs Hale'], ['Dr. Priya Raman', 'Dr. Raman'], ['Tom & Ana', 'Tom & Ana'], ['Wick and Wire Ltd', 'Wick and Wire Ltd'], ['The Corner Cafe', 'The Corner Cafe'],
    ['My Nguyễn', 'My'], ['Linh Phạm', 'Linh'], ['Nam Lê', 'Nam'], ['Hùng Võ', 'Hùng'], ['Mai Trần', 'Mai'], ['Thu Hà Nguyễn', 'Thu Hà'], ['Nguyễn Lê', 'Lê'], ['Phạm Hoàng', 'Hoàng'], ['Đặng Thu', 'Thu'], ['Đỗ Minh Quân', 'Quân'], ['Kevin Nguyen', 'Kevin'],
    ['Vu Minh', 'Minh'], ['Vo Thi Sau', 'Sau'], ['Dang Van Lam', 'Lam'], ['Phung Anh', 'Anh'], ['Le Roy', 'Le'], ['Vu Nguyen', 'Vu'], ['Hoang Nguyen', 'Hoang'], ['Nguyen Tran', 'Tran'], ['Kevin Michael Nguyen', 'Kevin'],
    ['Thu Hà', 'Thu Hà'], ['Chị Lan', 'Chị Lan'], ['Giám đốc', 'Giám đốc'], ['Khách sạn Mây Trắng', 'Khách sạn Mây Trắng'],
    ['  Owen   Park ', 'Owen'], ['Lan', 'Lan'], ['', ''],
  ])('%s is %s', (name, says) => { expect(calledBy(name)).toBe(says) })
  it('follows the shop language for names with no family name in them', () => {
    expect(calledBy('Trần Anh Minh', 'vi')).toBe('Minh')
    expect(calledBy('Anh Minh', 'vi')).toBe('Anh Minh')
    expect(calledBy('Trần Anh Minh', 'en')).toBe('Minh')
    expect(calledBy('Anh Minh', 'en')).toBe('Anh')
    expect(calledBy('Nora Ellis', 'en')).toBe('Nora')
    expect(calledBy('Nora Ellis', 'vi')).toBe('Nora Ellis')
    expect(namesThem('Anh đang chờ bạn duyệt', { name: 'Anh Minh' }, 'vi')).toBe(false)
    expect(namesThem('Anh Minh đang chờ bạn duyệt', { name: 'Anh Minh' }, 'vi')).toBe(true)
  })
  it('is what they asked for, when they asked', () => {
    expect(called({ name: 'Nguyễn Thị Lan', called: 'Chị Lan' })).toBe('Chị Lan'); expect(called({ name: 'Elizabeth Hart', called: ' Liz ' })).toBe('Liz')
    expect(called({ name: 'Elizabeth Hart', called: '  ' })).toBe('Elizabeth'); expect(called({ name: 'Elizabeth Hart' })).toBe('Elizabeth'); expect(called(undefined)).toBe('')
  })
  it('is all of its name, for an agent', () => { expect(called({ name: 'Trợ lý kho', agent: true })).toBe('Trợ lý kho'); expect(called({ name: 'Front desk', agent: true })).toBe('Front desk') })
  it('is the same letters however they were typed', () => { expect(calledBy('Nguyễn Thị Lan'.normalize('NFD'))).toBe('Lan') })
  it('stands in a line already, by what they are called or by the first word of their name', () => {
    const lan = { name: 'Nguyễn Thị Lan' }, liz = { name: 'Elizabeth Hart', called: 'Liz' }, desk = { name: 'Front desk', agent: true }, hale = { name: 'Mrs Hale' }
    expect([namesThem('Lan: nghỉ hai ngày', lan), namesThem('Nguyễn: nghỉ hai ngày', lan), namesThem('Two days off', lan)]).toEqual([true, true, false])
    expect([namesThem('Liz: a day off', liz), namesThem('Elizabeth: a day off', liz), namesThem('A day off', liz)]).toEqual([true, true, false])
    expect([namesThem('Front desk: the parcel', desk), namesThem('The front door', desk), namesThem('Front door sign', desk)]).toEqual([true, false, false])
    expect([namesThem('Tea with Mrs Hale', hale), namesThem('Tea with Mrs Byrne', hale)]).toEqual([true, false])
  })
})
