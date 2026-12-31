// origin: siso build. Server-only sight, write and erase rules for letters to readers. Agents may write one; who reads us they never see, and that it goes a person says.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import { EMAIL } from '../booking/book.ts'
import type { news } from './kinds.ts'
import { isSlug, maySend, wrongLetter } from './letters.ts'

export const sees: SeesFor<typeof news> = {
  reader: (me) => !me.agent && me.access !== 'guest',
  newsletter: (me) => me.access !== 'guest',
}
export const writes: WritesFor<typeof news> = {
  reader: ({ me, was, now, here, only }) => {
    if (!maySend(me)) return 'theirs'
    // A no is kept, or the next list somebody pastes brings them back.
    if (!now) return was!.left ? 'fixed' : true
    if (!was) return now.how !== 'hand' || !now.yes || !!now.left || !EMAIL.test(now.email) || now.email !== now.email.trim().toLowerCase() || here.all('reader').some((one) => one.id !== now.id && one.email === now.email) ? 'fixed' : now.by === me.id || 'name'
    if (was.left && was.left !== now.left) return 'fixed'
    return !!only(was, now, ['name', 'lang', 'left']) || 'fixed'
  },
  newsletter: ({ me, was, now, here, same, sees }) => {
    if (me.access === 'guest') return 'theirs'
    if (!now) return !was!.out || !!was!.out.done || 'held'
    if (was ? was.by !== now.by : now.by !== me.id) return was ? 'fixed' : 'name'
    if (!same(was?.out, now.out) || !same(was?.came, now.came) || (now.try && (now.try.went || now.try.not) && !same(was?.try, now.try))) return 'server'
    if (now.try && !same(was?.try, now.try) && now.try.by !== me.id) return 'name'
    if (!isSlug(now.slug) || here.all('newsletter').some((one) => one.id !== now.id && one.slug === now.slug)) return 'fixed'
    if (!same(was?.docs, now.docs) && Object.values(now.docs).some((id) => { const doc = here.one('doc', id); return !doc || !sees(here, me.id, 'doc', doc) })) return 'fixed'
    // Once it goes, whom it went to and what stood on its envelope stays said.
    if (was?.out && (was.whom !== now.whom || !same(was.other, now.other) || !same(was.docs, now.docs) || (now.go && !same(was.go, now.go)))) return 'fixed'
    if (same(was?.go, now.go)) return !(me.agent && was?.go) || 'open'
    if (!maySend(me)) return 'open'
    return !now.go || (now.go.by === me.id && !wrongLetter(here as never, now)) || 'fixed'
  },
}

export const forget: ForgetFor<typeof news> = {
  reader: 'open',
  newsletter: 'open',
}
