// origin: siso build. What the clock says where a customer is. Their number names a country; a country with one clock answers for them, one with several
// does not: then it is asked and never guessed, until somebody writes it down. Pure: a server can read it too.
import type { Box } from '../base/box.ts'
import type { House, Lang, Thread } from '../base/model.ts'
import { DAY, HOUR, MINUTE, fromWall, isNight, keyOf, wall, wallOf } from '../calendar/times.ts'
import { isOpen } from './opening.ts'
import { digits, numberOf } from '../base/phones.ts'

/** The clocks of a country, by what is dialled for it. An island an hour off its mainland is left out: it wakes nobody. */
const CLOCKS: Record<string, string> = Object.fromEntries(`
1 America/St_Johns America/Halifax America/New_York America/Chicago America/Denver America/Los_Angeles America/Anchorage Pacific/Honolulu
7 Europe/Kaliningrad Europe/Moscow Europe/Samara Asia/Yekaterinburg Asia/Omsk Asia/Novosibirsk Asia/Irkutsk Asia/Yakutsk Asia/Vladivostok Asia/Kamchatka
76 Asia/Almaty|77 Asia/Almaty|20 Africa/Cairo|27 Africa/Johannesburg|30 Europe/Athens|31 Europe/Amsterdam|32 Europe/Brussels|33 Europe/Paris|34 Europe/Madrid|36 Europe/Budapest|39 Europe/Rome|40 Europe/Bucharest
41 Europe/Zurich|43 Europe/Vienna|44 Europe/London|45 Europe/Copenhagen|46 Europe/Stockholm|47 Europe/Oslo|48 Europe/Warsaw|49 Europe/Berlin|51 America/Lima|53 America/Havana|54 America/Argentina/Buenos_Aires
52 America/Tijuana America/Hermosillo America/Mexico_City America/Cancun|55 America/Rio_Branco America/Manaus America/Sao_Paulo|56 America/Santiago|57 America/Bogota|58 America/Caracas|60 Asia/Kuala_Lumpur
61 Australia/Perth Australia/Darwin Australia/Brisbane Australia/Adelaide Australia/Sydney|62 Asia/Jakarta Asia/Makassar Asia/Jayapura|63 Asia/Manila|64 Pacific/Auckland|65 Asia/Singapore|66 Asia/Bangkok
81 Asia/Tokyo|82 Asia/Seoul|84 Asia/Ho_Chi_Minh|86 Asia/Shanghai|90 Europe/Istanbul|91 Asia/Kolkata|92 Asia/Karachi|93 Asia/Kabul|94 Asia/Colombo|95 Asia/Yangon|98 Asia/Tehran
212 Africa/Casablanca|213 Africa/Algiers|216 Africa/Tunis|218 Africa/Tripoli|221 Africa/Dakar|225 Africa/Abidjan|233 Africa/Accra|234 Africa/Lagos|237 Africa/Douala|243 Africa/Kinshasa Africa/Lubumbashi|244 Africa/Luanda
249 Africa/Khartoum|250 Africa/Kigali|251 Africa/Addis_Ababa|254 Africa/Nairobi|255 Africa/Dar_es_Salaam|256 Africa/Kampala|258 Africa/Maputo|260 Africa/Lusaka|261 Indian/Antananarivo|263 Africa/Harare|264 Africa/Windhoek
351 Europe/Lisbon|352 Europe/Luxembourg|353 Europe/Dublin|354 Atlantic/Reykjavik|355 Europe/Tirane|356 Europe/Malta|357 Asia/Nicosia|358 Europe/Helsinki|359 Europe/Sofia|370 Europe/Vilnius|371 Europe/Riga|372 Europe/Tallinn
373 Europe/Chisinau|374 Asia/Yerevan|375 Europe/Minsk|376 Europe/Andorra|377 Europe/Monaco|380 Europe/Kyiv|381 Europe/Belgrade|382 Europe/Podgorica|385 Europe/Zagreb|386 Europe/Ljubljana|387 Europe/Sarajevo|389 Europe/Skopje
420 Europe/Prague|421 Europe/Bratislava|423 Europe/Vaduz|501 America/Belize|502 America/Guatemala|503 America/El_Salvador|504 America/Tegucigalpa|505 America/Managua|506 America/Costa_Rica|507 America/Panama|509 America/Port-au-Prince
591 America/La_Paz|592 America/Guyana|593 America/Guayaquil|595 America/Asuncion|597 America/Paramaribo|598 America/Montevideo|670 Asia/Dili|673 Asia/Brunei|675 Pacific/Port_Moresby|679 Pacific/Fiji
852 Asia/Hong_Kong|853 Asia/Macau|855 Asia/Phnom_Penh|856 Asia/Vientiane|880 Asia/Dhaka|886 Asia/Taipei|960 Indian/Maldives|961 Asia/Beirut|962 Asia/Amman|963 Asia/Damascus|964 Asia/Baghdad|965 Asia/Kuwait|966 Asia/Riyadh
967 Asia/Aden|968 Asia/Muscat|971 Asia/Dubai|972 Asia/Jerusalem|973 Asia/Bahrain|974 Asia/Qatar|975 Asia/Thimphu|976 Asia/Hovd Asia/Ulaanbaatar|977 Asia/Kathmandu|992 Asia/Dushanbe|993 Asia/Ashgabat|994 Asia/Baku|995 Asia/Tbilisi
996 Asia/Bishkek|998 Asia/Tashkent`.trim().split(/[\n|]/).map((line) => { const at = line.indexOf(' '); return [line.slice(0, at), line.slice(at + 1)] }))
/** The country in front of a whole number, digits only. */
export const countryOf = (number: string): string | undefined => (number.length < 8 ? [] : [3, 2, 1]).map((long) => number.slice(0, long)).find((one) => one in CLOCKS)
export const clocksOf = (number: string): string[] => CLOCKS[countryOf(number) ?? '']?.split(' ') ?? []
export const everyClock = () => Object.values(CLOCKS).flatMap((one) => one.split(' '))

