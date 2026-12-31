#!/usr/bin/env node
// origin: siso build. Writes `workspace/src/base/sky/places.ts`: where each time zone's city lies, from the public domain tz database.
// Run it when a new zone is wanted: `node bos/bin/zone-places.mjs [/usr/share/zoneinfo]`.
import { readFileSync, writeFileSync } from 'node:fs'

const from = process.argv[2] ?? '/usr/share/zoneinfo'
const angle = (said) => { const digits = said.slice(1), wide = digits.length > 5 ? digits.length - 4 : digits.length - 2, deg = +digits.slice(0, wide), min = +digits.slice(wide, wide + 2); return (said[0] === '-' ? -1 : 1) * Math.round((deg + min / 60) * 10) / 10 }
const spots = new Map(), regions = new Map()
for (const line of readFileSync(`${from}/zone1970.tab`, 'utf8').split('\n')) {
  if (!line || line[0] === '#') continue
  const [, at, zone] = line.split('\t'), [, lat, lng] = at.match(/^([+-]\d+)([+-]\d+)$/)
  spots.set(zone, [angle(lat), angle(lng)])
}
// A country's own zone that is the same clock as its neighbour's is in the older table, with its own city.
for (const line of readFileSync(`${from}/zone.tab`, 'utf8').split('\n')) {
  if (!line || line[0] === '#') continue
  const [, at, zone] = line.split('\t'), [, lat, lng] = at.match(/^([+-]\d+)([+-]\d+)$/)
  if (!spots.has(zone)) spots.set(zone, [angle(lat), angle(lng)])
}
// Older names (Asia/Saigon, Asia/Calcutta): browsers still answer with them.
for (const line of readFileSync(`${from}/tzdata.zi`, 'utf8').split('\n')) {
  const [kind, target, alias] = line.split(' ')
  if (kind === 'L' && alias.includes('/') && !alias.startsWith('Etc/') && spots.has(target) && !spots.has(alias)) spots.set(alias, spots.get(target))
}
for (const [zone, [lat, lng]] of [...spots].sort(([a], [b]) => (a < b ? -1 : 1))) {
  const cut = zone.indexOf('/'), region = zone.slice(0, cut)
  regions.set(region, [...(regions.get(region) ?? []), `${zone.slice(cut + 1)} ${lat} ${lng}`])
}
const out = `// Written by bin/zone-places.mjs from the public domain tz database (zone1970.tab, zone.tab). Do not edit by hand.
import type { Spot } from './sun.ts'

const TABLE = \`
${[...regions].map(([region, list]) => `${region}/${list.join('|')}`).join('\n')}\`
let spots: Map<string, Spot> | undefined
/** Where the city of a time zone lies. Nothing for a zone that is no place, such as UTC. */
export function placeOf(zone: string): Spot | undefined {
  spots ??= new Map(TABLE.trim().split('\\n').flatMap((line) => { const cut = line.indexOf('/') + 1; return line.slice(cut).split('|').map((one): [string, Spot] => { const [name, lat, lng] = one.split(' '); return [line.slice(0, cut) + name, { lat: +lat!, lng: +lng! }] }) }))
  return spots.get(zone)
}
`
writeFileSync(new URL('../workspace/src/base/sky/places.ts', import.meta.url), out)
console.log(`${spots.size} places, ${out.length} bytes`)
