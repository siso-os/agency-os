// origin: own build. Only the decision is stored. An unanswered deal always belongs to the latest opening.
import type { Box } from '../base/box.ts'
import { DAY, HOUR, dayAfter, dayIn, fromWall, wallOf } from '../base/clock.ts'
import { isOwner } from '../base/line.ts'
import type { House, Lang, Rule, When } from '../base/model.ts'
import { fold } from '../base/words.ts'
import { isDone } from '../fields/values.ts'
import { isOpen } from '../inbox/threads.ts'
import { readyRules } from '../rules/ready.ts'
import { isWhole } from '../rules/run.ts'
import { standOf } from '../stock/stock.ts'
import { helper, helperIds } from './helpers.ts'

export const mayPick = (box: Box) => isOwner(box.one('person', box.me))
export const finish = (n: number): 'plain' | 'bronze' | 'silver' | 'gold' => n >= 250 ? 'gold' : n >= 50 ? 'silver' : n >= 10 ? 'bronze' : 'plain'

export function opening(house: House, now: number) {
  const { zone, hours, work } = house, today = dayIn(now, zone)
  const days = hours?.days.length ? hours.days : work?.days.length ? work.days : [5]
  const monday = dayAfter(today, 1 - (new Date(wallOf(today)).getUTCDay() || 7))
  function date(week: number) {
    // Friday, or the last open day before it; a house that only opens at the weekend gets them then.
    for (const d of [5, 4, 3, 2, 1, 6, 7]) {
      const day = dayAfter(monday, week * 7 + d - 1), special = hours?.other?.[day]
      if (special === null || (!special && !days.some(n => (n || 7) === d))) continue
      const end = special?.until ?? hours?.until
      const close = end ? Number(end.slice(0, 2)) + Number(end.slice(3)) / 60 : work?.until ?? 15
      return fromWall(wallOf(day) + Math.min(15, close || 24) * HOUR, zone)
    }
    return undefined
  }
  function find(step: number) {
    for (let i = 0; i < 54; i++) {
      const at = date(i * step)
      if (at !== undefined && (step > 0 ? at > now : at <= now)) return at
    }
    return now + step * 7 * DAY
  }
  const at = find(-1)
  return { at, id: dayIn(at, zone), next: find(1) }
}

function demand(box: Box, house: House, at: number, when: When) {
  const day = dayIn(at, house.zone), start = dayAfter(day, -7)
  const recent = (t: number) => t >= at - 7 * DAY && t < at
  const due = (v: unknown) => typeof v === 'string' && v >= start && v < day
  switch (when.is) {
    case 'late': return box.all('bill').filter(b => b.way === 'in' && b.state === 'sent' && due(b.due)).length
    case 'writes': {
      const incoming = box.all('turn').filter(t => t.way === 'in' && t.at < at)
      if (when.only === 'closed') return incoming.filter(t => recent(t.at) && !isOpen(house, t.at)).length
      return new Set(incoming.map(t => t.thread)).size - new Set(incoming.filter(t => !recent(t.at)).map(t => t.thread)).size
    }
    case 'quote': return box.all('order').filter(o => o.quote?.step === 'sent' && recent(o.quote.at + 3 * DAY)).length
    case 'asked': return [...box.all('order'), ...box.all('thread')].filter(({ asked }) => asked?.got && recent(asked.got) && (asked.score ?? 5) < 3).length
    case 'joins': return box.all('person').filter(p => !p.agent && due(p.since)).length
    case 'said': {
      const terms = when.words.split(',').map(s => fold(s.trim()))
      return box.all('message').filter(m => !m.via && recent(m.at) && fold(m.words).split(/[^\p{L}\p{N}]+/u).some(s => terms.includes(s))).length
    }
    case 'added': case 'low': case 'day': {
      const table = box.one('table', when.table)
      if (!table) return 0
      return box.all('row').filter(r => r.table === table.id && !r.bin && (
        when.is === 'added' ? recent(r.made) : when.is === 'low' ? recent(r.at) && standOf(box, table, r).order :
          due(r.values[when.field]) && !isDone(table, r))).length
    }
    default: return 0
  }
}

