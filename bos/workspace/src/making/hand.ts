// origin: siso build. Agent tool support for Making: reading recipes/margins/runs, setting recipes, running production, and creating variants.
import { throughAll, worked, type Bites } from '../base/bites.ts'
import type { Box } from '../base/box.ts'
import { nameOf, rowName } from '../base/links.ts'
import type { Row } from '../base/model.ts'
import { major } from '../money/sums.ts'
import { limitsOf, noSupplierPrices, seesCell } from '../roles/rights.ts'
import { tableLot } from '../roles/things.ts'
import { dayKey } from '../fields/values.ts'
import { thingOf } from '../goods/list.ts'
import { pick, rowBy, Wrong } from '../hands/names.ts'
import { offWords } from '../own/block.ts'
import { marginOf, underwater, unitCostOf } from './cost.ts'
import { applyMatrix, comboKey, planMatrix, repriceFamily, familyRows, type AxisInput } from './family.ts'
import type { Make } from './kinds.ts'
import { setFree, setMake, whereUsed } from './recipe.ts'
import { finishMake, orderMissing, planMissing, shortagesFor, startMake, takeBackMake, writeMake } from './runs.ts'

/** Whether the current user/agent may view product costs and margins (works on both server and `asSeen`-cut client). */
export function maySeeCost(box: Pick<Box, 'one' | 'all' | 'me'>, row?: Row): boolean {
  const me = box.one('person', box.me)
  const limits = limitsOf(box, me)
  if (!limits.length) return true
  if (noSupplierPrices(box, limits)) return false
  const tables = row ? [box.one('table', row.table)].filter((t): t is NonNullable<typeof t> => !!t) : box.all('table').filter((t) => !!t.stock || !!t.sell)
  if (row && !tables.length) return false
  for (const table of tables) {
    if (table.stock?.cost) {
      if (!seesCell(box, limits, table.id, table.stock.cost, row)) return false
    } else if (table.stock) {
      const hidden = limits.some(({ roles }) => {
        const seen = roles.filter((r) => tableLot(r, table.id).sees !== 'none')
        return (
          seen.length > 0 &&
          seen.every((r) => {
            const lot = tableLot(r, table.id)
            if (lot.money === 'hidden') return true
            return Object.entries(lot.columns ?? {}).some(([colId, col]) => col === 'hidden' && !table.fields.some((f) => f.id === colId))
          })
        )
      })
      if (hidden) return false
    }
  }
  return true
}

/** `whereUsed` for an agent, some rows at a time. */
const usedIn = (box: Box, id: string) => worked(box, `made of ${id}`, function* (): Bites<Row[]> { const out: Row[] = []; yield* throughAll(box, 'row', { make: true, keep: true }, (row) => { if (row.make?.parts.length) out.push(row) }); if (box.looksUp('row')) out.sort((a, z) => (a.id < z.id ? -1 : 1)); return whereUsed({ all: () => out, one: ((of: 'row', at: string) => box.one(of, at)) } as never, id) })

