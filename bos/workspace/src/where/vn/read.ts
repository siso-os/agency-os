// origin: a partner's own reading of addresses, taken over as code. An address in Vietnam as somebody types it, in the old names or the new ones: which ward and
// which province it is in now. It offers, a person decides. Pure: no address is kept and none is sent anywhere.
import { fold } from '../../base/fold.ts'
import type { Reading } from '../read.ts'
import { UNITS } from './units.ts'
import { WERE } from './were.ts'

export interface Found { province?: { id: string; name: string }; ward?: { id: string; name: string }; /** One reading, and every part of it stands in the text. */ sure: boolean; /** `new`: it names a ward of today. `old`: one from before. `province`: no more than that. */ by: 'new' | 'old' | 'province' | 'none'; /** The house and the street. */ rest: string }
/** Small letters without marks, and one space for everything else. */
export const flat = (text: string): string => fold(text).replace(/[^a-z0-9]+/g, ' ').trim()

const PROVINCE = /^(thanh pho|tinh) /, WARD = /^(phuong|xa|dac khu|thi tran) /, DISTRICT = /^(quan|huyen|thi xa|thanh pho) /
const bareOf = (key: string, kind: RegExp) => key.replace(kind, ''), isNumber = (key: string) => /^[0-9]+$/.test(key)
/** What people write for a province. */
const SHORT: Record<string, string> = { 'tp hcm': 'ho chi minh', tphcm: 'ho chi minh', hcm: 'ho chi minh', hcmc: 'ho chi minh', 'sai gon': 'ho chi minh', 'tp ho chi minh': 'ho chi minh', 'tp hn': 'ha noi', hn: 'ha noi', 'tp ha noi': 'ha noi', 'tp da nang': 'da nang', 'tp hai phong': 'hai phong', 'tp can tho': 'can tho', 'tp hue': 'hue', 'thua thien hue': 'hue' }
/** "p 7", "q5", "tx" written out. */
const long = (text: string) => ` ${flat(text)} `.replace(/ (p|q)(\d+)(?= )/g, (_, one: string, n: string) => ` ${one === 'p' ? 'phuong' : 'quan'} ${n}`).replace(/ p (?=[a-z0-9])/g, ' phuong ').replace(/ q (?=[a-z0-9])/g, ' quan ').replace(/ tx (?=[a-z])/g, ' thi xa ').replace(/ tt (?=[a-z])/g, ' thi tran ').replace(/ h (?=[a-z])/g, ' huyen ').replace(/ tp (?=[a-z])/g, ' thanh pho ').trim()
type Key = [whole: string, bare: string]
const keyOf = (name: string, kind: RegExp): Key => [flat(name), bareOf(flat(name), kind)]
const PROVINCES = UNITS.all.map(({ id, name }) => ({ id, name, key: bareOf(flat(name), PROVINCE) })), WARDS = UNITS.all.flatMap(({ id: province, wards }) => wards.map(([id, name]) => ({ id, name, province, key: keyOf(name, WARD) }))), wardBy = new Map(WARDS.map((one) => [one.id, one])), provinceBy = new Map(PROVINCES.map((one) => [one.id, one]))
const OLD = WERE.map(([province, district, ward, now, guessed]) => ({ province: keyOf(province, PROVINCE), district: keyOf(district, DISTRICT), ward: keyOf(ward, WARD), now, guessed: guessed === 1 }))

const has = (text: string, key: string) => key.length > 0 && ` ${text} `.includes(` ${key} `)
/** The same, unless one letter follows: "Tân Thới B" is another ward than "Tân Thới". */
const hasWard = (text: string, key: string) => key.length > 0 && new RegExp(`(?:^| )${key}(?! [a-z](?: |$))(?= |$)`).test(text)
/** A name stands there when it is written whole, or when a part between two commas is just the name. A number alone never is one. */
const names = (text: string, parts: string[], [whole, bare]: Key, stands = has) => stands(text, whole) || (!isNumber(bare) && bare.length > 0 && parts.includes(bare))
function provinceIn(text: string) {
  let best: (typeof PROVINCES)[number] | undefined, at = -1, size = 0
  const look = (key: string, one: (typeof PROVINCES)[number]) => { const i = ` ${text} `.lastIndexOf(` ${key} `); if (i >= 0 && (i > at || (i === at && key.length > size))) { best = one; at = i; size = key.length } }
  for (const one of PROVINCES) look(one.key, one)
  for (const [short, key] of Object.entries(SHORT)) { const one = PROVINCES.find((each) => each.key === key); if (one) look(short, one) }
  return best
}
const restOf = (text: string, gone: Set<string>) => text.split(/[,;\n]/).map((one) => one.trim()).filter((one) => { const key = long(one); return key && !gone.has(key) && !gone.has(bareOf(bareOf(key, WARD), DISTRICT)) && key !== 'viet nam' }).join(', ')
const only = <T,>(all: T[]): T | undefined => (new Set(all).size === 1 ? all[0] : undefined), nameOf = (id: string | undefined) => { const one = provinceBy.get(id ?? ''); return one && { id: one.id, name: one.name } }

