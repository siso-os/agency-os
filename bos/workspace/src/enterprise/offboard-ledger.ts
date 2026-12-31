// Somebody leaves. One step shuts their sign-in and writes down every other service that still has to let go of them. A
// service counts as shut only once it has said so itself, so no page can claim more than is true.
import { clock, idOf, must, Refusal, sameId } from './refusal.ts'

export type Revocation = Readonly<
  | { service: string; state: 'pending'; tries: number; since: number }
  | { service: string; state: 'failed'; tries: number; at: number; why: string; retryAt: number }
  | { service: string; state: 'revoked'; tries: number; at: number; /** What the service answered: its proof. */ receipt: string }
>
export type Offboarding = Readonly<{ person: string; by: string; at: number; signIn: 'disabled'; services: readonly Revocation[] }>

/** Where this is kept. `commit` stores the ledger AND shuts the person's sign-in and sessions in ONE transaction: a ledger
 *  without the lock, or the lock without the ledger, must not be possible. `save` replaces the ledger after a service answered. */
export type OffboardStore = Readonly<{
  /** The ledger of the leaving that is going on now. Null for somebody who was let back in since: they start a new one. */
  read(person: string): Promise<string | null>
  commit(person: string, ledger: string): Promise<void>
  save(person: string, ledger: string): Promise<void>
}>
/** Takes a person's access to one service away. It must be safe to call twice, and answers with that service's own receipt. */
export type Revoker = (person: string) => Promise<string>

const RETRY_MS = [60_000, 300_000, 1_800_000, 7_200_000, 86_400_000]
const retryAfter = (tries: number) => RETRY_MS[Math.min(tries, RETRY_MS.length) - 1]!

export function offboard(input: { person: string; by: string; at: number; services: readonly string[] }): Offboarding {
  const person = idOf(input.person, 'person'), by = idOf(input.by, 'by')
  must(!sameId(person, by), 'SELF_OFFBOARD', 'Somebody else has to do this')
  const at = clock(input.at), services = input.services.map(one => idOf(one, 'service'))
  must(new Set(services).size === services.length, 'DUPLICATE_SERVICE', 'A service is in the list twice')
  return { person, by, at, signIn: 'disabled', services: services.map(service => ({ service, state: 'pending', tries: 0, since: at })) }
}

/** What a service answered. Once it has let go, a late or repeated failure changes nothing. */
export function answered(ledger: Offboarding, service: string, answer: { at: number } & ({ receipt: string } | { why: string })): Offboarding {
  const was = ledger.services.find(one => one.service === service)
  must(was, 'UNKNOWN_SERVICE', `${service} is not in this ledger`)
  if (was.state === 'revoked') return ledger
  const at = clock(answer.at), tries = was.tries + 1
  let next: Revocation
  if ('receipt' in answer) {
    must(typeof answer.receipt === 'string' && answer.receipt.trim(), 'NO_RECEIPT', `${service} gave no proof that it let go`)
    next = { service, state: 'revoked', tries, at, receipt: answer.receipt }
  } else next = { service, state: 'failed', tries, at, why: answer.why, retryAt: at + retryAfter(tries) }
  return { ...ledger, services: ledger.services.map(one => (one === was ? next : one)) }
}

export type OffboardStatus = Readonly<{ signIn: 'disabled'; everywhere: boolean; revoked: readonly string[]; pending: readonly string[]; failed: readonly string[]; words: string }>

/** What a page may say. "Signed out everywhere" needs a receipt from every service. */
export function statusOf(ledger: Offboarding): OffboardStatus {
  const named = (state: Revocation['state']) => ledger.services.filter(one => one.state === state).map(one => one.service)
  const revoked = named('revoked'), pending = named('pending'), failed = named('failed'), everywhere = !pending.length && !failed.length
  const words = everywhere ? 'Signed out everywhere.' : ['Sign-in here is off.', pending.length && `Still waiting for: ${pending.join(', ')}.`, failed.length && `Did not work yet, will be tried again: ${failed.join(', ')}.`].filter(Boolean).join(' ')
  return { signIn: ledger.signIn, everywhere, revoked, pending, failed, words }
}

/** A stored ledger, read again. One that claims a service let go without its receipt is refused. */
export function restore(text: string): Offboarding {
  let raw: Offboarding
  try { raw = JSON.parse(text) as Offboarding } catch { throw new Refusal('BAD_LEDGER', 'This ledger cannot be read') }
  must(raw && typeof raw === 'object' && raw.signIn === 'disabled' && Array.isArray(raw.services), 'BAD_LEDGER', 'This is no ledger of somebody leaving')
  idOf(raw.person, 'person'); idOf(raw.by, 'by'); clock(raw.at)
  for (const one of raw.services) {
    idOf(one.service, 'service')
    must(['pending', 'failed', 'revoked'].includes(one.state) && Number.isSafeInteger(one.tries) && one.tries >= 0, 'BAD_LEDGER', `${one.service} has no known state`)
    must(one.state !== 'revoked' || (typeof one.receipt === 'string' && one.receipt.trim()), 'NO_RECEIPT', `${one.service} is marked shut without its proof`)
    if (one.state === 'failed') clock(one.retryAt)
  }
  return raw
}

/** The one step. Sign-in is off when this returns; the services follow with `carryOn`. A second press
 *  shuts sign-in again and goes on with the ledger of the first. */
export async function leave(store: OffboardStore, input: Parameters<typeof offboard>[0]): Promise<Offboarding> {
  const kept = await store.read(idOf(input.person, 'person'))
  if (kept !== null) {
    const going = restore(kept)
    await store.commit(going.person, kept)
    return going
  }
  const ledger = offboard(input)
  await store.commit(ledger.person, JSON.stringify(ledger))
  return ledger
}

/** Asks every service that is due, and saves after each answer, so a restart goes on where it stopped. A service without a
 *  revoker is a failure that stays in sight, never a success. */
export async function carryOn(store: OffboardStore, person: string, revokers: Readonly<Record<string, Revoker>>, now: () => number): Promise<Offboarding> {
  const kept = await store.read(person)
  must(kept !== null, 'NO_LEDGER', 'Nobody by this id is leaving')
  let ledger = restore(kept)
  for (const one of ledger.services) {
    if (one.state === 'revoked' || (one.state === 'failed' && now() < one.retryAt)) continue
    let answer: { receipt: string } | { why: string }
    try {
      const revoke = Object.hasOwn(revokers, one.service) ? revokers[one.service] : undefined
      if (!revoke) throw new Error('nothing here can shut this service')
      const receipt = await revoke(person)
      answer = typeof receipt === 'string' && receipt.trim() ? { receipt } : { why: 'the service gave no proof' }
    } catch (error) { answer = { why: error instanceof Error ? error.message : String(error) } }
    ledger = answered(ledger, one.service, { at: now(), ...answer })
    await store.save(person, JSON.stringify(ledger))
  }
  return ledger
}