/** Recipe, set availability, and margin summary appended when an agent opens a product row. */
export function rowMakingLine(box: Box, row: Row): string {
  const lines: string[] = []
  const currency = box.one('house', 'house')?.currency ?? 'EUR'
  const showCost = maySeeCost(box, row)
  if (row.make?.parts.length) {
    const mode = row.make.as === 'set' ? 'set (parts leave on sale)' : 'made ahead (production runs)'
    const parts = row.make.parts
      .map((p) => `${p.n}× ${rowName(box, p.row)} (row/${p.row})${p.loss ? ` +${p.loss}% loss` : ''}`)
      .join(', ')
    const free = row.make.as === 'set' ? setFree(box, row) : undefined
    lines.push(
      `Made of (${mode}): ${parts}${row.make.minutes ? `; ${row.make.minutes} min work` : ''}${free !== undefined ? `; ${free} can be sold now` : ''}.`,
    )
  }
  if (showCost && (row.make?.parts.length || marginOf(box, row).cost !== undefined)) {
    const m = marginOf(box, row)
    if (!m.known && row.make?.parts.length) lines.push(`Cost not known: nothing says what ${m.missing.map((id) => rowName(box, id)).join(', ')} cost${m.missing.length === 1 ? 's' : ''}.`)
    else if (m.cost !== undefined) {
      const bits = [`cost ${major(m.cost, currency)} ${currency}`]
      if (m.labour) bits.push(`incl. ${major(m.labour, currency)} labour`)
      if (m.price !== undefined) bits.push(`price ${major(m.price, currency)}${m.net !== undefined && m.net !== m.price ? ` (${major(m.net, currency)} without tax)` : ''}`)
      if (m.left !== undefined) bits.push(`earns ${major(m.left, currency)}${m.percent !== undefined ? ` (${m.percent}%)` : ''}`)
      if (m.underwater) bits.push('UNDERWATER (selling below cost)')
      lines.push(`Margin: ${bits.join(', ')}.`)
    }
  }
  const used = usedIn(box, row.id)
  if (used.length) {
    lines.push(`Used in: ${used.slice(0, 10).map((r) => `${rowName(box, r.id)} (row/${r.id})`).join(', ')}.`)
  }
  return lines.join('\n')
}

const STATE_WORDS: Record<Make['state'], string> = {
  wait: 'waiting',
  on: 'being made',
  done: 'done',
  off: 'called off',
}

/** Open one production run (`make/...`) for an agent. */
export function wholeMake(box: Box, one: Make): string {
  const who = nameOf(box)
  const currency = box.one('house', 'house')?.currency ?? 'EUR'
  const showCost = maySeeCost(box, box.one('row', one.row))
  const lines = [
    `# Run ${one.number}: ${one.n}× ${rowName(box, one.row)} (row/${one.row}) — ${STATE_WORDS[one.state]} (make/${one.id})`,
    [
      one.done !== undefined ? `Done: ${one.done}` : '',
      one.broken ? `Broken: ${one.broken}` : '',
      one.due ? `Due: ${one.due}` : '',
      one.who ? `By: ${who('person', one.who)}` : '',
      one.minutes ? `Work: ${one.minutes} min` : '',
    ].filter(Boolean).join(', '),
    ...one.parts.map(
      (p) =>
        `- ${rowName(box, p.row)} (row/${p.row}): ${p.used ?? p.n}${showCost && p.cents !== undefined ? ` (${major(p.cents, currency)} ${currency})` : ''}`,
    ),
  ]
  if (showCost && one.cost !== undefined) {
    lines.push(`Total cost: ${major(one.cost, currency)} ${currency}${one.labour ? ` (labour ${major(one.labour, currency)})` : ''}`)
  } else if (showCost && one.unknown?.length) {
    lines.push(`Cost not known: missing cost on ${one.unknown.map((id) => rowName(box, id)).join(', ')}.`)
  }
  if (one.state === 'wait' || one.state === 'on') {
    const short = shortagesFor(box, one.row, one.n, one.store)
    if (short.length) lines.push(`Missing parts: ${short.map((s) => `${s.name} (short ${s.short}${s.make ? ', make first' : ''})`).join(', ')}`)
  }
  if (one.note) lines.push(one.note)
  lines.push(...one.steps.map((s) => `${dayKey(s.at)} ${s.to} by ${who('person', s.by)}${s.why ? `: ${s.why}` : ''}`))
  return lines.filter(Boolean).join('\n')
}

