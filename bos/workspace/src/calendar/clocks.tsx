// origin: siso build. Both clocks under an hour that is being asked for: theirs beside ours, and a word when it is night there.
import { Globe, Moon } from 'lucide-react'
import { dateFormat, getLocale, intlLocale } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Day, Person } from '../base/model.ts'
import { PickList, Pop } from '../base/pop.tsx'
import { words } from '../base/words.ts'
import { fill } from '../profit/say.ts'
import { clocksOf, everyZone, placeOfZone, type Clock } from './clocks.ts'
import { wall } from './times.ts'
import './clocks.css'

const useT = words(
  { night: 'It is night there', later: 'From {d} it is {h} there', laterNight: 'From {d} it is {h} there, and night', next: 'the day after', before: 'the day before', which: 'Where do you live?', same: 'Same clock as here', title: 'Their time' },
  { night: 'Bên đó đang là đêm', later: 'Từ {d} bên đó là {h}', laterNight: 'Từ {d} bên đó là {h}, đã là đêm', next: 'hôm sau', before: 'hôm trước', which: 'Bạn sống ở đâu?', same: 'Cùng giờ với ở đây', title: 'Giờ bên họ' },
)
const says = (shown: number, how: Intl.DateTimeFormatOptions) => dateFormat(intlLocale(getLocale()), { ...how, timeZone: 'UTC' }).format(shown), HOUR = { hour: '2-digit', minute: '2-digit' } as const, DATE = { day: 'numeric', month: 'long' } as const
export function Clocks({ day }: { day: Day }) {
  const box = useBox(), t = useT(); useAll('person'); const all = clocksOf(box, day), name = (id: string) => called(box.one('person', id))
  const line = (one: Clock) => <li key={one.zone} data-night={one.night || undefined}>{one.night ? <Moon aria-hidden="true" /> : <Globe aria-hidden="true" />}<span><b>{says(one.from, HOUR)} – {says(one.until, HOUR)}</b>{one.days ? ` ${one.days > 0 ? t.next : t.before}` : ''} · {one.who.slice(0, 3).map(name).join(', ')}{one.who.length > 3 ? ` +${one.who.length - 3}` : ''}, {placeOfZone(one.zone)}
    {one.night ? <small>{t.night}</small> : null}{one.later ? <small>{fill(one.later.night ? t.laterNight : t.later, { d: says(Date.parse(`${one.later.day}T00:00:00Z`), DATE), h: says(one.later.from, HOUR) })}</small> : null}</span></li>
  return all.length ? <ul className="ws-clocks" aria-label={t.title}>{all.map(line)}</ul> : null
}
/** Saigon, GMT+7. */
const zoneSaid = (zone: string, now: number) => [placeOfZone(zone), dateFormat('en', { timeZone: zone, timeZoneName: 'shortOffset' }).formatToParts(now).find((part) => part.type === 'timeZoneName')?.value].filter(Boolean).join(', ')
/** Where somebody lives, by the clock there. Set by themselves; nothing chosen is the clock of the house. To themselves it says the place: they know what time it is. */
export function TheirClock({ person, mine, now }: { person: Person; mine: boolean; now: number }) {
  const box = useBox(), t = useT(), { zone: house } = useHouse(), shown = mine ? zoneSaid(person.zone || house || 'UTC', now) : person.zone ? `${says(wall(now, person.zone), HOUR)} ${placeOfZone(person.zone)}` : ''
  if (!mine) return person.zone && person.zone !== house ? <span><Globe aria-hidden="true" />{shown}</span> : null
  return <Pop label={t.which} trigger={<button type="button" className="ws-quiet" title={t.which}><Globe aria-hidden="true" />{shown}</button>}>{(close) => <PickList label={t.which} placeholder={t.which} chosen={[person.zone ?? '']} items={[{ id: '', label: t.same }, ...everyZone().map((one) => ({ id: one, label: placeOfZone(one), line: one.split('/')[0]!.replace(/_/g, ' ') }))]} onPick={(id) => { box.patch('person', person.id, { zone: id || undefined }); close() }} />}</Pop>
}
