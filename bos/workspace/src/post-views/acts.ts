// origin: siso build. What people do here: add an account of a client, let it rest or end it, and take in readings. The rules are asked first; the server asks them again.
import type { Box } from '../base/box.ts'
import { newId } from '../base/model.ts'
import { heldAccount, takenIn } from './kept.ts'
import type { ViewAccount, ViewSnap } from './kinds.ts'
import { PostViewsError, type ConnectedAccountStatus, type PostViewsErrorCode, type SocialPlatform } from './model.ts'
import type { Line } from './read.ts'

const asked = (run: () => void): PostViewsErrorCode | undefined => { try { run(); return undefined } catch (error) { if (error instanceof PostViewsError) return error.code; throw error } }
export const addAccount = (box: Box, said: { client: string; platform: SocialPlatform; handle: string }, now = Date.now()) => asked(() => {
  if (box.all('viewaccount').some((one) => one.platform === said.platform && one.handle.toLowerCase() === said.handle.trim().toLowerCase() && one.status !== 'disconnected')) throw new PostViewsError('DUPLICATE_ACCOUNT_ID', 'that account is here already')
  box.put('viewaccount', heldAccount(box.all('viewaccount'), null, { ...said, id: newId(), status: 'connected', since: now, changed: now, by: box.me, at: now }))
})
export const setAccount = (box: Box, one: ViewAccount, status: ConnectedAccountStatus) => asked(() => { box.put('viewaccount', heldAccount(box.all('viewaccount'), one, { ...one, status, changed: Math.max(Date.now(), one.changed) })) })
/** All of them or none: a list with one wrong number in it is not half taken in. */
export const takeIn = (box: Box, account: ViewAccount, lines: readonly Line[], now = Date.now()) => asked(() => {
  const made: ViewSnap[] = [], accounts = box.all('viewaccount')
  for (const line of lines) made.push(takenIn(accounts, [...box.all('viewsnap'), ...made], { ...line, id: newId(), client: account.client, account: account.id, taken: now, by: box.me, at: now }))
  box.together(() => { for (const one of made) box.put('viewsnap', one) })
})