/** Overview of making (`open({ what: 'making' })`): open runs, recipes, and underwater products. */
export function makingNow(box: Box): string {
  const currency = box.one('house', 'house')?.currency ?? 'EUR'
  const showCost = maySeeCost(box)
  const runs = [...box.all('make')].sort((a, z) => z.at - a.at)
  const open = runs.filter((r) => r.state === 'wait' || r.state === 'on')
  const recipes = box.all('row').filter((r) => !r.bin && !!r.make?.parts.length)
  const out = ['# Making']
  out.push(
    open.length
      ? `Open runs (${open.length}):\n${open.slice(0, 20).map((r) => `- ${r.number} ${STATE_WORDS[r.state]}: ${r.n}× ${rowName(box, r.row)} (make/${r.id})`).join('\n')}`
      : 'No open production runs.',
  )
  if (recipes.length) {
    out.push(
      `Recipes (${recipes.length}):\n${recipes
        .slice(0, 25)
        .map((r) => {
          const cost = showCost ? unitCostOf(box, r) : undefined
          return `- ${rowName(box, r.id)} (${r.make!.as}, ${r.make!.parts.length} parts${cost?.known ? `, cost ${major(cost.total, currency)} ${currency}` : ''}) (row/${r.id})`
        })
        .join('\n')}`,
    )
  }
  if (showCost) {
    const low = underwater(box)
    if (low.length) {
      out.push(
        `Selling below cost (${low.length}):\n${low
          .slice(0, 15)
          .map((u) => `- ${rowName(box, u.row.id)}: price ${major(u.price, currency)}${u.net === u.price ? '' : ` (${major(u.net, currency)} without tax)`}, cost ${major(u.cost, currency)} (loss ${major(u.loss, currency)}) (row/${u.row.id})`)
          .join('\n')}`,
      )
    }
  }
  return out.join('\n\n')
}

interface MakeGiven {
  slip?: string
  do?: string
  what?: string
  as?: 'set' | 'made'
  lines?: { what: string; count: number; loss?: number }[]
  minutes?: number
  count?: number
  done?: number
  broken?: number
  below?: boolean
  due?: string
  who?: string
  store?: string
  note?: string
  state?: string
  axes?: AxisInput[]
  omit?: string[]
  percent?: number
}

