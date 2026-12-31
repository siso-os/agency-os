// origin: siso build. "Your days" on a person's own page, and on the page of one who shares theirs. Nobody is asked to share, and a page
// of one who does not says nothing about it.
import { useMemo } from 'react'
import { Lock, Users } from 'lucide-react'
import { PersonPart, YourDays, weekStart, useNow } from '@siso-blocks/bos'
import { Switch, dateFormat, getLocale, intlLocale } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import type { Person } from '../base/model.ts'
import { usePhone } from '../base/turn.ts'
import { count, words } from '../base/words.ts'
import { called } from '../base/called.ts'
import { dayIn, zoneOf } from '../base/clock.ts'
import { dayAt } from '../fields/values.ts'
import { fill } from '../base/money-say.ts'
import { useAs } from '../roles/as.ts'
import { bestStretch, weekOf, yearOf } from './days.ts'
import { dayInWords } from './say.ts'
import { useDays } from './use-days.ts'

const useT = words(
  { mine: 'Your days', theirs: 'Days in here', h: '{h} h {m} min', hh: '{h} h', mm: '{m} min', today: 'in here today, since {at}', none: 'Nothing yet today', noneLine: 'It starts with the first thing you do.', usual: 'your usual week', usualTheirs: 'their usual week', day: '{day}: {time}', dayUsual: '{day}: {time}, usually {usual}', coming: '{day}, usually {usual}', off: 'nothing', best: 'week|weeks', run: 'Best: {weeks}', bestLine: 'Best stretch: {weeks}, {from} to {until}. Weeks off do not break it.', year: 'The last year', half: 'The last half year', yearLine: 'A square for each day of the last year.', only: 'Only you see this. Not the owner, not anybody.', open: 'Everybody who works here sees this on your page.', share: 'Share it with the others here' },
  { mine: 'Những ngày của bạn', theirs: 'Những ngày ở đây', h: '{h} giờ {m} phút', hh: '{h} giờ', mm: '{m} phút', today: 'ở đây hôm nay, từ {at}', none: 'Hôm nay chưa có gì', noneLine: 'Bắt đầu từ việc đầu tiên bạn làm.', usual: 'tuần thường lệ của bạn', usualTheirs: 'tuần thường lệ', day: '{day}: {time}', dayUsual: '{day}: {time}, thường là {usual}', coming: '{day}, thường là {usual}', off: 'không có gì', best: 'tuần', run: 'Tốt nhất: {weeks}', bestLine: 'Quãng tốt nhất: {weeks}, từ {from} đến {until}. Tuần nghỉ không làm đứt quãng.', year: 'Một năm qua', half: 'Nửa năm qua', yearLine: 'Mỗi ô là một ngày trong năm qua.', only: 'Chỉ bạn thấy phần này. Chủ cũng không, không ai khác.', open: 'Mọi người làm ở đây thấy phần này trên trang của bạn.', share: 'Chia sẻ với mọi người ở đây' },
)
export default function Days({ person }: { person: Person }) {
  const box = useBox(), t = useT(), phone = usePhone(), { lang } = useHouse(), looks = useAs(), now = useNow(60_000), said = useDays(person.id), mine = person.id === box.me && !looks
  const zone = person.zone || zoneOf(box) || 'UTC', today = dayIn(now, zone), locale = intlLocale(getLocale())
  const drawn = useMemo(() => {
    if (!said) return null
    const time = (n: number) => { const h = Math.floor(n / 60), m = Math.round(n % 60); return !n ? t.off : h && m ? fill(t.h, { h: String(h), m: String(m) }) : h ? fill(t.hh, { h: String(h) }) : fill(t.mm, { m: String(m) }) }
    const long = dateFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }), short = dateFormat(locale, { weekday: 'short' }), brief = (day: string, year: boolean) => dateFormat(locale, { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) }).format(dayAt(day)).replaceAll(' ', '\u00a0'), named = dateFormat(locale, { month: 'short' })
    const at = said.days.find((one) => one.day === today), best = bestStretch(said.days), year = yearOf(said.days, today)
    const months = year.flatMap((one, n) => (one.day.endsWith('-01') && n < year.length - 14 ? [{ at: n, name: named.format(dayAt(one.day)) }] : []))
    return {
      now: at ? { big: time(at.minutes), line: fill(t.today, { at: new Intl.DateTimeFormat(locale, { timeZone: zone, hour: 'numeric', minute: '2-digit' }).format(at.first) }) } : { big: t.none, line: mine ? t.noneLine : '' },
      week: weekOf(said.days, today).map((one) => ({ day: one.day, name: short.format(dayAt(one.day)), minutes: one.minutes, usual: one.usual, today: one.day === today, says: dayInWords(t, long.format(dayAt(one.day)), one.minutes === null ? null : time(one.minutes), one.usual === null ? null : time(one.usual)) })),
      year: year.map((one) => ({ day: one.day, share: one.share, says: fill(t.day, { day: long.format(dayAt(one.day)), time: time(one.minutes) }) })), months,
      runs: best ? fill(t.run, { weeks: count(best.weeks, t.best) }) : undefined, rest: best ? fill(t.bestLine, { weeks: count(best.weeks, t.best), ...(() => { const until = best.until > today ? today : best.until, years = until.slice(0, 4) !== best.from.slice(0, 4); return { from: brief(best.from, years), until: brief(until, years) } })() }) : t.yearLine,
    }
  }, [said?.days, today, lang, zone, mine])
  if (!said || !drawn || (!mine && !said.days.length)) return null
  const { runs, ...parts } = drawn
  return (
    <PersonPart id="days" title={mine ? t.mine : t.theirs}>
      <YourDays label={mine ? t.mine : `${t.theirs}: ${called(person)}`} {...parts} weekSays={mine ? t.usual : t.usualTheirs} yearLabel={t.year} {...(phone ? { fold: { title: t.half, says: runs } } : {})}
        seen={said.share ? <><span className="ws-days-of">{said.shared ? <Users aria-hidden="true" /> : <Lock aria-hidden="true" />}{said.shared ? t.open : t.only}</span><Switch label={t.share} checked={!!said.shared} onCheckedChange={said.share} /></> : undefined} />
    </PersonPart>
  )
}
