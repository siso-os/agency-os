// origin: siso build. Server-only sight, write and erasure rules for Bank. Never imported by the browser.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import type { bank, Booked } from './kind.ts'

export const sees: SeesFor<typeof bank> = {
  account: (me, _one, { here, books }) => books(here, me),
  statement: (me, _one, { here, books }) => books(here, me),
  entry: (me, _one, { here, books }) => books(here, me),
  habit: (me, _one, { here, books }) => books(here, me),
}

export const writes: WritesFor<typeof bank> = {
  // What the bank said is not ours to write differently: a line is brought in whole, and taken out only while nothing was booked for it.
  account: ({ me, was, now, here, isOwner, only }) =>
    (!now ? !here.all('entry').some((one) => one.account === was!.id) || 'fixed' : (was?.alone !== now.alone || was?.autoFeed !== now.autoFeed) && !isOwner(me) ? 'owner' : was ? only(was, now, ['name', 'number', 'opens', 'reads', 'alone', 'autoFeed']) || 'fixed' : now.by === me.id || 'name'),
  statement: ({ me, was, now, here, books, only }) => {
    if (!now) return !here.all('entry').some((one) => one.statement === was!.id) || 'fixed'
    if (!was) {
      if (now.by !== me.id) return 'name'
      if (now.platform?.release) return 'fixed'
      return true
    }
    // Only a named release on a held platform statement may be added after creation; everything else stays fixed.
    if (!was.platform || !now.platform || was.platform.release || !now.platform.release) return 'fixed'
    if (!books(here, me)) return 'role'
    if (!only(was, now, ['platform'])) return 'fixed'
    if (!only(was.platform, now.platform, ['release'])) return 'fixed'
    const rel = now.platform.release
    return rel.by !== me.id ? 'name' : !rel.note.trim() ? 'unpicked' : true
  },
  entry: ({ me, was, now, same, only }) => {
    if (!now) return (!was!.did && !was!.was?.length) || 'fixed'
    if (!was) return now.by !== me.id ? 'name' : (!now.was && (!now.did || now.did.by === me.id)) || 'fixed'
    if (!only(was, now, ['did', 'was'])) return 'fixed'
    const had = was.was ?? [], has = now.was ?? []
    // What was taken back is added to the end, and by whoever took it back.
    if (has.length < had.length || !same(has.slice(0, had.length), had) || has.length > had.length + 1 || (has.length > had.length && (!was.did || has.at(-1)!.back.by !== me.id || !same({ ...has.at(-1)!, back: undefined }, { ...was.did, back: undefined })))) return 'fixed'
    return same(was.did, now.did) || (was.did && has.length === had.length ? 'fixed' : !now.did || now.did.by === me.id || 'name')
  },
  habit: ({ me, was, now }) => !now || now.by === me.id || now.by === was?.by || 'name',
}

export const forget: ForgetFor<typeof bank> = {
  account: 'open',
  statement: 'open',
  entry: { via: ['did.acts'], fields: ['who', 'iban', 'words'] },
  habit: 'open',
}