/** Handle `do: 'recipe' | 'make' | 'kinds'` inside the `slip` tool. */
export function makingFor(box: Box, raw: Record<string, unknown>): string {
  const g = raw as MakeGiven

  if (g.do === 'recipe') {
    if (!g.what) throw new Wrong('what: the product row (row/… or name).')
    const row = rowBy(box, g.what)
    if (!g.lines?.length) {
      setMake(box, row.id, undefined)
      return `Cleared recipe on ${rowName(box, row.id)} (row/${row.id}).`
    }
    const mode = g.as === 'set' || g.as === 'made' ? g.as : row.make?.as ?? 'made'
    const parts = g.lines.map((line) => ({
      row: rowBy(box, line.what).id,
      n: Number(line.count),
      ...(line.loss ? { loss: Number(line.loss) } : {}),
    }))
    const stop = setMake(box, row.id, { as: mode, parts, ...(g.minutes !== undefined ? { minutes: Number(g.minutes) } : {}) })
    if (stop) throw new Wrong(`Recipe invalid (${stop}): check parts, counts, cycles, and 5-level depth limit.`)
    return `Saved ${mode} recipe on ${rowName(box, row.id)} (row/${row.id}).\n${rowMakingLine(box, box.one('row', row.id)!)}`
  }

  if (g.do === 'make') {
    if (!g.slip && !g.what) return makingNow(box)
    if (g.slip) {
      const run = pick(box.all('make'), (one) => one.number, g.slip, 'production run', 'make')
      if (g.state === 'buy') {
        const short = shortagesFor(box, run.row, run.n, run.store)
        if (!short.length) return `${run.number}: no parts are missing.`
        const buys = orderMissing(box, short, { note: run.number, ...(run.due ? { due: run.due } : {}) })
        const subs = planMissing(box, short, { note: run.number, ...(run.due ? { due: run.due } : {}), ...(run.store ? { store: run.store } : {}) })
        const parts: string[] = []
        if (buys.length) parts.push(`Created ${buys.length} purchase draft(s): ${buys.map((b) => `${b.number} (${b.who})`).join(', ')}.`)
        if (subs.length) parts.push(`Planned ${subs.length} sub-assembly run(s): ${subs.map((m) => `${m.number} (${m.n}× ${rowName(box, m.row)})`).join(', ')}.`)
        return parts.join(' ') || `${run.number}: nothing to order or make.`
      }
      if (g.state === 'on') {
        const res = startMake(box, run.id)
        if (!res.ok) throw new Wrong(`Cannot start ${run.number}: ${res.why}.`)
        return `Started ${run.number} (make/${run.id}).`
      }
      if (g.state === 'done' || g.state === 'go') {
        if (run.state === 'wait') startMake(box, run.id)
        const res = finishMake(box, run.id, {
          ...(g.done !== undefined ? { done: Number(g.done) } : {}),
          ...(g.broken !== undefined ? { broken: Number(g.broken) } : {}),
          ...(g.minutes !== undefined ? { minutes: Number(g.minutes) } : {}),
          ...(g.note ? { note: g.note } : {}),
          below: g.below === true,
        })
        if (!res.ok) {
          if (res.why === 'short') {
            throw new Wrong(`Short of parts: ${res.short.map((s) => `${s.name} (need ${s.need}, have ${s.have})`).join(', ')}. Pass below: true to finish anyway.`)
          }
          throw new Wrong(`Cannot finish ${run.number}: ${res.why}.`)
        }
        return wholeMake(box, res.make)
      }
      if (g.state === 'off') {
        const res = takeBackMake(box, run.id, g.note)
        if (!res.ok) throw new Wrong(`Cannot take back ${run.number}: ${res.why}.`)
        return `Called off ${run.number} (make/${run.id}).`
      }
      return wholeMake(box, run)
    }
    const row = rowBy(box, g.what)
    const count = Number(g.count ?? 1)
    const res = writeMake(box, {
      row: row.id,
      n: count,
      ...(g.due ? { due: g.due } : {}),
      ...(g.who ? { who: g.who } : {}),
      ...(g.store ? { store: g.store } : {}),
      ...(g.note ? { note: g.note } : {}),
    })
    if (!res.ok) {
      if (res.why === 'set') throw new Wrong(`${rowName(box, row.id)} is sold as a set — its parts leave the shelf on sale, so it does not use production runs.`)
      throw new Wrong(`Cannot plan run: ${res.why}.`)
    }
    const short = shortagesFor(box, row.id, count, g.store), off = offWords(box.one('house', 'house'), 'making', 'Making')
    return `${wholeMake(box, res.make)}${short.length ? `\nShortages: ${short.map((s) => `${s.name} (-${s.short})`).join(', ')}` : ''}${off ? `\n${off}.` : ''}`
  }

  if (g.do === 'kinds') {
    if (!g.what) throw new Wrong('what: the product row (row/… or name).')
    const row = rowBy(box, g.what)
    const table = box.one('table', row.table)
    const house = box.one('house', 'house')
    if (!table?.sell || !house) throw new Wrong('That row is not in a products table.')
    const one = thingOf(box, house, table, row)
    if (!one) throw new Wrong('That product has no name.')
    if (g.percent !== undefined && one.family) {
      const members = familyRows(box, table, one.family)
      const n = repriceFamily(box, table, members, { percent: Number(g.percent) })
      return `Repriced ${n} variants of ${one.family} by ${g.percent}%.`
    }
    if (!g.axes?.length) throw new Wrong('axes: [{name: "Finish", values: ["Oak", "Walnut"]}].')
    const omitted = new Set((g.omit ?? []).map((s) => comboKey(s.split(/[,/|·]+/))))
    const plan = planMatrix(box, one, g.axes, omitted)
    if (plan.tooMany) throw new Wrong('Too many variants (max 50 per family).')
    const picks = plan.rows.filter((r) => !r.exists && !r.omitted).map((r) => ({ key: r.key, values: r.values }))
    const res = applyMatrix(box, row.id, g.axes, picks)
    return `Family ${plan.family}: ${res.updated ? 'updated starting row, ' : ''}added ${res.added.length} variants (${res.added.map((id) => `row/${id}`).join(', ') || 'none'}).`
  }

  throw new Wrong('do: out, count, carry, recipe, make or kinds.')
}
