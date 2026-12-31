// origin: siso build. Server-only rules for Found (`phrase`, `moved`, `leaf`, `heading`): who sees, who writes and customer erasure. Never imported by the browser.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import { dayIn } from '../calendar/times.ts'
import type { found } from './kinds.ts'
import { wrongLeaf } from './leaf.ts'
import { wrongMoved } from './moved.ts'
import { answersIn } from './pages.ts'
import { keptPast, wrongWords } from './phrase.ts'

export const sees: SeesFor<typeof found> = {
  phrase: (me, _one, { inside }) => inside(me),
  moved: (me, _one, { inside }) => inside(me),
  leaf: (me, _one, { inside }) => inside(me),
  heading: (me, _one, { inside }) => inside(me),
}

export const writes: WritesFor<typeof found> = {
  phrase: ({ me, was, now, here, same }) => (!now ? true : wrongWords(now.words, here.all('phrase'), now.id) || !keptPast(was?.stands ?? [], now.stands, dayIn(Date.now() - 3_600_000, here.one('house', 'house')?.zone ?? 'UTC')) ? 'fixed' : (was ? was.by === now.by : now.by === me.id) && now.stands.every((one) => one.by === me.id || was?.stands.some((each) => same(each, one))) || 'name'),
  moved: ({ me, was, now, here, same }) => (me.agent && now && !same(was?.to, now.to) ? 'open' : !now ? true : !same(was?.uses, now.uses) ? 'server' : (was ? was.by !== now.by : now.by !== me.id) ? was ? 'fixed' : 'name' : was && was.from === now.from && was.to === now.to ? true : wrongMoved(now, here.all('moved').filter((one) => one.id !== now.id), answersIn(here)) ? 'fixed' : true),
  leaf: ({ me, was, now, here, same, sees: seesThing }) => (!now ? true : me.agent && !!now.on ? 'open' : (was ? was.by !== now.by : now.by !== me.id) ? was ? 'fixed' : 'name' : wrongLeaf(here, now) || Object.values(now.docs).some((id) => { const doc = here.one('doc', id); return !!doc && !same(was?.docs, now.docs) && !seesThing(here, me.id, 'doc', doc) }) ? 'fixed' : true),
  heading: ({ me, was, now }) => !now || (was ? was.by === now.by || 'fixed' : now.by === me.id || 'name'),
}

export const forget: ForgetFor<typeof found> = {
  phrase: 'open',
  moved: 'open',
  leaf: 'open',
  heading: 'open',
}
