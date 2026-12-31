// origin: siso build. Staff resources use the calendar itself. The server checks the whole proposed change in its write turn.
import type { Change } from '../base/model.ts'
import type { ServerHere } from '../base/server-kind.ts'
import { DAY, HOUR, MINUTE, dayIn, fromWall, wall, wallOf, zoneOf } from './clock.ts'
import { without } from './free.ts'
import { resourceKinds, type Day, type Resource } from './kinds.ts'

export const newResource = (id: string): Resource => ({ id, name: '', code: '', kind: 'room', active: true, capacity: 6, buffer: 0, hours: '07:00-22:00', ahead: 60, maxHours: 8 })
const range = (n: number, from: number, to: number) => Number.isSafeInteger(n) && n >= from && n <= to
const validHours = /^([01]\d|2[0-3]):[0-5]\d-(([01]\d|2[0-3]):[0-5]\d|24:00)$/
export const validResource = (r: Resource) => typeof r.name === 'string' && !!r.name.trim() && typeof r.code === 'string' && !!r.code.trim()
  && typeof r.active === 'boolean' && resourceKinds.includes(r.kind) && range(r.capacity, 1, Number.MAX_SAFE_INTEGER)
  && [r.description, r.location].every(v => v === undefined || typeof v === 'string')
  && (r.allowPastCancel === undefined || typeof r.allowPastCancel === 'boolean')
  && range(r.buffer, 0, 120) && range(r.maxHours, 1, 24) && range(r.ahead, 1, 365)
  && (r.hours === '' || (typeof r.hours === 'string' && validHours.test(r.hours) && r.hours.slice(0,5) < r.hours.slice(6)))
export const hm = (at: number, zone: string) => new Date(wall(at, zone)).toISOString().slice(11,16)
export const localTime = (day: string, time: string, zone: string) => fromWall(Date.parse(`${day}T${time}:00Z`), zone)
const opening = (r: Resource, day: string, zone: string) => ({
  from: localTime(day, r.hours.slice(0,5) || '00:00', zone), until: localTime(day, r.hours.slice(6) || '24:00', zone),
})
const live = (days: readonly Day[], r: Resource) => days.filter(d => d.resource === r.id && !d.cancelled)
export function gaps(r: Resource, days: readonly Day[], day: string, zone: string, now: number, minutes: number) {
  if (!r.active || minutes > r.maxHours * 60) return []
  const { from, until } = opening(r, day, zone), pad = r.buffer * MINUTE
  const taken = live(days, r).filter(d => d.start < until + pad && d.end + pad > from).map(d => ({ from: d.start - pad, until: d.end + pad }))
  return without([{from: Math.max(from, Math.ceil(now / MINUTE) * MINUTE), until}], taken)
    .filter(s => s.until - s.from >= minutes * MINUTE && s.from <= now + r.ahead * DAY)
}
export function minutesByHour(r: Resource, days: readonly Day[], day: string, zone: string) {
  const booked = live(days,r), start = wallOf(day)
  const bounds = Array.from({length:25}, (_, i) => fromWall(start + i * HOUR, zone))
  return bounds.slice(0,24).map((from, i) => Math.min(60, booked.reduce((n,d) =>
    n + Math.max(0, Math.min(bounds[i+1]!, d.end) - Math.max(from, d.start)) / MINUTE, 0)))
}
export function statusNow(r: Resource, days: readonly Day[], now: number) {
  const next = live(days,r).filter(d => d.end > now).sort((a,b) => a.start - b.start)[0]
  return next && next.start <= now ? { inUse: true, until: next.end } : { inUse: false, until: next?.start ?? null }
}
type Problem = { status: number; words: [string, string] }
const error = (en: string, vi: string, status = 400): Problem => ({ status, words: [en, vi] })
export function fit(here: ServerHere, d: Day, now: number): Problem | undefined {
  const r = here.one('resource', d.resource)
  if (!r?.active) return error('This resource is unavailable.', 'Tài nguyên này không có sẵn.')
  if (!range(d.attendees ?? 0,1,r.capacity)) return error(`Capacity is ${r.capacity}.`, `Sức chứa là ${r.capacity}.`)
  if (!Number.isSafeInteger(d.start) || !Number.isSafeInteger(d.end) || d.end <= d.start || d.end - d.start > r.maxHours * HOUR ||
      d.start < now - 5 * MINUTE || d.start > now + r.ahead * DAY)
    return error(`Choose a future time within ${r.ahead} days, up to ${r.maxHours} hours.`, `Chọn thời gian trong ${r.ahead} ngày tới, tối đa ${r.maxHours} giờ.`)
  const zone = zoneOf(here), day = dayIn(d.start, zone), {from, until} = opening(r,day,zone)
  if (d.start < from || d.end > until) return error(`Stay within one day ${r.hours}.`, `Chọn giờ trong một ngày ${r.hours}.`)
  const pad = r.buffer * MINUTE
  const taken = live(here.all('day'), r).find(other => other.id !== d.id && d.start < other.end + pad && other.start < d.end + pad)
  if (taken) {
    const when = `${dayIn(taken.start,zone)} ${hm(taken.start,zone)}–${hm(taken.end,zone)}`, who = here.one('person',taken.by)?.name ?? taken.by
    return error(`${r.name} booked by ${who} · ${when} · ${r.buffer} min between bookings`, `${r.name} do ${who} đặt · ${when} · cách nhau ${r.buffer} phút`, 409)
  }
}
export function bookingError(here: ServerHere, changes: Change[], now: number): Problem | undefined {
  for (const change of changes) {
    if (change.of === 'resource') {
      const r = change.now as Resource | null
      if (!r || !validResource(r)) return error('Check the resource settings.', 'Kiểm tra cài đặt tài nguyên.')
      if (here.all('resource').some(other => other.id !== r.id && String(other.code).trim().toUpperCase() === r.code.trim().toUpperCase()))
        return error('This code is in use.', 'Mã này đã được dùng.', 409)
    }
    if (change.of !== 'day') continue
    const d = change.now as Day | null, was = change.was as Day | null
    if (!d?.resource) continue
    if (d.cancelled) {
      if (!was || (was.end <= now && !here.one('resource', was.resource)?.allowPastCancel))
        return error('Past bookings cannot be cancelled.', 'Không thể huỷ lịch đã qua.', 403)
      continue
    }
    if (was && was.end <= now) return error('This booking has ended.', 'Lịch này đã kết thúc.', 403)
    if (d.repeat || d.all || d.books || d.of || typeof d.title !== 'string' || !d.title.trim() ||
        !Array.isArray(d.people) || d.people.length !== 1 || d.people[0] !== d.by)
      return error('Give the booking a title and one time.', 'Ghi tên và chọn một khung giờ.')
    const bad = fit(here, d, now)
    if (bad) return bad
  }
}
