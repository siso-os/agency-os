// Our own drawings: every one of them can be drawn, wears the house's colours and nothing else, says what it is or keeps quiet,
// and is found by name in the parts' list. And one scale for the whole app: nobody types a size of their own.
import { existsSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { createElement as h, type FunctionComponent } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { AWARD_NAMES, Award } from '../src/awards/index.ts'
import { PART_ENTRIES } from '../src/catalogue.ts'
import { CREW_ROLES, CREW_STATES, Crew } from '../src/crew/index.ts'
import { COVER_GROUNDS, DRAWN_GROUNDS, GROUND_NAMES, Ground } from '../src/grounds/index.ts'
import { MOVE_SLUGS, TURN_PAIRS, TurnIcon } from '../src/icon-moves/index.ts'
import { MOMENTS, Moment, WAITINGS, Waiting } from '../src/moments/index.ts'
import { CREW_NAMES, DRAWN_ENTRIES } from '../src/parts/drawn-catalogue.ts'
import { Building, ROOM_IDS, Room } from '../src/rooms/index.ts'
import { CLAY_NAMES, ClaySpot, MachinedObject, OBJECT_NAMES, SCENERY_NAMES, Scenery } from '../src/scenery/index.ts'
import * as icons from '../src/icons/index.ts'
import { namedIcons } from '../vite.mjs'
import { onScale } from '../bin/one-scale.mjs'

const draw = (part: unknown, props: object) => renderToStaticMarkup(h(part as FunctionComponent<object>, props))
const every: [string, string][] = [
  ...SCENERY_NAMES.map((name): [string, string] => [`scenery ${name}`, draw(Scenery, { name })]),
  ...[...DRAWN_GROUNDS, ...COVER_GROUNDS].map((name): [string, string] => [`ground ${name}`, draw(Ground, { name })]),
  ...MOMENTS.map((name): [string, string] => [`moment ${name}`, draw(Moment, { name, still: true })]),
  ...WAITINGS.map((name): [string, string] => [`waiting ${name}`, draw(Waiting, { name, delay: 0 })]),
  ...AWARD_NAMES.map((name): [string, string] => [`award ${name}`, draw(Award, { name })]),
  ...CREW_ROLES.flatMap((role) => [false, true].map((bust): [string, string] => [`crew ${role}${bust ? ' bust' : ''}`, draw(Crew, { role, bust })])),
  ...ROOM_IDS.map((room): [string, string] => [`room ${room}`, draw(Room, { room })]),
  ...OBJECT_NAMES.map((name): [string, string] => [`object ${name}`, draw(MachinedObject, { name })]),
  ...CLAY_NAMES.map((name): [string, string] => [`clay ${name}`, draw(ClaySpot, { name })]),
]
/** A colour that is not one of the look's: typed by hand, it stays blue in a green house. */
const TYPED = /(?:fill|stroke|stop-color|flood-color|color|background)\s*[=:]\s*"?\s*(#[0-9a-f]{3,8}\b|(?:rgb|hsl)a?\([^)v]*\))/i

describe('the drawn families', () => {
  it.each(every)('%s can be drawn, in the colours of the house', (_, markup) => {
    expect(markup.length).toBeGreaterThan(200)
    expect(TYPED.exec(markup)?.[1]).toBeUndefined()
    expect(markup).not.toMatch(/NaN|undefined|\[object/)
  })
  it.each(every)('%s says what it is, or that it is only a picture', (_, markup) => { expect(markup).toMatch(/aria-hidden="true"|role="(img|status)"|aria-label="[^"]+"/) })
  it('no two of one family are the same drawing', () => { const bare = every.map(([name, markup]) => `${name.split(' ')[0]}${markup.replace(/ (?:id|aria-label|data-[a-z-]+)="[^"]*"/g, '')}`); expect(new Set(bare).size).toBe(bare.length) })
  it('a figure looks another way in each state', () => { for (const role of CREW_ROLES) expect(new Set(CREW_STATES.map((state) => draw(Crew, { role, state }))).size, role).toBe(CREW_STATES.length) })
  it('a house of rooms names each room that is in it', () => {
    const markup = draw(Building, { rooms: ROOM_IDS.slice(0, 5).map((id) => ({ id, room: id, name: `Room ${id}`, state: 'busy', people: 2 })) })
    for (const id of ROOM_IDS.slice(0, 5)) expect(markup).toContain(`Room ${id}`)
  })
})
describe('found by name', () => {
  const art = new URL('../../showroom/src/site/art.tsx', import.meta.url)
  it('has its own page on the parts site, family by family', ({ skip }) => {
    if (!existsSync(art)) skip('The private showroom is absent from standalone copies')
    const page = readFileSync(art, 'utf8')
    expect([...page.matchAll(/^ {2}\{ id: '([\w-]+)', name: '[^']+', line: /gm)].map((one) => one[1]).sort()).toEqual(DRAWN_ENTRIES.map((one) => one.id).sort())
  })
  it('stands in the parts’ list, every drawing by its own name', () => {
    expect([...CREW_NAMES].sort()).toEqual([...CREW_ROLES].sort())
    const said = DRAWN_ENTRIES.map((one) => one.summary).join(' ')
    for (const name of [...SCENERY_NAMES, ...GROUND_NAMES, ...MOMENTS, ...WAITINGS, ...AWARD_NAMES, ...CREW_ROLES, ...ROOM_IDS]) expect(said).toContain(name)
    expect(new Set(PART_ENTRIES.map((one) => one.id)).size).toBe(PART_ENTRIES.length)
  })
})
describe('icons that move', () => {
  const slugs = new Set(Object.keys(icons).map((name) => name.replace(/([a-z])([A-Z0-9])/g, '$1-$2').replace(/([0-9])([A-Z])/g, '$1-$2').toLowerCase()))
  it('the build gives each icon its name, and leaves everything else alone', () => {
    expect(namedIcons("export const CheckCheck = /* @__PURE__ */ draw('M1 1')\n")).toContain("named('check-check'")
    expect(namedIcons('const other = draw()\n')).toBe('const other = draw()\n')
  })
  it('every move is for an icon there is', () => { expect(MOVE_SLUGS.filter((slug) => !slugs.has(slug))).toEqual([]) })
  it.each(TURN_PAIRS.map((one) => [one.id, one] as const))('%s shows another drawing once it has turned', (_, one) => { expect(draw(TurnIcon, { from: one.from, to: one.to, on: true })).not.toBe(draw(TurnIcon, { from: one.from, to: one.to, on: false })) })
})
describe('one scale', () => {
  it('puts a typed size, weight and corner on the look’s own', () => {
    const { css, off } = onScale('.a { font-size: 13.5px; font-weight: 650; border-radius: 11px }') as { css: string; off: unknown[] }
    expect(css).toMatch(/--sys-text-sm.*--sys-weight-display.*--sys-radius-field/s); expect(off).toHaveLength(3)
    expect((onScale(css) as { off: unknown[] }).off).toHaveLength(0)
  })
  it('has nothing off it in the whole app', () => { expect(execFileSync(process.execPath, ['bos/bin/one-scale.mjs'], { cwd: fileURLToPath(new URL('../..', import.meta.url)), encoding: 'utf8' })).toContain('nothing is off it') })
})