/** `from` and `to` are what the clocks there show, the same where there is one. `night`: they sleep, or some of the country does. */
export interface There { zones: string[]; from: number; to: number; night: 'no' | 'some' | 'all'; /** Which of its clocks is theirs is not known. */ ask: boolean }
export interface Theirs { phone?: string; zone?: string }
type Has = Pick<Box, 'one' | 'all'>

/** Where the house itself is rung: its own number, else the country of its clock. Whoever lives there needs no second clock. */
function home(box: Has): string | undefined {
  const own = box.all('site').flatMap((one) => [one.phone, ...(one.shop?.areas ?? []).map((area) => area.phone)]).find((one) => one && /^\s*(\+|00)/.test(one)), zone = box.one('house', 'house')?.zone
  return own ? countryOf(digits(own).replace(/^00/, '')) : zone ? Object.entries(CLOCKS).find(([, zones]) => zones.split(' ').includes(zone))?.[0] : undefined
}
/** Their clock, or nothing when it says the same as ours, they are at home here, or their number does not say where they are. */
export function thereOf(box: Has, who: Theirs, now = Date.now()): There | undefined {
  const ours = wall(now, box.one('house', 'house')?.zone ?? ''), number = who.phone ? digits(numberOf(box, who.phone)) : '', zones = who.zone ? [who.zone] : countryOf(number) === home(box) ? [] : clocksOf(number), all = zones.map((zone) => wall(now, zone)).sort((a, z) => a - z), slept = all.filter(isNight).length
  if (!all.length || all.every((one) => one === ours)) return undefined
  return { zones, from: all[0]!, to: all.at(-1)!, night: slept === all.length ? 'all' : slept ? 'some' : 'no', ask: all[0] !== all.at(-1) }
}
/** The talk with whoever has this number: what is written down of where they are stands there. */
export const talkOf = (box: Has, phone: string): Thread | undefined => { const one = digits(numberOf(box, phone)); return one ? box.all('thread').filter((each) => each.who.phone === one).sort((a, z) => z.at - a.at)[0] : undefined }

/** The first full hour in which it is day there (nine to eight) and we are open; without such an hour, their next morning. */
export function goodHour(house: House | undefined, zone: string, now = Date.now()): number {
  const first = Math.ceil((now + 30 * MINUTE) / HOUR) * HOUR, day = (at: number) => { const hour = new Date(wall(at, zone)).getUTCHours(); return hour >= 9 && hour < 20 }
  for (let at = first; at < first + 7 * DAY; at += HOUR) if (day(at) && isOpen(house, at)) return at
  const shown = wall(now, zone), nine = wallOf(keyOf(shown)) + 9 * HOUR
  return fromWall(nine > shown ? nine : nine + DAY, zone)
}
/** Said in their language of the clock: the hour is theirs first, ours after it. */
export function mayIRing(box: Has, there: There, lang: Lang, say: (shown: number, day: boolean) => string, now = Date.now()): string {
  const vi = lang === 'vi', house = box.one('house', 'house')
  if (there.ask) return vi ? 'Bạn đang ở thành phố nào ạ? Mình muốn gọi vào giờ tiện cho bạn.' : 'Which city are you in? I would like to ring you at an hour that suits you.'
  const at = goodHour(house, there.zones[0]!, now), shown = wall(at, there.zones[0]!), here = wall(at, house?.zone ?? ''), theirs = say(shown, true), ours = say(here, keyOf(shown) !== keyOf(here))
  return vi ? `Mình gọi cho bạn ${theirs}, theo giờ của bạn, được không? (Bên mình là ${ours})` : `May I ring you on ${theirs}, your time? (${ours} here)`
}
/** "America/Los_Angeles" is Los Angeles. */
export const cityOf = (zone: string) => zone.split('/').at(-1)!.replaceAll('_', ' ')
