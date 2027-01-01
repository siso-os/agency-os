// Ownership is a typed edge. The same string may name a row, a chat and a product.
import { onto } from '../base/merge.ts'
import { KINDS, type Kind } from '../base/model.ts'
import type { ForgetRule } from '../base/server-kind.ts'
import { gatheredForget } from '../server-kinds.ts'
import type { Here } from './sight.ts'
import type { Run } from './sql.ts'
import type { Entry } from './chain.ts'

export type Data = Record<string, any>
export const policies: Partial<Record<Kind, ForgetRule>> = {
  ...gatheredForget(),
  row: { via: [], fields: ['values', 'body', 'also', 'joined', 'intake', 'took', 'told', 'after', 'milestones', 'article.writer', 'dataIssues.note', 'sellingNotes.body'] },
  remark: { via: ['on'], fields: '*' }, notice: { via: ['on'], fields: '*' }, hatch: { via: ['on'], fields: '*' },
  job: { via: ['on'], fields: ['outside', 'title', 'lines.words', 'lines.did.words', 'steps.words', 'ask', 'took'] },
  // A signature covers the entire sheet. Save issued letters first, then remove them intact.
  letter: { via: ['row', 'thread', 'on'], fields: '*' },
}
export const rule = (kind: string) => { const p = policies[kind as Kind]; return p === 'open' ? undefined : p }
export const HISTORY = 'SELECT n,id,kind,item,who,at,was,now FROM log WHERE kind=? AND item=? AND n<=? ORDER BY n DESC LIMIT 128'
export function* history(run: Run, kind: string, item: string, n: number) {
  for (;;) {
    const page = [...run(HISTORY, kind, item, n)] as unknown as Entry[]
    yield* page
    if (page.length < 128) return
    n = page.at(-1)!.n - 1
  }
}
export const read = (text: string | null): Data | null => text && typeof text === 'string' ? JSON.parse(text) : null
const path = (o: Data, field: string) => field.split('.').reduce((v, k) => v?.[k], o)
export function links(here: Here, roots: Set<string>) {
  const appointments = new Map<string, string[]>()
  const past = new Map<string, { n: number; before: Data | null }[]>()
  const current = (key: string): Data | null => {
    const [kind, id] = key.split('/')
    return KINDS.includes(kind as Kind) ? here.one(kind as Kind, id) ?? null : null
  }
  // Only a changed link or deletion can add a former owner. Read bounded ranges
  // so even a log containing only insertions gives other writers a turn.
  function* changes(run: Run, high: number) {
    for (; high > 0; high -= 256) {
      yield
      for (const x of run('SELECT n,kind,item,was,now FROM log WHERE n>? AND n<=? AND was IS NOT NULL ORDER BY n DESC', high - 256, high)) {
        yield
        const kind = String(x.kind), key = kind + '/' + x.item, policy = rule(kind)
        if (!policy && kind !== 'deed') continue
        const was = read(x.was as string), now = read(x.now as string)
        if (now && !policy?.via.some(v => { const field = (v.split(':')[1] ?? v).split('.')[0]!; return field in now || !!was && field in was })) continue
        const versions = past.get(key) ?? [], last = versions.length ? versions.at(-1)!.before : current(key)
        versions.push({ n: Number(x.n), before: onto(now, was, last) }); past.set(key, versions)
      }
    }
  }
  function owns(key: string, n: number | 'ever' = Infinity, value?: Data | null, seen = new Set<string>(), checkPast = true): boolean {
    if (roots.has(key)) return true
    if (seen.has(key)) return false
    const kind = key.split('/')[0]!, p = rule(kind)
    if (!p || !p.via.length) return false
    // A parent may have moved without a single edit to its children. This
    // broad check only selects log candidates. Each side still uses its own n.
    if (checkPast && n === 'ever' && past.get(key)?.some(v => owns(key, n, v.before, new Set(seen), false))) return true
    if (value === undefined) {
      value = current(key)
      for (const version of past.get(key) ?? []) if (n !== 'ever' && n < version.n) value = version.before
    }
    if (!value) return false
    seen.add(key)
    const parent = (k: string) => owns(k, n, undefined, new Set(seen))
    for (const via of p.via) {
      const [of, field = of!] = via.split(':'), link = path(value, field)
      if (via === 'did.acts') return !!link?.length && link.every((act: Data) => parent(act.do + '/' + act.id))
      if (via === 'stops.order' || via === 'lines.order' || via === 'open.thread') {
        const [list, ref] = via.split('.')
        return !!value[list!]?.some((one: Data) => parent(ref + '/' + one[ref!]))
      }
      if (!link) continue
      if (of === 'of') return parent(String(link))
      if (of === 'on') return parent(link.of + '/' + link.id)
      if (of === 'contact') {
        const id = String(link)
        return parent(id.startsWith('thread/') ? id : (here.one('row', id) ? 'row/' : 'thread/') + id)
      }
      return parent(of + '/' + link)
    }
    // A class can have several bookings. Only a private appointment is theirs.
    const visits = appointments.get(key)
    return !!visits?.length && visits.every(parent)
  }
  return { past, changes, owns, current, appointments }
}

// Only structured references count. A file id inside an SKU conveys no ownership.
export function attachments(here: Here, kind: string, data: Data, collect: (id: string) => void) {
  const add = (x: unknown) => { if (typeof x === 'string' && x) collect(x.replace(/^kept:/, '')) }
  if (kind === 'row') for (const f of here.one('table', data.table)?.fields ?? []) if (f.type === 'file' || f.type === 'picture') [data.values?.[f.id]].flat().forEach(add)
  const visit = (v: unknown, field = '') => {
    if (typeof v === 'string') {
      if (['file','fileId','photo','photos','files','pics','shots'].includes(field)) add(v)
      if (['url','cover','logo','poster'].includes(field) && v.startsWith('kept:')) add(v)
      // Some picture slots also accept a bare id. A person's cover is another person.
      else if ((field === 'poster' && kind === 'clip') || (field === 'logo' && kind === 'stores') || (field === 'cover' && kind === 'doc')) add(v)
    } else if (Array.isArray(v)) for (const item of v) visit(item, field)
    else if (v && typeof v === 'object') {
      if (['files','papers','came'].includes(field)) add((v as Data).id)
      for (const [k, x] of Object.entries(v)) visit(x, field === 'shots' ? field : k)
    }
  }
  visit(data)
}
