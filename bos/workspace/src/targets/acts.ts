// origin: siso build. What people do here: set a target, add a post, give it its link when it is out, look at somebody else's. The rules are asked first; the server asks them again.
import type { Box } from '../base/box.ts'
import { newId } from '../base/model.ts'
import { postIn } from '../post-views/index.ts'
import { tellRooms } from '../room-automations/index.ts'
import { heldTarget, TargetError, wrongPost } from './kept.ts'
import type { ClientPost, PostTarget } from './kinds.ts'
import type { PostExclusionReason, TargetErrorCode } from './model.ts'

const oneLine = (words: string) => words.replace(/\s+/g, ' ').trim()
export function setTarget(box: Box, said: Pick<PostTarget, 'client' | 'account' | 'month' | 'zone' | 'many' | 'week' | 'day'> & { forms?: string[]; words?: string }, was: PostTarget | null = null, now = Date.now()): TargetErrorCode | undefined {
  const { forms, words = '', week, day, ...rest } = said, one: PostTarget = { ...rest, ...(week === undefined ? {} : { week }), ...(day === undefined ? {} : { day }), ...(forms?.length ? { forms } : {}), ...(oneLine(words) ? { words: oneLine(words) } : {}), id: was?.id ?? newId(), changed: Math.max(now, was?.changed ?? 0), by: was?.by ?? box.me, at: was?.at ?? now }
  try { box.put('posttarget', heldTarget(box.all('posttarget'), was, one, box.me)); return undefined } catch (error) { if (error instanceof TargetError) return error.code; throw error }
}
function keep(box: Box, one: ClientPost): PostExclusionReason | undefined {
  const account = box.one('viewaccount', one.account); if (!account) return 'CHANNEL_MISMATCH'
  if (one.post && one.state !== 'retracted' && box.all('clientpost').some((had) => had.id !== one.id && had.account === one.account && had.post === one.post && had.state !== 'retracted')) return 'DUPLICATE_EXTERNAL_POST'
  const wrong = wrongPost(one, account, Date.now()); if (!wrong) box.put('clientpost', one)
  return wrong
}
const linked = (link: string): Pick<ClientPost, 'post' | 'link'> => { const found = postIn(link); return found ? { post: found.post, ...(found.link ? { link: found.link } : {}) } : {} }
export const addPost = (box: Box, said: { account: string; form: string; words: string; state: 'draft' | 'scheduled' | 'published'; link: string; on: number }, now = Date.now()) => {
  const account = box.one('viewaccount', said.account)
  return keep(box, { id: newId(), client: account?.client ?? '', account: said.account, form: said.form, words: oneLine(said.words), state: said.state, ...(said.state === 'published' ? { ...linked(said.link), on: Math.min(said.on, now) } : {}), by: box.me, at: now })
}
export const itIsOut = (box: Box, one: ClientPost, link: string, on: number) => { const { checked: _checked, ...rest } = one; return keep(box, { ...rest, state: 'published', ...linked(link), on: Math.min(on, Date.now()) }) }
/** Somebody else saw that it is out: now the client's room may hear of it. */
export const lookedAt = (box: Box, one: ClientPost) => { const wrong = keep(box, { ...one, checked: { by: box.me, at: Date.now() } }); if (!wrong) tellRooms(box, 'post.out', one.client, one.id); return wrong }
export const takenDown = (box: Box, one: ClientPost) => keep(box, { ...one, state: 'retracted' })