export function find(text: string): Found {
  const whole = long(text), parts = text.split(/[,;\n]/).map(long).filter(Boolean); if (!whole) return { sure: false, by: 'none', rest: '' }
  const province = provinceIn(whole), gone = new Set(province ? [province.key, `tinh ${province.key}`, `thanh pho ${province.key}`, ...Object.keys(SHORT).filter((one) => SHORT[one] === province.key)] : [])
  // A ward from before with its district. The ward is looked for in what is left without the district: "xã Nghĩa Lộ" stands inside "thị xã Nghĩa Lộ".
  const past = (one: (typeof OLD)[number]) => (has(whole, one.district[0]) ? ` ${whole} `.replace(` ${one.district[0]} `, ' | ').trim() : whole), score = (one: (typeof OLD)[number]) => Number(hasWard(past(one), one.ward[0])) + Number(has(whole, one.district[0]))
  const fit = OLD.filter((one) => names(whole, parts, one.district) && names(past(one), parts, one.ward, hasWard)), top = Math.max(0, ...fit.map(score)), best = fit.filter((one) => score(one) === top)
  if (best.length) {
    const inIt = best.filter((one) => !province || wardBy.get(one.now)?.province === province.id), said = inIt.filter((one) => names(whole, parts, one.province)), all = said.length ? said : inIt, id = only(all.map((one) => one.now)), ward = wardBy.get(id ?? '')
    const less = new Set([...gone, ...all.flatMap((one) => [...one.ward, ...one.district, ...one.province])])
    if (ward) return { province: nameOf(ward.province)!, ward: { id: ward.id, name: ward.name }, sure: (!!province || said.length > 0) && !all.some((one) => one.guessed), by: 'old', rest: restOf(text, less) }
    const one = nameOf(only(all.map((each) => wardBy.get(each.now)!.province))); if (one) return { province: one, sure: false, by: 'province', rest: restOf(text, less) }
  }
  // The province it ends in may be gone: the one it went into stands for it, and a ward is looked for in there.
  const ends = parts.at(-1)!, old = province ? [] : OLD.filter((one) => one.province.includes(ends)), into = nameOf(only(old.map((one) => wardBy.get(one.now)!.province))), within = province?.id ?? into?.id, before = into ? parts.slice(0, -1) : parts, by = into ? 'old' : 'new'
  if (into) for (const key of old[0]!.province) gone.add(key)
  // A ward of today. Its bare name counts only as one part of several: alone it is sooner a province.
  const said = into ? before.join(' | ') : whole, now = WARDS.filter((one) => (!within || one.province === within) && names(said, parts.length > 1 ? before : [], one.key, hasWard)).sort((a, z) => z.key[0].length - a.key[0].length), longest = now.filter((one) => one.key[0].length === now[0]!.key[0].length)
  if (longest.length === 1) { const one = longest[0]!, less = new Set([...gone, ...one.key]); return { province: nameOf(one.province)!, ward: { id: one.id, name: one.name }, sure: !!within && !/(^| )(quan|huyen|thi xa) /.test(whole), by, rest: restOf(text, less) } }
  if (province) return { province: nameOf(province.id)!, sure: false, by: 'province', rest: restOf(text, gone) }
  if (into) return { province: into, sure: false, by: 'old', rest: restOf(text, gone) }
  return { sure: false, by: 'none', rest: text.trim() }
}
/** What the address is called today, where the names in it are not those any more. */
export function read(text: string): Reading | undefined {
  const { province, ward, sure, by, rest } = find(text); if (!province || by === 'none' || by === 'new') return undefined
  if (by === 'province' && provinceIn(long(text))) return undefined
  const now = [rest, ward?.name, province.name].filter(Boolean).join(', '); return flat(now) === flat(text) ? undefined : { now, sure }
}
