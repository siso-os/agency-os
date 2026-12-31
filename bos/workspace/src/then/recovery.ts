// This runs inside the server's write turn. The index is committed beside each edit, including ordinary undo.
// Hard deletions point into the erasure-aware log. Soft deletions keep their original children and version history.
import { isOwner } from '../base/line.ts'
import { slim } from '../base/merge.ts'
import { newId, type Kind } from '../base/model.ts'
import type { Keep, Run, Written } from '../server/sql.ts'
import { asSeen, sees, type Here } from '../server/sight.ts'
import { daysLeft, defaults, financial, mark, parent, recoverable, titleOf, type BinPolicy, type BinRow, type BinView, type Item } from './bin.ts'

type Step = Written & { had: Item | null }
type Ref = { of: Kind; item: string; n: number; bin?: number }
interface Entry extends Omit<BinRow, 'title' | 'left' | 'direct'> { refs?: Ref[]; ended?: number; decided?: string }
const key = (r: Pick<Ref,'of'|'item'>) => r.of + '/' + r.item
const read = <T>(run: Run, name: string) => {
  const value = [...run('SELECT value FROM about WHERE key = ?', name)][0]?.value
  return typeof value === 'string' ? JSON.parse(value) as T : undefined
}
const save = (run: Run, name: string, value: unknown) => run('INSERT OR REPLACE INTO about (key, value) VALUES (?, ?)', name, JSON.stringify(value))
const entries = (run: Run) => [...run("SELECT value FROM about WHERE key LIKE 'bin/%'")].map(row => JSON.parse(String(row.value)) as Entry)
const policy = (run: Run) => read<BinPolicy>(run, 'bin-policy') ?? defaults
const direct = (entry: Entry, who: string, owner: boolean) => owner || entry.by === who || entry.owner === who
const pending = (entry: Entry) => entry.state === 'waiting' || entry.state === 'asked'
const closed = (run: Run, entry: Entry, state: 'restored' | 'purged', decided: string, ended: number) => {
  save(run, 'bin/' + entry.id, { ...entry, state, decided, ended, refs: undefined })
  if (state === 'restored') for (const ref of entry.refs!) run('DELETE FROM about WHERE key = ?', 'lost/' + key(ref))
}

