// Gathered modules: once a module declares its own kinds, no central list may name it again,
// its server rules stay out of the page import graph, its late words/rules stay off the first page,
// and every central lookup carries it.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { modulesFor } from '../workspace/src/all.tsx'
import { asksFor } from '../workspace/src/asks.ts'
import { GATHERED_KINDS, type GatheredAskId, type GatheredFindId, type GatheredKind, type GatheredLinkedKind, type GatheredPageModule } from '../workspace/src/base/gather.ts'
import { GATHERED_MODULE_IDS, gatheredLine } from '../workspace/src/base/gather-said.ts'
import { defineModuleKinds, type AskModuleId, type FindModuleId, type PageModuleKey } from '../workspace/src/base/kind.ts'
import { hrefOf, nameOf } from '../workspace/src/base/links.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { KINDS } from '../workspace/src/base/model.ts'
import { findsIn, startsIn } from '../workspace/src/finds.tsx'
import { EN, VI } from '../workspace/src/hands/told.ts'
import { FEW } from '../workspace/src/own/block.ts'
import { PAGES } from '../workspace/src/roles/came.ts'
import { PAGE, PART } from '../workspace/src/roles/things.ts'
import { gatheredForget, gatheredSees, gatheredWrites } from '../workspace/src/server-kinds.ts'
import { gatheredWalk } from './walk-kinds.ts'
import { WALL } from '../workspace/src/trade/hush.ts'

const SRC = resolve(import.meta.dirname, '../workspace/src')
const TEST = resolve(import.meta.dirname, '../test')
const read = (root: string, file: string) => readFileSync(join(root, file), 'utf8')
const stripComments = (text: string) => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

/** Runtime import edges from a file (excluding `import type` / `export type`), skipping the lazy `roles/as.ts -> roles/open.ts` preview.
 *  When `followDynamic` is false, walks only static imports/re-exports (what lands on the first page). */
