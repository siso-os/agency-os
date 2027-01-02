// origin: siso build. What says something in the person's own name: an invitation answered, a booking taken, a vote, a tick, a signature. An
// app that works for somebody never does that by itself: it is put before them. Every tool and every kind of thing stands here once; `deeds.ts`
// asks here before anything is done, and the server asks again before it writes (`server/server.ts`).
import { GATHERED_SAYS } from '../base/gather-said.ts'
import type { Change, Kind, Kinds, Message } from '../base/model.ts'

/** `reads`: it writes nothing. `writes`: what it writes is weighed change by change, below. `answers`: whatever it writes says something for them. */
export type Side = 'reads' | 'writes' | 'answers'
export const SIDES: Record<string, Side> = {
  look: 'reads', sku: 'reads', totals: 'reads', find: 'reads', whose_yes: 'reads', open: 'reads', rows: 'reads', free: 'reads', post_links_report: 'reads',
  put_rows: 'writes', set_up: 'writes', write_page: 'writes', say: 'writes', reply: 'writes', plan: 'writes', bill: 'writes', send_paper: 'writes', order: 'writes', slip: 'writes', bank: 'writes', market: 'writes', record_post_links: 'writes', undo_post_link: 'writes', others: 'writes', matches: 'writes', automate: 'writes', chart: 'writes', screen: 'writes', outside: 'writes', stores: 'writes', rota: 'writes', remove: 'writes', undo: 'writes', deputy_product_edit: 'writes', deputy_supply: 'writes',
  give_job: 'answers', report: 'answers', account: 'answers', tick: 'answers',
}
/** A tool nobody has put on a side is taken for one that answers. */
export const sideOf = (tool: string): Side => (Object.hasOwn(SIDES, tool) ? SIDES[tool]! : 'answers')

type Says<T> = 'no' | 'always' | ((was: T | null, now: T | null, who: string) => boolean)
const same = (a: unknown, z: unknown) => JSON.stringify(a ?? null) === JSON.stringify(z ?? null)
/** It is somewhere else now than it was, and that is what somebody says about it: yes, no, done, called off. A new one says nothing yet. */
const moved = <T extends { state: string }>(was: T | null, now: T | null) => !!was && !!now && was.state !== now.state
const marksOf = (one: Message | null, who: string) => Object.entries(one?.marks ?? {}).filter(([, some]) => some.includes(who)).map(([mark]) => mark).sort()
/** Every kind there is: a new one does not build until somebody has said on which side it is. */
const SAYS: { [K in Kind]: Says<Kinds[K]> } = {
  // Their own word, whatever is written in it: hours, days off, a report, a till that was counted, thanks, a promise somebody made on the phone.
  login: 'always', hatch: 'always', later: 'always', job: 'always', person: 'always', stay: 'always', gate: 'always', role: 'always',
  // Things of the house. Whether an app may touch them at all is said by what it was let in for (`may.ts`).
  row: 'no', room: 'no', notice: 'no', table: 'no', house: 'no', deed: 'no', snag: 'no', outlet: 'no', advert: 'no', route: 'no', department: 'no',
  // A vote, a thumbs up, a poll that is closed; and their own words made into others.
  message: (was, now, who) => !!now && (!same(marksOf(was, who), marksOf(now, who)) || !same(was?.vote?.shut, now.vote?.shut) || (!!was && !was.app && was.by === who && was.words !== now.words)),
  remark: (was, now, who) => !!was && !!now && (!!was.done !== !!now.done || (!was.app && was.by === who && was.words !== now.words)),
  copy: (was, now) => !!now && ((now.state === 'yes' || now.state === 'no') && was?.state !== now.state || !same(was?.said, now.said)),
  pitch: (was, now) => !!now && ((now.state === 'yes' && was?.state !== 'yes') || !same(was?.said, now.said)),
  letter: (was, now) => !same(was?.signed, now?.signed),
  ...GATHERED_SAYS,
}
/** Does this change say something in the name of `who`? */
export function speaksFor({ of, was, now }: Pick<Change, 'of' | 'was' | 'now'>, who: string): boolean {
  const says = SAYS[of] as Says<Change['now']> | undefined
  return typeof says === 'function' ? says(was, now, who) : says !== 'no'
}
/** Must this wait for the person themselves, when an app of theirs asks for it with this tool? */
export const forThem = (tool: string, changes: Pick<Change, 'of' | 'was' | 'now'>[], who: string): boolean => sideOf(tool) === 'answers' || changes.some((one) => speaksFor(one, who))