export function recovery(box: Here, keep: Keep, No: new(status: number, message: string) => Error,
  commit: (who: string, steps: Omit<Step,'n'>[], also?: (run: Run) => void) => Promise<void>) {
  const error = (status: number, en: string, vi: string) => new No(status, box.one('house','house')?.lang === 'vi' ? vi : en)
  const conflict = () => error(409, 'This item changed, expired or needs its parent restored first.', 'Mục đã thay đổi, hết hạn hoặc cần khôi phục mục cha trước.')
  const denied = () => error(403, 'Ask an owner in the bin.', 'Hãy hỏi chủ trong thùng rác.')
  const guard = (of: Kind, item: Item) => {
    if (financial(of, item)) throw error(409, 'Reverse financial and stock records in their own book.', 'Hãy đảo giao dịch tiền và kho trong sổ tương ứng.')
  }
  function record(run: Run, steps: Step[]) {
    const gone = new Map<string,Step>(), back = new Map<string,Step>()
    for (const s of steps) {
      if (!recoverable.has(s.of)) {
        if (mark(s.whole) && !mark(s.had)) guard(s.of, s.whole!)
        continue
      }
      // Joining duplicate customers or moving stock has its own inverse, including records that moved.
      if (s.of === 'row' && ((s.whole && 'joined' in s.whole && s.whole.joined) || (s.had && 'joined' in s.had && s.had.joined))) continue
      if (s.had && !mark(s.had) && (!s.whole || mark(s.whole))) {
        guard(s.of, s.had)
        gone.set(key(s), s)
      } else if (s.whole && !mark(s.whole) && (!s.had || mark(s.had))) back.set(key(s), s)
      else if (mark(s.had) && mark(s.had) !== mark(s.whole)) throw conflict()
    }
    for (const s of back.values()) {
      const id = read<string>(run, 'lost/' + key(s))
      if (!id) continue
      const entry = read<Entry>(run, 'bin/' + id)!
      if (!pending(entry) || !daysLeft(entry.at, policy(run).days, s.at) || !entry.refs?.every(ref => back.has(key(ref)))) throw conflict()
      if (!direct(entry, s.by, isOwner(box.one('person', s.by))) || entry.asked === s.by) throw denied()
      closed(run, entry, 'restored', s.by, s.at)
    }
    const groups = new Map<Step, Ref[]>()
    for (const s of gone.values()) {
      let root = s
      for (let n = 0; ; n++) {
        const p = parent(root.of, root.had!), next = p && gone.get(p.join('/'))
        if (!next) break
        if (n >= gone.size) throw conflict()
        root = next
      }
      const refs = groups.get(root) ?? []
      const ref = { of: s.of, item: s.item, n: s.n, bin: mark(s.whole) }
      if (s === root) refs.unshift(ref); else refs.push(ref)
      groups.set(root, refs)
    }
    for (const [root, refs] of groups) {
      const { id, of, item, had, by, at } = root
      const entry: Entry = { id, of, item, by, at, owner: had && 'by' in had ? had.by : undefined, refs, count: refs.length, state: 'waiting' }
      save(run, 'bin/' + id, entry)
      for (const ref of refs) save(run, 'lost/' + key(ref), id)
    }
  }
  // Older installations already have items in their per-page bins. Group only descendants removed together.
  function indexExisting(run: Run) {
    if (read<boolean>(run,'bin-indexed')) return
    const batches = new Map<number,Step[]>()
    for (const of of recoverable) {
      const items: Item[] = of === 'row' && keep.big
        ? [...run(`SELECT value FROM items WHERE kind = 'row' AND instr(value, '"bin"') > 0 AND json_extract(value, '$.bin') IS NOT NULL`)].map(r => JSON.parse(String(r.value)) as Item)
        : box.all(of)
      for (const one of items) {
        const at = mark(one)
        if (!at || financial(of,one) || read(run,'lost/' + of + '/' + one.id)) continue
        const group = batches.get(at) ?? [], by = 'by' in one && one.by || ''
        const had = { ...one, bin: undefined }
        group.push({ id:newId(), of, item:one.id, by, at, had, whole:one, n:0, ...slim(had,one) })
        batches.set(at,group)
      }
    }
    for (const batch of batches.values()) record(run,batch)
    save(run,'bin-indexed',true)
  }
  const original = async (ref: Ref) => {
    if (ref.bin) return box.one(ref.of, ref.item)
    const [line] = await keep.since(ref.n - 1, 1)
    return line?.n === ref.n && key(line) === key(ref) && line.was?.id === ref.item ? line.was as Item : undefined
  }
  async function purge(manual = false, now = Date.now()) {
    return keep.beside(run => {
      const p = policy(run)
      if (!manual && (!p.automatic || read<number>(run,'bin-next')! > now)) return 0
      let count = 0
      for (const entry of entries(run)) if (pending(entry) && !daysLeft(entry.at, p.days, now)) {
        closed(run, entry, 'purged', '', now); count++
      }
      const next = new Date(now); next.setUTCHours(2,30,0,0)
      if (+next <= now) next.setUTCDate(next.getUTCDate()+1)
      save(run, 'bin-next', +next)
      return count
    })
  }
  async function open(who: string, command: Record<string, unknown> = {}): Promise<BinView> {
    const me = box.one('person', who), owner = isOwner(me), now = Date.now()
    if (!me || me.left || me.agent || !['member','owner'].includes(me.access)) throw denied()
    const notice = (to: string, en: string, vi: string): Omit<Step,'n'> => {
      const whole = { id:newId(), to, by:who, at:now, words:box.one('house','house')?.lang === 'vi' ? vi : en }
      return { of:'notice', item:whole.id, by:who, at:now, id:newId(), had:null, whole, was:null, now:whole }
    }
    const { action, id } = command
    if (action === 'settings' || action === 'purge') {
      if (!owner) throw denied()
      if (action === 'purge') await purge(true, now)
      else {
        const p = command.policy as BinPolicy
        if (!p || !Number.isInteger(p.days) || p.days < 1 || p.days > 365 || typeof p.team !== 'boolean' || typeof p.automatic !== 'boolean') throw conflict()
        await keep.beside(run => save(run,'bin-policy',{ days: p.days, team: p.team, automatic: p.automatic }))
      }
    }
    const p = await keep.beside(policy)
    const view = async (entry: Entry): Promise<BinRow | undefined> => {
      const mine = direct(entry, who, owner)
      if (!mine && (!p.team || !pending(entry))) return
      const ref = entry.refs?.[0], one = ref && await original(ref)
      if (!owner && (!one || !sees(box,who,entry.of,one))) return
      const { refs: _, ...info } = entry
      return { ...info, title: one ? titleOf(asSeen(box,who,entry.of,one)) : entry.item, left: daysLeft(entry.at,p.days,now), direct: mine }
    }
    if (action && action !== 'settings' && action !== 'purge') {
      const entry = typeof id === 'string' && await keep.beside(run => read<Entry>(run,'bin/' + id))
      if (!entry || !(await view(entry))) throw error(404, 'Item unavailable.', 'Không tìm thấy mục.')
      if (!pending(entry) || !daysLeft(entry.at,p.days,now)) throw conflict()
      if (action === 'ask') {
        if (direct(entry,who,owner) || entry.asked && entry.asked !== who) throw denied()
        if (!entry.asked) {
          const notices = box.all('person').filter(isOwner).map(owner => notice(owner.id,
            'A restore needs your approval. Open the recycle bin in The past.',
            'Có yêu cầu khôi phục cần duyệt. Mở thùng rác trong Quá khứ.'))
          if (!notices.length) throw denied()
          await commit(who, notices, run => save(run,'bin/' + id,{ ...entry, state:'asked', asked:who }))
        }
      } else if (action === 'reject') {
        if (!owner || !entry.asked || entry.asked === who) throw denied()
        await commit(who, [notice(entry.asked, 'Your restore request was declined.', 'Yêu cầu khôi phục đã bị từ chối.')],
          run => save(run,'bin/' + id,{ ...entry, state:'waiting', asked:undefined }))
      } else {
        if (action === 'approve' ? !owner || !entry.asked || entry.asked === who : action !== 'restore' || !direct(entry,who,owner) || entry.asked === who) throw denied()
        const steps: Omit<Step,'n'>[] = []
        const restoring = new Set(entry.refs!.map(key))
        for (const ref of entry.refs!) {
          const { of, item } = ref, one = await original(ref), had = box.one(of,item) ?? null
          if (!one || (ref.bin ? mark(had) !== ref.bin : !!had)) throw conflict()
          guard(of, one)
          const p = parent(of,one)
          if (p && !restoring.has(p.join('/'))) {
            const up = box.one(...p)
            if (!up || mark(up) || !owner && !sees(box,who,p[0],up)) throw conflict()
          }
          if (!owner && !sees(box,who,of,one)) throw denied()
          const whole = ref.bin ? { ...one, bin: undefined } : one
          steps.push({ of,item,had,whole,by:who,id:newId(),at:now,...slim(had,whole) })
        }
        if (entry.asked) steps.push(notice(entry.asked,'The item you requested was restored.', 'Đã khôi phục mục bạn yêu cầu.'))
        await commit(who,steps)
      }
    }
    const rows: BinRow[] = []
    for (const entry of await keep.beside(entries)) { const row = await view(entry); if (row) rows.push(row) }
    return { rows: rows.sort((a,b) => b.at-a.at), policy: owner ? p : undefined }
  }
  return { record, open, purge, indexExisting }
}
