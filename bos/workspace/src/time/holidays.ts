// origin: siso build. Statutory public holiday rules by country — pure local rules, no external service.
// Source: public national legislation (Vietnam Labour Code 2019 Art. 112; UK Banking and Financial Dealings Act 1971;
// US 5 U.S.C. § 6103; Australia Public Holidays Acts; Singapore Holidays Act; Germany Feiertagsgesetze; France Code du travail L3133-1).
// Licence: CC0-1.0 (factual statutory dates and calendar rules).

export type CountryCode = 'VN' | 'GB' | 'US' | 'AU' | 'SG' | 'DE' | 'FR'
export interface PublicHoliday { day: string; en: string; vi: string }

export const COUNTRIES: readonly { id: CountryCode; en: string; vi: string }[] = [
  { id: 'VN', en: 'Vietnam', vi: 'Việt Nam' },
  { id: 'GB', en: 'United Kingdom', vi: 'Vương quốc Anh' },
  { id: 'US', en: 'United States', vi: 'Hoa Kỳ' },
  { id: 'AU', en: 'Australia', vi: 'Úc' },
  { id: 'SG', en: 'Singapore', vi: 'Singapore' },
  { id: 'DE', en: 'Germany', vi: 'Đức' },
  { id: 'FR', en: 'France', vi: 'Pháp' },
]

const pad = (n: number) => String(n).padStart(2, '0')
const ymd = (y: number, m: number, d: number) => `${y}-${pad(m)}-${pad(d)}`
const shiftDay = (day: string, delta: number): string => {
  const t = Date.parse(`${day}T00:00:00Z`) + delta * 86_400_000
  return new Date(t).toISOString().slice(0, 10)
}
/** Day of week: 0 = Sun, 1 = Mon, ..., 6 = Sat. */
const dow = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay()
/** Nth weekday (1..5, or -1 for last) in month (1..12). */
function nthWeekday(year: number, month: number, weekday: number, n: number): string {
  if (n > 0) {
    const first = new Date(Date.UTC(year, month - 1, 1)).getUTCDay()
    const day = 1 + ((weekday - first + 7) % 7) + (n - 1) * 7
    return ymd(year, month, day)
  }
  const lastDate = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const lastDow = new Date(Date.UTC(year, month - 1, lastDate)).getUTCDay()
  return ymd(year, month, lastDate - ((lastDow - weekday + 7) % 7))
}
/** Anonymous Gregorian algorithm for Easter Sunday. */
function easterSunday(year: number): string {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1
  return ymd(year, month, day)
}
/** Weekend observation: Sat -> Fri (-1), Sun -> Mon (+1) (US), or Sat/Sun -> Mon (UK/AU). */
const observedUS = (day: string) => (dow(day) === 6 ? shiftDay(day, -1) : dow(day) === 0 ? shiftDay(day, 1) : day)
const observedMon = (day: string) => (dow(day) === 6 ? shiftDay(day, 2) : dow(day) === 0 ? shiftDay(day, 1) : day)

/** Vietnamese Lunar New Year (1st day of Tết) & Hùng Kings' Day (10/3 lunar), statutory calendar dates 2024–2032. */
const VN_LUNAR: Record<number, { tet: string; hung: string }> = {
  2024: { tet: '2024-02-10', hung: '2024-04-18' },
  2025: { tet: '2025-01-29', hung: '2025-04-07' },
  2026: { tet: '2026-02-17', hung: '2026-04-26' },
  2027: { tet: '2027-02-06', hung: '2027-04-16' },
  2028: { tet: '2028-01-26', hung: '2028-04-04' },
  2029: { tet: '2029-02-13', hung: '2029-04-23' },
  2030: { tet: '2030-02-03', hung: '2030-04-12' },
  2031: { tet: '2031-01-23', hung: '2031-04-01' },
  2032: { tet: '2032-02-11', hung: '2032-04-19' },
}

const cache = new Map<string, PublicHoliday[]>()

