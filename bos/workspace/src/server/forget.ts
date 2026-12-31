// A preview and a commit are the same plan. Only present links decide what
// changes today. Log sides resolve the very same links at their own revision.
import { KINDS, newId, type Kind, type Row, type Mention, type Deed } from '../base/model.ts'
import { pair } from '../customers/financial.ts'
import { same, onto } from '../base/merge.ts'
import type { Here } from './sight.ts'
import type { Run, Written } from './sql.ts'
import type { Entry } from './chain.ts'
import { links, history, attachments, read, rule, type Data } from './erase-links.ts'
import { clearFields, suggestions, version } from './erase-fields.ts'
import type { Eraser, Ready } from './erase-store.ts'
export type { Eraser, Forgotten, Ready } from './erase-store.ts'
export { leaving, parting } from './erase-store.ts'

export interface Whom { of: 'row' | 'thread'; id: string }
function* items(run: Run, kind: Kind) {
  let id = ''
  for (;;) {
    const page = [...run('SELECT id,value FROM items WHERE kind=? AND id>? ORDER BY id LIMIT 128', kind, id)]
    for (const row of page) { id = String(row.id); yield JSON.parse(String(row.value)) as Data }
    if (page.length < 128) return
  }
}

export function eraser(here: Here, whom: Whom, by: string, at: number, field?: Mention) {
  const row = whom.of === 'row' ? here.one('row', whom.id) : undefined
  const roots = new Set([whom.of + '/' + whom.id]), { past, changes, owns, current, appointments } = links(here, roots)
  const search = suggestions(here, by, id => owns('order/' + id))
  const files = new Set<string>(), shared = new Set<string>(), targets = new Set<string>(), papers: string[] = []
  const versions = new Map<string, string>(), outgoing: string[][] = [], list: string[] = []
  const cancelled = new Set<string>()
  const count = { gone: 0, stays: 0, books: 0 }
  const selected = field && field.kind + '/' + field.id
  const include = (kind: string, n: number) => (one: Data, k: string) => k === 'open' ? owns('thread/' + one.thread, n) : !(k === 'stops' || k === 'lines' && kind === 'report') || !!one.order && owns('order/' + one.order, n)
  function clear(key: string, data: Data | null, n = Infinity): Data | null {
    if (!data) return null
    const kind = key.split('/')[0]!, fields = field ? selected === key && [field.field] : rule(kind)?.fields
    if (!fields || (!field && !owns(key, n))) return data
    if (!field && kind === 'row' && key !== 'row/' + row?.id) return null
    return clearFields(here, kind, data, fields, include(kind, n), !field && kind === 'row' ? row : undefined)
  }
  // The approval book and deeds embed changes. Leave unrelated changes alone.
  function embedded(data: Data, n = Infinity) {
    const prop = Array.isArray(data.changes) ? 'changes' : 'what'
    if (!Array.isArray(data[prop])) return data
    let changed = false
    const edits = data[prop].map((edit: Data) => {
      const key = edit.of + '/' + edit.item
      if (!(field ? key === selected : owns(key, n))) return edit
      changed = true
      return { ...edit, was: clear(key, edit.was, n), now: clear(key, edit.now, n) }
    })
    return changed ? { ...data, [prop]: edits, ...(prop === 'changes' ? { told: '', why: undefined } : {}) } : data
  }
  function clean(one: Entry) {
    const key = one.kind + '/' + one.item
    const side = (text: string | null, n: number) => {
      const data = read(text)
      if (!data) return null
      if (one.kind === 'deed' && cancelled.has(one.item)) return null
      const next = one.kind === 'deed' ? embedded(data, n) : clear(key, data, n)
      if (next === data || same(next, data)) return text
      if (!field && one.kind !== 'deed') {
        attachments(here, one.kind, { table: row?.table, ...data }, id => files.add(id))
        if (one.kind === 'file') files.add(one.item)
      }
      return next && JSON.stringify(next)
    }
    const was = side(one.was, one.n - 1), now = side(one.now, one.n)
    return was === one.was && now === one.now ? null : { ...one, was, now }
  }
  function* plan(run: Run, upTo: number): Generator<void, Ready> {
    const step: Ready['step'] = [], found: Entry[] = []
    if (row) for (const page of items(run, 'row')) {
      yield
      let part = page as Row
      const seen = new Set<string>()
      while (part?.joined && !seen.has(part.id)) {
        seen.add(part.id)
        if (part.joined.to === row.id) { roots.add('row/' + page.id); break }
        part = here.one('row', part.joined.to)!
      }
    }
    if (!field) yield* changes(run, upTo)
    for (const kind of ['visit', 'errand'] as const) for (const item of items(run, kind)) {
      yield
      const key = 'day/' + item.day
      if (!appointments.has(key)) appointments.set(key, [])
      appointments.get(key)!.push(kind + '/' + item.id)
    }
    function put(of: Kind, item: string, data: Data, next: Data | null) {
      const key = of + '/' + item
      targets.add(key)
      // Only the request for this removal can appear after the owner saw the preview.
      if (of !== 'deed' || data.tool !== 'forget') { versions.set(key, version(data)); list.push(key) }
      if (same(data, next)) return
      if (next) count.stays++; else count.gone++
      if (['order','bill','payment'].includes(of)) count.books++
      const whole = next as Written['whole']
      step.push({ of, item, id: newId(), by, at, was: null, now: whole, whole })
    }
    // A shared file or a file currently filed for someone else survives.
    for (const kind of KINDS) for (const data of items(run, kind)) {
      yield
      const key = kind + '/' + data.id, mine = owns(key, Infinity, data)
      if (kind === 'deed') {
        // A proposed merge copies contacts to the other page. Discard both halves together.
        if (!field && data.state === 'asks' && (data as Deed).changes.some(edit => {
          const to = pair(edit)
          return to && (roots.has('row/' + edit.item) || roots.has('row/' + to))
        })) cancelled.add(data.id)
        const next = cancelled.has(data.id) ? null : embedded(data)
        if (next !== data) put(kind, data.id, data, next)
        continue
      }
      search.contacts(kind, data, mine)
      if (field) { if (key === selected) put(kind, data.id, data, clear(key, data)); continue }
      if (!mine && past.size && owns(key, 'ever', data)) targets.add(key)
      if (kind === 'file') { if (mine) files.add(data.id); else if (data.of) shared.add(data.id); continue }
      if (!mine) { attachments(here, kind, data, id => shared.add(id)); continue }
      if (kind === 'letter') papers.push(key)
      if (kind === 'thread') for (const [id, p] of Object.entries(data.papers ?? {})) if ((p as Data).yes) papers.push(key + '/' + id)
      attachments(here, kind, data, id => files.add(id))
      const next = clear(key, data)
      if (next) attachments(here, kind, next, id => shared.add(id))
      put(kind, data.id, data, next)
    }
    // Find optional mentions only after seeing the details of every linked record.
    for (const kind of KINDS) if (Array.isArray(search.pathsOf(kind))) for (const data of items(run, kind)) {
      yield
      if (!owns(kind + '/' + data.id, Infinity, data)) search.find(kind, data)
    }
    for (const key of past.keys()) if (key.startsWith('deed/') || owns(key, 'ever')) targets.add(key)
    function* log(key: string) {
      const [kind, id] = key.split('/')
      for (const entry of history(run, kind!, id!, upTo)) {
        yield
        const change = clean(entry)
        if (change) found.push(change)
        if ((kind !== 'deed' || versions.has(key)) && !versions.has('log/' + key)) versions.set('log/' + key, String(entry.n))
      }
    }
    for (const key of targets) yield* log(key)
    for (const id of files) {
      if (shared.has(id)) { files.delete(id); continue }
      const key = 'file/' + id, data = current(key)
      if (!data?.of && !past.has(key)) roots.add(key)
      if (data) put('file', id, data, null)
      if (!versions.has('log/' + key)) yield* log(key)
    }
    if (!field) for (const { way, dest } of run('SELECT way,dest FROM out UNION SELECT way,dest FROM out_to')) {
      if (search.unique(String(way), String(dest))) outgoing.push([String(way), String(dest)])
    }
    return { upTo, step, found }
  }
  const how: Eraser = {
    plan, clean, step() { throw new Error('An erase requires its preview') },
    concerns(one) {
      const key = one.kind + '/' + one.item
      if (targets.has(key) || ['house','table','deed'].includes(one.kind)) return true
      const now = current(key), was = onto(read(one.now), read(one.was), now)
      for (const side of [was, now]) if (side) {
        if (owns(key, Infinity, side) || search.overlaps(one.kind, side)) return true
        if (one.kind === 'row' && roots.has('row/' + side.joined?.to)) return true
        if (one.kind === 'file' && files.has(one.item) || side.day && appointments.has('day/' + side.day)) return true
        let used = false
        if (files.size) attachments(here, one.kind, side, id => { if (files.has(id)) used = true })
        if (used) return true
      }
      return false
    },
    words(text, proposal) {
      if (proposal && cancelled.has(proposal)) return '{}'
      if (!text.startsWith('{')) return text
      let data: Data
      try { data = JSON.parse(text) } catch { return text }
      const next = embedded(data)
      return next === data ? text : JSON.stringify(next)
    },
    outgoing(run) {
      for (const [way, dest] of outgoing) {
        run('DELETE FROM out WHERE way=? AND dest=?', way!, dest!)
        run('DELETE FROM out_to WHERE way=? AND dest=? AND stop IS NULL', way!, dest!)
      }
    },
    drawer: (key, value) => !field && (key.startsWith('bring/') && owns('turn/' + key.slice(6)) || key.startsWith('out/') && owns('thread/' + read(value)?.thread)),
    files: () => [...files], said: () => ({ ...count, files: files.size, maybe: search.count() }),
  }
  return Object.assign(how, { papers, list, mentions: search.mentions, hiddenMentions: search.hidden, fingerprint: () => version([whom, [...versions].sort(), [...files].sort(), outgoing]) })
}
