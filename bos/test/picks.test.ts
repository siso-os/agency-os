// Every part picked by hand has a home here, or says plainly that it has none. The table lives beside the picks, outside
// the shipped kit; where that folder is absent (an install) there is nothing to check.
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { BANK } from '../src/catalogue.ts'
import { CHART_FOR, CHOSEN } from '../src/chosen.ts'

const curated = new URL('../../../ui/catalogue/curated/', import.meta.url), table = new URL('homes.json', curated)
interface Home { n: number; pick: string; signal: string; home: string | null; fit?: 'same' | 'near' }
describe.skipIf(!existsSync(table))('the hand-picked parts', () => {
  const { picks, charts } = JSON.parse(existsSync(table) ? readFileSync(table, 'utf8') : '{"picks":[],"charts":[]}') as { picks: Home[]; charts: { for: string; chosen: string; home: string }[] }
  const bank = new Set(BANK.map((entry) => entry.id)), base = new Set(readdirSync(new URL('../../ui/src/', import.meta.url))), frame = readFileSync(new URL('../../bos/src/frame/index.ts', import.meta.url), 'utf8')
  const stands = (home: string) => { const [where, id] = home.split(':') as [string, string]; return where === 'bos' ? bank.has(id) : where === 'ui' ? base.has(id) : where === 'frame' && frame.includes(id) }
  it('lists every pick once, with the signal it was given', () => {
    const given = readFileSync(new URL('picks.jsonl', curated), 'utf8').trim().split('\n').map((line) => JSON.parse(line) as { n: number; author: string; slug: string; signal: string })
    expect(picks.map(({ n, pick, signal }) => `${n} ${pick} ${signal}`).sort()).toEqual(given.map(({ n, author, slug, signal }) => `${n} ${author}/${slug} ${signal}`).sort())
  })
  it('has every home it names', () => { expect([...picks.map((one) => one.home), ...charts.map((one) => one.home)].filter((home) => home !== null && !stands(home))).toEqual([]) })
  it('gives every starred and loved pick the part itself, not one like it', () => { expect(picks.filter((one) => (one.signal === 'star' || one.signal === 'love') && one.fit !== 'same').map((one) => one.pick)).toEqual([]) })
  it('tells an agent the same: the door marks exactly these', () => {
    const wanted = [...picks.filter((one) => one.home?.startsWith('bos:') && one.fit === 'same' && ['star', 'love', 'good'].includes(one.signal)).map((one) => one.home!), ...charts.map((one) => one.home)].filter((home) => home.startsWith('bos:')).map((home) => home.slice(4))
    expect([...CHOSEN].sort()).toEqual([...new Set(wanted)].sort())
    expect(CHART_FOR.map(([, id]) => `bos:${id}`)).toEqual(charts.map((one) => one.home))
  })
})