/** Statutory public holidays for a country in a given year, sorted by date. */
export function holidaysIn(country: CountryCode | undefined, year: number): PublicHoliday[] {
  if (!country) return []
  const key = `${country}:${year}`, hit = cache.get(key)
  if (hit) return hit
  const out: PublicHoliday[] = []
  const add = (day: string, en: string, vi: string) => { out.push({ day, en, vi }) }

  if (country === 'VN') {
    add(ymd(year, 1, 1), "New Year's Day", 'Tết Dương lịch')
    const lunar = VN_LUNAR[year]
    if (lunar) {
      for (const [delta, labelEn, labelVi] of [[-1, 'Lunar New Year Eve', 'Giao thừa Tết Nguyên đán'], [0, 'Lunar New Year (Day 1)', 'Mùng 1 Tết Nguyên đán'], [1, 'Lunar New Year (Day 2)', 'Mùng 2 Tết Nguyên đán'], [2, 'Lunar New Year (Day 3)', 'Mùng 3 Tết Nguyên đán'], [3, 'Lunar New Year (Day 4)', 'Mùng 4 Tết Nguyên đán']] as const) {
        add(shiftDay(lunar.tet, delta), labelEn, labelVi)
      }
      add(lunar.hung, "Hung Kings' Commemoration Day", 'Giỗ Tổ Hùng Vương')
    }
    add(ymd(year, 4, 30), 'Reunification Day', 'Ngày Giải phóng miền Nam')
    add(ymd(year, 5, 1), 'International Workers’ Day', 'Ngày Quốc tế Lao động')
    add(ymd(year, 9, 2), 'National Day', 'Ngày Quốc khánh')
    add(ymd(year, 9, 3), 'National Day Holiday', 'Nghỉ lễ Quốc khánh')
  } else if (country === 'GB') {
    const easter = easterSunday(year)
    add(observedMon(ymd(year, 1, 1)), "New Year's Day", 'Tết Dương lịch')
    add(shiftDay(easter, -2), 'Good Friday', 'Thứ Sáu Tuần Thánh')
    add(shiftDay(easter, 1), 'Easter Monday', 'Thứ Hai Phục Sinh')
    add(nthWeekday(year, 5, 1, 1), 'Early May Bank Holiday', 'Nghỉ lễ đầu tháng 5')
    add(nthWeekday(year, 5, 1, -1), 'Spring Bank Holiday', 'Nghỉ lễ mùa xuân')
    add(nthWeekday(year, 8, 1, -1), 'Summer Bank Holiday', 'Nghỉ lễ mùa hè')
    const xmas = ymd(year, 12, 25), box = ymd(year, 12, 26)
    const xObs = dow(xmas) === 6 ? ymd(year, 12, 27) : dow(xmas) === 0 ? ymd(year, 12, 27) : xmas
    const bObs = dow(box) === 6 ? ymd(year, 12, 28) : dow(box) === 0 ? ymd(year, 12, 28) : xObs === box ? ymd(year, 12, 27) : box
    add(xObs, 'Christmas Day', 'Lễ Giáng sinh')
    add(bObs, 'Boxing Day', 'Ngày tặng quà')
  } else if (country === 'US') {
    add(observedUS(ymd(year, 1, 1)), "New Year's Day", 'Tết Dương lịch')
    add(nthWeekday(year, 1, 1, 3), 'Martin Luther King Jr. Day', 'Ngày Martin Luther King Jr.')
    add(nthWeekday(year, 2, 1, 3), "Presidents' Day", 'Ngày Tổng thống')
    add(nthWeekday(year, 5, 1, -1), 'Memorial Day', 'Ngày Tưởng niệm')
    add(observedUS(ymd(year, 6, 19)), 'Juneteenth', 'Ngày Juneteenth')
    add(observedUS(ymd(year, 7, 4)), 'Independence Day', 'Ngày Quốc khánh Mỹ')
    add(nthWeekday(year, 9, 1, 1), 'Labor Day', 'Ngày Lao động Mỹ')
    add(observedUS(ymd(year, 11, 11)), 'Veterans Day', 'Ngày Cựu chiến binh')
    add(nthWeekday(year, 11, 4, 4), 'Thanksgiving Day', 'Lễ Tạ ơn')
    add(observedUS(ymd(year, 12, 25)), 'Christmas Day', 'Lễ Giáng sinh')
  } else if (country === 'AU') {
    const easter = easterSunday(year)
    add(observedMon(ymd(year, 1, 1)), "New Year's Day", 'Tết Dương lịch')
    add(observedMon(ymd(year, 1, 26)), 'Australia Day', 'Ngày Quốc khánh Úc')
    add(shiftDay(easter, -2), 'Good Friday', 'Thứ Sáu Tuần Thánh')
    add(shiftDay(easter, 1), 'Easter Monday', 'Thứ Hai Phục Sinh')
    add(ymd(year, 4, 25), 'Anzac Day', 'Ngày Anzac')
    add(observedMon(ymd(year, 12, 25)), 'Christmas Day', 'Lễ Giáng sinh')
    add(observedMon(ymd(year, 12, 26)), 'Boxing Day', 'Ngày tặng quà')
  } else if (country === 'SG') {
    const easter = easterSunday(year), lunar = VN_LUNAR[year]
    add(ymd(year, 1, 1), "New Year's Day", 'Tết Dương lịch')
    if (lunar) {
      add(lunar.tet, 'Chinese New Year (Day 1)', 'Mùng 1 Tết Nguyên đán')
      add(shiftDay(lunar.tet, 1), 'Chinese New Year (Day 2)', 'Mùng 2 Tết Nguyên đán')
    }
    add(shiftDay(easter, -2), 'Good Friday', 'Thứ Sáu Tuần Thánh')
    add(ymd(year, 5, 1), 'Labour Day', 'Ngày Quốc tế Lao động')
    add(ymd(year, 8, 9), 'National Day', 'Ngày Quốc khánh Singapore')
    add(ymd(year, 12, 25), 'Christmas Day', 'Lễ Giáng sinh')
  } else if (country === 'DE') {
    const easter = easterSunday(year)
    add(ymd(year, 1, 1), "New Year's Day", 'Tết Dương lịch')
    add(shiftDay(easter, -2), 'Good Friday', 'Thứ Sáu Tuần Thánh')
    add(shiftDay(easter, 1), 'Easter Monday', 'Thứ Hai Phục Sinh')
    add(ymd(year, 5, 1), 'Labour Day', 'Ngày Quốc tế Lao động')
    add(shiftDay(easter, 39), 'Ascension Day', 'Lễ Thăng Thiên')
    add(shiftDay(easter, 50), 'Whit Monday', 'Thứ Hai Lễ Ngũ Tuần')
    add(ymd(year, 10, 3), 'German Unity Day', 'Ngày Thống nhất nước Đức')
    add(ymd(year, 12, 25), 'Christmas Day', 'Lễ Giáng sinh')
    add(ymd(year, 12, 26), 'Second Day of Christmas', 'Ngày thứ hai Giáng sinh')
  } else if (country === 'FR') {
    const easter = easterSunday(year)
    add(ymd(year, 1, 1), "New Year's Day", 'Tết Dương lịch')
    add(shiftDay(easter, 1), 'Easter Monday', 'Thứ Hai Phục Sinh')
    add(ymd(year, 5, 1), 'Labour Day', 'Ngày Quốc tế Lao động')
    add(ymd(year, 5, 8), 'Victory in Europe Day', 'Ngày Chiến thắng châu Âu')
    add(shiftDay(easter, 39), 'Ascension Day', 'Lễ Thăng Thiên')
    add(ymd(year, 7, 14), 'Bastille Day', 'Ngày Quốc khánh Pháp')
    add(ymd(year, 8, 15), 'Assumption Day', 'Lễ Đức Mẹ Lên Trời')
    add(ymd(year, 11, 1), "All Saints' Day", 'Lễ Các Thánh')
    add(ymd(year, 11, 11), 'Armistice Day', 'Ngày Đình chiến')
    add(ymd(year, 12, 25), 'Christmas Day', 'Lễ Giáng sinh')
  }

  out.sort((a, z) => a.day.localeCompare(z.day))
  cache.set(key, out)
  return out
}

export function holidayOn(country: CountryCode | undefined, day: string): PublicHoliday | undefined {
  if (!country || day.length < 10) return undefined
  const year = Number(day.slice(0, 4))
  return holidaysIn(country, year).find((one) => one.day === day)
}

export function holidaySet(country: CountryCode | undefined, years: readonly number[]): Set<string> {
  const set = new Set<string>()
  if (!country) return set
  for (const year of new Set(years)) for (const one of holidaysIn(country, year)) set.add(one.day)
  return set
}
