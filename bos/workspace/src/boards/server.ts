// origin: siso build. Server-only rules for Whiteboards (`board`): who sees, who writes, undo signing and customer erasure. Never imported by the browser.
import type { ForgetFor, SeesFor, SignedFor, WritesFor } from '../base/server-kind.ts'
import type { boards } from './kinds.ts'

export const sees: SeesFor<typeof boards> = {
  board: (me, _one, { inside }) => inside(me),
}

export const writes: WritesFor<typeof boards> = {
  board: (asked) => {
    const { was, now, only, touched } = asked
    if (was?.locked && (!now || (!only(was, now, ['star']) && !only(was, now, ['locked', 'by', 'at'])))) return 'fixed'
    return touched(asked)
  },
}

export const signed: SignedFor<typeof boards> = {
  board: (who, was, now) => (was && now && now.by !== who && now.by !== was.by ? { ...now, by: who } : now),
}

export const forget: ForgetFor<typeof boards> = {
  board: 'open',
}