function reach(entries: string[], followDynamic = true): Set<string> {
  const seen = new Set<string>(), queue = [...entries]
  const pattern = followDynamic
    ? /(?:from\s+|import\s*\(\s*|import\s+)(['"])(\.[^'"\n]+)\1/g
    : /(?:from\s+|import\s+)(['"])(\.[^'"\n]+)\1/g
  while (queue.length) {
    const file = queue.pop()!
    if (seen.has(file) || !existsSync(file)) continue
    seen.add(file)
    const code = stripComments(readFileSync(file, 'utf8')).replace(/^\s*(?:import|export)\s+type\b.*$/gm, '')
    for (const match of code.matchAll(pattern)) {
      const target = match[2]!
      if (file.endsWith('/roles/as.ts') && target === './open.ts') continue
      const base = resolve(dirname(file), target)
      const found = ['', '.ts', '.tsx', '/index.ts', '/index.tsx'].map((end) => base + end).find((one) => /\.(tsx?|mjs)$/.test(one) && existsSync(one))
      if (found && found.startsWith(SRC)) queue.push(found)
    }
  }
  return seen
}

describe('gathered modules', () => {
  it('stop the old way: no gathered module or kind stands in the central lists', () => {
    const slice = (text: string, start: RegExp, end: RegExp) => {
      const a = start.exec(text)
      if (!a) return ''
      const rest = text.slice(a.index)
      const z = end.exec(rest)
      return z ? rest.slice(0, z.index + z[0].length) : rest
    }
    const model = stripComments(read(SRC, 'base/model.ts'))
    const links = stripComments(read(SRC, 'base/href.ts'))
    const sight = stripComments(read(SRC, 'server/sight.ts'))
    const forget = stripComments(read(SRC, 'server/forget.ts'))
    const may = stripComments(read(SRC, 'hands/may.ts'))
    const speaks = stripComments(read(SRC, 'hands/speaks.ts'))
    const told = stripComments(read(SRC, 'hands/told.ts'))
    const where = stripComments(read(SRC, 'hands/where.ts'))
    const things = stripComments(read(SRC, 'roles/things.ts'))
    const worth = stripComments(read(SRC, 'chat/worth.ts'))
    const hush = stripComments(read(SRC, 'trade/hush.ts'))
    const walk = stripComments(read(TEST, 'workspace-walk.test.ts'))

    const kindLists: [string, string][] = [
      ['base/model.ts BaseKinds', slice(model, /interface BaseKinds \{/, /\}/)],
      ['base/model.ts BASE_KINDS', slice(model, /const BASE_KINDS/, /\]/)],
      ['base/model.ts Notice', /export interface Notice \{[^\n]*/.exec(model)?.[0] ?? ''],
      ['base/links.ts On', /export type On = \{[^\n]*/.exec(links)?.[0] ?? ''],
      ['server/sight.ts BASE_SEES', slice(sight, /const BASE_SEES:/, /^\}/m)],
      ['server/sight.ts writes', slice(sight, /const writes =/, /^\}\)/m)],
      ['server/forget.ts KIND_OF', /const KIND_OF:[^\n]*/.exec(forget)?.[0] ?? ''],
      ['hands/may.ts ABOUT', /const ABOUT:[^\n]*/.exec(may)?.[0] ?? ''],
      ['hands/speaks.ts SAYS', slice(speaks, /const SAYS:/, /^\}/m)],
      ['hands/told.ts EN', slice(told, /export const EN:/, /^\}/m)],
      ['hands/told.ts VI', slice(told, /export const VI:/, /^\}/m)],
      ['hands/where.ts switch', slice(where, /switch \(of\)/, /^  \}/m)],
      ['roles/things.ts PART', slice(things, /export const PART:/, /^\}/m)],
      ['chat/worth.ts COMES_TO', slice(worth, /const COMES_TO:/, /^\}/m)],
      ['trade/hush.ts WALL', slice(hush, /export const WALL:/, /^\}/m)],
      ['workspace-walk.test.ts HELD', slice(walk, /const HELD:/, /^\}/m)],
    ]
    const moduleLists: [string, string][] = [
      ['all.tsx', stripComments(read(SRC, 'all.tsx'))],
      ['asks.ts', stripComments(read(SRC, 'asks.ts'))],
      ['finds.tsx', stripComments(read(SRC, 'finds.tsx'))],
      ['own/block.ts FEW', /export const FEW:[^\n]*/.exec(stripComments(read(SRC, 'own/block.ts')))?.[0] ?? ''],
      ['roles/came.ts PAGES', /export const PAGES =[^\n]*/.exec(stripComments(read(SRC, 'roles/came.ts')))?.[0] ?? ''],
      ['roles/things.ts PAGE', /export const PAGE:[^\n]*/.exec(things)?.[0] ?? ''],
      ['roles/things.ts ALWAYS', /export const ALWAYS =[^\n]*/.exec(things)?.[0] ?? ''],
      ['shell/rows.ts PARTS', slice(stripComments(read(SRC, 'shell/rows.ts')), /const PARTS =/, /^\]/m)],
      ['settings/places.tsx WALL', slice(stripComments(read(SRC, 'settings/places.tsx')), /const WALL:/, /^\)/m)],
    ]
    const hits: string[] = []
    for (const kind of GATHERED_KINDS) {
      const keyRe = new RegExp(`(?:^|[{,\\s])${kind}:|'${kind}(?:\\.[a-z]+)?'|"${kind}"`, 'm')
      for (const [label, body] of kindLists) {
        if (label.startsWith('workspace-walk')) {
          if (new RegExp(`^\\s*${kind}:`, 'm').test(body)) hits.push(`${label} names kind "${kind}"`)
        } else if (label.startsWith('hands/where')) {
          if (new RegExp(`case '${kind}':`).test(body)) hits.push(`${label} names kind "${kind}"`)
        } else if (label.startsWith('hands/told.ts')) {
          if (new RegExp(`'${kind}\\.[a-z]+'\\s*:`).test(body)) hits.push(`${label} names kind "${kind}"`)
        } else if (label === 'server/sight.ts writes') {
          if (new RegExp(`^  ${kind}:|,\\s*${kind}:\\s*(?:touched|made|\\()`, 'm').test(body)) hits.push(`${label} names kind "${kind}"`)
        } else if (label.startsWith('server/sight.ts') || label === 'trade/hush.ts WALL') {
          if (new RegExp(`(?:^|[{,\\s])${kind}:`).test(body)) hits.push(`${label} names kind "${kind}"`)
        } else if (keyRe.test(body)) {
          hits.push(`${label} names kind "${kind}"`)
        }
      }
    }
    for (const mod of GATHERED_MODULE_IDS) {
      const modRe = new RegExp(`(?:^|[{,\\s])${mod}:|'${mod}'|"${mod}"`, 'm')
      for (const [label, body] of moduleLists) {
        if (label === 'all.tsx') {
          if (new RegExp(`\\bid: '${mod}'`).test(body)) hits.push(`${label} names module "${mod}"`)
        } else if (label === 'asks.ts' || label === 'finds.tsx') {
          if (new RegExp(`^\\s*${mod}:`, 'm').test(body)) hits.push(`${label} names module "${mod}"`)
        } else if (label === 'roles/things.ts PAGE') {
          if (new RegExp(`(?:^|[{,\\s])${mod}:`).test(body)) hits.push(`${label} names module "${mod}"`)
        } else if (label === 'shell/rows.ts PARTS') {
          if (new RegExp(`'${mod}'`).test(body)) hits.push(`${label} names module "${mod}"`)
        } else if (modRe.test(body)) {
          hits.push(`${label} names module "${mod}"`)
        }
      }
    }
    expect(hits).toEqual([])
  })

  it('never pull server.ts or walk.ts into the page graph, nor said.ts/find.tsx/asks.ts into the first page', () => {
    const firstEntries = [
      join(SRC, 'os.tsx'),
      join(SRC, 'all.tsx'),
      join(SRC, 'base/model.ts'),
      join(SRC, 'base/href.ts'),
      join(SRC, 'own/block.ts'),
      join(SRC, 'shell/rows.ts'),
      join(SRC, 'roles/things.ts'),
      join(SRC, 'kinds.ts'),
      join(SRC, 'pages.tsx'),
      // kinds.ts above follows each actual registration. goods/kinds.ts is a
      // separate variant editor, while goods/kind.ts is the registered module.
      ...GATHERED_MODULE_IDS.map((id) => join(SRC, `${id}/module.tsx`)),
    ]
    const allPageFiles = [...reach(firstEntries, true)].map((one) => relative(SRC, one).replaceAll('\\', '/'))
    const serverFiles = allPageFiles.filter((one) => one === 'server-kinds.ts' || one === 'server/sight.ts' || one === 'server/forget.ts' || /\/(server|walk)\.ts$/.test(one))
    expect(serverFiles).toEqual([])

    const firstPageFiles = [...reach(firstEntries, false)].map((one) => relative(SRC, one).replaceAll('\\', '/'))
    const lateFiles = firstPageFiles.filter((one) =>
      one === 'said-kinds.ts'
      || one === 'base/gather-said.ts'
      || one === 'asks-kinds.ts'
      || one === 'finds-kinds.tsx'
      || /\/(said|asks)(-kind)?\.ts$/.test(one)
      || /\/find(-kind)?\.tsx$/.test(one),
    )
    expect(lateFiles).toEqual([])

    const shippedServer = [...reach([join(SRC, 'server/server.ts'), join(SRC, 'server-kinds.ts')], true)].map((one) => relative(SRC, one).replaceAll('\\', '/'))
    expect(shippedServer.filter((one) => /\/walk\.ts$/.test(one))).toEqual([])
  })

  it('register every gathered module and kind across every lookup', () => {
    // Compile-time checks: all five derived unions stay exact and non-empty, and modules without page/asks/finds are excluded.
    const kindCheck: GatheredKind = 'deal'
    const linkedCheck: GatheredLinkedKind = 'deal'
    const pageCheck: GatheredPageModule = 'retainer'
    const askCheck: GatheredAskId = 'retainer'
    const findCheck: GatheredFindId = 'retainer'
    const headless = defineModuleKinds({ id: 'headless', kinds: {} })
    const noPageCheck: [PageModuleKey<{ headless: typeof headless }>] extends [never] ? true : false = true
    const noAskCheck: [AskModuleId<{ headless: typeof headless }>] extends [never] ? true : false = true
    const noFindCheck: [FindModuleId<{ headless: typeof headless }>] extends [never] ? true : false = true
    expect([kindCheck, linkedCheck, pageCheck, askCheck, findCheck, noPageCheck, noAskCheck, noFindCheck]).toEqual(['deal', 'deal', 'retainer', 'retainer', 'retainer', true, true, true])
    expect(new Set(GATHERED_KINDS).size).toBe(GATHERED_KINDS.length)
    const seesMap = gatheredSees(), writesMap = gatheredWrites(), forgetMap = gatheredForget()
    const walkMap = gatheredWalk({ base: { by: 'a', at: 1 }, made: { by: 'a', at: 1, made: 1 }, ann: 'a', COST: 100, KEY: 'k'.repeat(24), day: 1, iso: '2026-01-01', mark: (name) => name })
    for (const kind of GATHERED_KINDS) {
      expect(KINDS).toContain(kind)
      expect(Object.hasOwn(PART, kind)).toBe(true)
      expect(Object.hasOwn(WALL, kind)).toBe(true)
      expect(Object.hasOwn(seesMap, kind)).toBe(true)
      expect(Object.hasOwn(writesMap, kind)).toBe(true)
      expect(Object.hasOwn(forgetMap, kind)).toBe(true)
      expect(Array.isArray(walkMap[kind])).toBe(true)
      if (`${kind}.new` in EN) expect(VI[`${kind}.new`]).toBeTruthy()
    }
    for (const key of ['deal', 'rubric', 'incident', 'quest', 'known', 'show', 'talent', 'desk', 'commission', 'clip']) {
      expect(EN[`${key}.new`]).toBeTruthy()
      expect(VI[`${key}.new`]).toBeTruthy()
    }
    expect(PAGES).toContain('retainer')
    expect(FEW.has('retainer')).toBe(true)
    expect(PAGE.retainer).toBe('customers')
    const mod = modulesFor('en').find((one) => one.id === 'retainer')
    expect(mod).toBeDefined()
    expect(gatheredLine('retainer', 'en')).toBeTruthy()
    expect(gatheredLine('retainer', 'vi')).toBeTruthy()
    expect(findsIn('en').retainer).toBeTypeOf('function')
    expect(startsIn('en').retainer?.length).toBeGreaterThan(0)
    expect(Object.hasOwn(asksFor('en'), 'retainer')).toBe(true)

    const box = new Box(memorySource(), {
      deal: [{ id: 'd1', who: 'Fern', whose: 'lea', terms: [], aside: [], months: [], asks: [], key: 'k'.repeat(24), by: 'lea', at: 1 }],
    })
    expect(hrefOf(box, { of: 'deal', id: 'd1' })).toBe('#/retainer/d1')
    expect(nameOf(box)('deal', 'd1')).toBe('Fern')
  })
})