// Ignore generated step ids, object insertion order and the date a recurring rule was installed.
function signature({ when, then }: Pick<Rule, 'when' | 'then'>) {
  return JSON.stringify({ when, then }, (key, v) => {
    if (key === 'id' || key === 'start') return undefined
    return v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => a < b ? -1 : 1)) : v
  })
}

export function deal(box: Box, now: number, lang: Lang) {
  const house = box.one('house', 'house')!, week = opening(house, now), decision = box.one('deck', week.id)
  const history = box.all('deck').filter(d => d.helper && d.rule).sort((a, b) => b.at - a.at)
  const crew = history.flatMap(d => {
    const rule = box.one('rule', d.rule), card = helper(d.helper!, lang, 0, rule)
    if (!card || !rule) return []
    const attempts = box.all('ran').filter(r => r.rule === rule.id && r.at >= d.at && r.at <= now)
    const last = attempts.reduce<(typeof attempts)[number] | undefined>((latest, run) => !latest || run.at > latest.at ? run : latest, undefined)
    const latest = last && { at: last.updated ?? last.at, state: last.state ?? (last.did.some(a => a.wrong) ? 'failed' : 'done') }
    const runs = attempts.filter(r => (!r.state || r.state === 'done') && r.did.some(a => !a.wrong && (!a.state || a.state === 'done')))
    return [{ ...card, rule, latest, runs: runs.length, finish: finish(runs.length), at: d.at, before: runs.filter(r => r.at < week.at).length }]
  })
  const report = crew.find(c => c.at < week.at && opening(house, c.at).next === week.at)
  const today = dayIn(now, house.zone), ready = readyRules(box, house.lang, today)
  const active = new Map(box.all('rule').filter(r => r.on && !r.tests.length).map(rule => [signature(rule), rule]))
  const matching = new Map<string, Rule>()
  // An owner may have installed the same rule in Automations, in either language.
  if (active.size) for (const template of [...ready, ...readyRules(box, house.lang === 'vi' ? 'en' : 'vi', today)]) {
    const rule = active.get(signature(template.rule))
    if (rule) matching.set(template.id, rule)
  }
  const used = new Set(history.map(d => d.helper))
  const pool = ready.flatMap(({ id, rule }) => {
    if (used.has(id) || matching.has(id) || !helperIds.includes(id)) return []
    const card = helper(id, lang, demand(box, house, week.at, rule.when), rule)!
    const made: Rule = { ...rule, id: 'deck-' + week.id, name: card.name, tests: [], on: true, by: box.me, at: now, since: now }
    return isWhole(box, made) ? [{ ...card, made }] : []
  }).sort((a, b) => b.n - a.n || (a.id < b.id ? -1 : 1))
  const chosen = crew.find((one) => one.rule.id === decision?.rule)
  const cards = decision ? [] : pool.slice(0, 3)
  const catalogue = helperIds.map(id => {
    const hired = crew.find(c => c.id === id)?.rule
    const rule = hired?.on ? hired : matching.get(id) ?? hired
    const available = pool.find(c => c.id === id)
    const status = rule?.on ? 'active' : rule ? 'paused' : cards.some(c => c.id === id) ? 'table'
      : available ? 'future' : used.has(id) ? 'removed' : 'setup'
    return { ...helper(id, lang, 0, rule ?? available?.made)!, status, rule } as const
  })
  /** `chosen`: hired this week. `others`: the crew without them. `left`: how many nobody here has met yet. */
  return { week, cards, catalogue, crew, chosen, others: crew.filter((one) => one !== chosen), report, decision, left: pool.length }
}
/** A helper who found nothing to do is let go: its rule stands still, and Undo brings it back. */
export const letGo = (box: Box, rule: Rule) => mayPick(box) && box.put('rule', { ...rule, on: false })

export function choose(box: Box, now: number, lang: Lang, weekId: string, id?: string) {
  if (!mayPick(box)) return
  const { week, decision, cards } = deal(box, now, lang)
  const card = cards.find(c => c.id === id)
  if (week.id !== weekId || decision || (id && !card) || (card && box.one('rule', card.made.id))) return
  return box.together(() => {
    if (card) box.put('rule', card.made)
    return box.put('deck', { id: week.id, title: card?.name ?? week.id, by: box.me, at: now,
      ...(card ? { helper: card.id, rule: card.made.id } : {}) })
  })
}
