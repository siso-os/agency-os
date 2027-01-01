// origin: siso build. Server-only sight, write and erase rules for Stock. Never imported by pages.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import { putsStockRight } from '../base/line.ts'
import { holds as thereIs } from './goods.ts'
import type { stock } from './kinds.ts'
import { wrongPiece } from './own.ts'
import { wrongHanded } from './handed.ts'

export { requests } from './requests.ts'

export const sees: SeesFor<typeof stock> = {
  shelfBin: (me, _one, { inside }) => inside(me),
  // What goods cost and whom they went to is for whoever works here.
  batch: (me, _one, { inside }) => inside(me),
  piece: (me, _one, { inside }) => inside(me),
  trip: (me, _one, { inside }) => inside(me),
  // A slip of the store says what moved, never what it cost.
  slip: (me, _one, { inside }) => inside(me),
}

export const writes: WritesFor<typeof stock> = {
  shelfBin: () => 'server',
  // What happened to goods is turned back by another entry. Only the last one, a moment old, whoever wrote it takes away: that is undo.
  batch: ({ me, was, now, here, only }) =>
    (!now ? !here.all('trip').some((one) => one.batch === was!.id) || 'fixed' : !was ? now.by === me.id || 'name' : only(was, now, ['code', 'came', 'until', 'from', 'shelfBin']) || 'fixed'),
  piece: ({ me, was, now, here }) =>
    (!now ? !here.all('trip').some((one) => one.pieces?.includes(was!.id)) || 'fixed' : !was ? now.by === me.id || 'name' : wrongPiece(here, was, now, me.id) ?? true),
  trip: ({ me, was, now, here }) =>
    (was ? (!now && was.by === me.id && Date.now() - was.at < 3_600_000 && !here.all('trip').some((one) => one.row === was.row && one.at > was.at)) || 'fixed' : now!.by !== me.id ? 'name' : thereIs(here, now!) || 'goods'),
  // What moved goods stands: it is called off by another step, and never written differently. A draft is anybody's who may.
  slip: ({ me, was, now, same, here }) => {
    const rights = putsStockRight(here, me)
    if (now?.do === 'count') {
      if ((was?.state === 'done' || now.state === 'done') && !rights) return 'owner'
      if (now.state === 'sent' || !now.lines.length || new Set(now.lines.map(line => line.row)).size !== now.lines.length ||
        now.lines.some(line => !Number.isFinite(line.n) || line.n < 0 || line.n > 2_147_483_647 || (line.uncounted && (line.n !== 0 || now.state === 'done')))) return 'fixed'
      if (was?.state === 'done' && now.state !== 'off') return 'fixed'
    }
    const handed = now && wrongHanded(was, now, me.id, rights, same); if (handed) return handed
    if (!now) return was!.state === 'draft' || 'fixed'
    if (!was) return now.by === me.id && now.steps.every((one) => one.by === me.id) ? true : 'name'
    if (was.by !== now.by || was.do !== now.do || was.number !== now.number) return 'fixed'
    const last = was.steps.at(-1), back = last?.by === me.id && Date.now() - last.at < 3_600_000 && same(now.steps, was.steps.slice(0, -1))
    if (back) return true
    if (!same(now.steps.slice(0, was.steps.length), was.steps) || !now.steps.slice(was.steps.length).every((one) => one.by === me.id)) return 'name'
    const goes: Record<typeof was.state, (typeof was.state)[]> = { draft: ['draft', 'sent', 'done', 'off'], sent: ['done', 'off'], done: ['off'], off: [] }
    return (goes[was.state].includes(now.state) && (was.state === 'draft' || same([was.lines, was.store, was.to, was.way], [now.lines, now.store, now.to, now.way]))) || 'fixed'
  },
}

export const forget: ForgetFor<typeof stock> = {
  shelfBin: 'open',
  batch: 'open',
  piece: { via: ['row:genuine.owner.row'], fields: ['genuine.owner.name', 'genuine.owner.phone'] },
  trip: { via: ['order'], fields: ['who', 'why', 'place'] },
  slip: 'open',
}
