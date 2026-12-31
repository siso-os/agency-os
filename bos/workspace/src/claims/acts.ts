// origin: siso build. What people do with a claim: send it with its photos, say yes or no, record the payout. Each asks the rules (`rules.ts`) first; the server asks them again.
import { shrinkShot } from '../base/shots.tsx'
import type { Box } from '../base/box.ts'
import { newId } from '../base/model.ts'
import { limitsOf, raises } from '../roles/api.ts'
import { actorOf, moved } from './kept.ts'
import type { ClaimProof, ClaimRecord } from './kinds.ts'
import { ClaimError, type ClaimErrorCode } from './model.ts'

export const pays = (box: Box): boolean => { const me = box.one('person', box.me); return !!me && raises(limitsOf(box, me), me, 'payrun') }
export const roleHere = (box: Box, staff: string) => { const me = box.one('person', box.me); return me && !me.agent ? actorOf(box, me, staff, pays(box)).role : 'staff' }
const oneLine = (words: string) => words.replace(/\s+/g, ' ').trim()

/** Puts it down when the rules allow it, else the code of what they refuse. */
function keep(box: Box, was: ClaimRecord | null, now: ClaimRecord): ClaimErrorCode | undefined {
  const me = box.one('person', box.me); if (!me) return 'UNAUTHORIZED_ACTOR'
  try { box.put('saleclaim', moved(box.all('saleclaim'), was, now, actorOf(box, me, now.by, pays(box)))); return } catch (error) { if (error instanceof ClaimError) return error.code; throw error }
}

export interface Shot { file: Blob; proof: ClaimProof }
/** A photo made small, with the print of what it is. */
export async function shotOf(file: Blob): Promise<Shot> {
  const blob = await shrinkShot(file), id = newId(), print = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())
  return { file: blob, proof: { file: id, name: `claim-${id}.${blob.type.split('/')[1] ?? 'jpg'}`, type: blob.type, size: blob.size, sha: [...new Uint8Array(print)].map((one) => one.toString(16).padStart(2, '0')).join('') } }
}

export interface Said { id: string; channel: string; ref: string; soldAt: number; amount: number; currency: string; words: string; shots: Shot[] }
/** The photos go first: a claim never points at one that did not arrive. */
export async function sendClaim(box: Box, said: Said, now = Date.now()): Promise<ClaimErrorCode | 'off' | undefined> {
  if (!box.source.keepFile) return 'off'
  const one: ClaimRecord = { id: said.id, channel: oneLine(said.channel), ref: oneLine(said.ref), soldAt: Math.min(said.soldAt, now), amount: said.amount, currency: said.currency, words: oneLine(said.words), proofs: said.shots.map((shot) => shot.proof), state: 'submitted', changed: now, by: box.me, at: now }
  // Asked before anything is sent, so a wrong claim leaves no photos behind.
  const me = box.one('person', box.me); if (!me) return 'UNAUTHORIZED_ACTOR'
  try { moved(box.all('saleclaim'), null, one, actorOf(box, me, box.me, pays(box))) } catch (error) { if (error instanceof ClaimError) return error.code; throw error }
  for (const { file, proof } of said.shots) await box.source.keepFile(proof.file, file)
  let wrong: ClaimErrorCode | undefined
  box.together(() => {
    for (const { proof } of said.shots) box.put('file', { id: proof.file, name: proof.name, folder: null, of: `saleclaim/${one.id}`, type: proof.type, size: proof.size, by: box.me, at: now })
    wrong = keep(box, null, one)
  })
  return wrong
}
const stamp = (one: ClaimRecord, now: number) => Math.max(now, one.changed)
export const agree = (box: Box, one: ClaimRecord, now = Date.now()) => keep(box, one, { ...one, state: 'approved', changed: stamp(one, now), yes: { by: box.me, at: stamp(one, now) } })
export const turnDown = (box: Box, one: ClaimRecord, why: string, now = Date.now()) => keep(box, one, { ...one, state: 'rejected', changed: stamp(one, now), no: { by: box.me, at: stamp(one, now), why: oneLine(why) } })
export const payOut = (box: Box, one: ClaimRecord, ref: string, now = Date.now()) => keep(box, one, { ...one, state: 'paid', changed: stamp(one, now), paid: { by: box.me, at: stamp(one, now), ref: oneLine(ref) } })
