// An address in the names of before, read as it is called today. Every address here is made up.
import { describe, expect, it } from 'vitest'
import { hasTable, tableOf } from '../workspace/src/where/read.ts'
import { find, flat, read } from '../workspace/src/where/vn/read.ts'
import { UNITS } from '../workspace/src/where/vn/units.ts'
import { WERE } from '../workspace/src/where/vn/were.ts'

const wards = new Map(UNITS.all.flatMap((one) => one.wards.map(([id, name]) => [id, { name, province: one.name }] as const)))
describe('the table', () => {
  it('leads only to wards that are there', () => { expect(WERE.length).toBeGreaterThan(9_000); expect(WERE.filter((one) => !wards.has(one[3]))).toEqual([]); expect(new Set(WERE.map((one) => one[3])).size).toBeGreaterThan(3_000) })
  it('belongs to a country; for another nothing is loaded and nothing changes', async () => { expect(hasTable('VND')).toBe(true); for (const one of ['EUR', 'USD', '', 'constructor']) { expect(hasTable(one)).toBe(false); expect(await tableOf(one)).toBeUndefined() } expect((await tableOf('VND'))!('9 Phố A, Phường 7, Quận 5, TP.HCM')?.sure).toBe(true) })
})
describe('an address from before', () => {
  it('short forms are read, and the house and the street stay as they were typed', () => {
    const to = wards.get(WERE.find((one) => one[0] === 'Thành phố Hồ Chí Minh' && one[1] === 'Quận 5' && one[2] === 'Phường 7')![3])!
    for (const typed of ['12 Nguyễn Trãi, P.7, Q.5, TP.HCM', '12 Nguyễn Trãi, p7, q5, hcm', '12 Nguyễn Trãi, Phường 7, Quận 5, Thành phố Hồ Chí Minh, Việt Nam']) expect(read(typed), typed).toEqual({ now: `12 Nguyễn Trãi, ${to.name}, ${to.province}`, sure: true })
  })
  it('a province that is gone leads to the one it went into', () => {
    expect(read('Thôn 2, Phường Tân An, Thị xã Nghĩa Lộ, Tỉnh Yên Bái')).toEqual({ now: 'Thôn 2, Phường Nghĩa Lộ, Tỉnh Lào Cai', sure: true })
    expect(read('Số 9, Bình Dương')).toEqual({ now: 'Số 9, Thành phố Hồ Chí Minh', sure: false })
    expect(read('Số 9, Phường Thủ Dầu Một, Bình Dương')).toEqual({ now: 'Số 9, Phường Thủ Dầu Một, Thành phố Hồ Chí Minh', sure: true })
  })
  it('a number alone is no ward', () => { for (const typed of ['Số 5, 7 Lê Lợi, TP Hồ Chí Minh', '12 Nguyễn Trãi, 7, 5, TP.HCM']) { expect(find(typed)).toMatchObject({ by: 'province', sure: false }); expect(read(typed)).toBeUndefined() } })
  it('a ward we do not have is never read as the one whose name it begins with', () => { for (const one of ['Phường Bình Trị Đông X, Quận Bình Tân, TP.HCM', '5 Phố B, Phường Bình Trị Đông X, Bình Tân, Hồ Chí Minh']) { expect(find(one).ward?.name, one).not.toBe('Phường Bình Trị Đông'); expect(read(one), one).toBeUndefined() } expect(find('Phường Bình Trị Đông B, Quận Bình Tân, TP.HCM').sure).toBe(true) })
  it('most of the table comes back as it says, and a wrong one is never sure', () => {
    let right = 0, all = 0
    for (let n = 0; n < WERE.length; n += 60) { const [province, district, ward, now, guessed] = WERE[n]!, got = find(`${ward}, ${district}, ${province}`); all += 1; if (got.ward?.id === now) right += 1; else expect(got.sure && !guessed, `${ward}, ${district}, ${province}`).toBe(false); if (guessed) expect(got.sure).toBe(false) }
    expect(right / all).toBeGreaterThan(.95)
  })
})
describe('an address of today', () => {
  it('stays as it is', () => {
    for (const typed of ['9 Đường 3/2, phường Hồng Hà, Hà Nội', '9 duong 3/2, hong ha, ha noi', 'Hà Nội', '12 Nguyễn Trãi, Hà Nội', '123 abc xyz', '  ', ',,,', '12 High Street, Leeds']) expect(read(typed), typed).toBeUndefined()
    for (const one of UNITS.all) for (const [, name] of one.wards.slice(0, 4)) expect(read(`1 Phố A, ${name}, ${one.name}`)?.sure ?? false, `${name}, ${one.name}`).toBe(false)
  })
  it('what was read once is not read again', () => { const once = read('12 Nguyễn Trãi, P.7, Q.5, TP.HCM')!.now; expect(read(once)).toBeUndefined() })
  it('marks, signs and capitals say nothing', () => expect(flat('  Đà-Nẵng,  P.Hải Châu ')).toBe('da nang p hai chau'))
})
