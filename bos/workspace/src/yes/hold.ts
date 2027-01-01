// origin: siso build. What a step turns into when a sentence holds it: it is kept as a deed that asks, and whoever wants it hears who has
// to say yes. The server and a workspace that lives in a browser both ask here.
import { called } from '../base/called.ts'
import { newId, type Change, type Deed, type Notice } from '../base/model.ts'
import { deedWaits } from '../hands/answer.ts'
import type { World } from '../base/line.ts'
import { change, heldAs, type Whole } from './gate.ts'

export interface Hold { deed: string; words: string; /** Written in place of the step. */ keep: Whole[] }
/** `yes` is the deed this step says yes to, if it does: it is judged as the one's who asked, with this yes counted. */
export function hold(world: World, who: string, step: Whole[], yes: Deed | undefined, now: number, /** Somebody did it on their own screen, no agent and no app. */ pressed = false): Hold | null {
  // An answer to what a sentence held brings that along and nothing else: whatever else is in the step is asked like anything (withdrawing is no yes).
  const said = step.filter(({ of, was, now }) => of === 'deed' && (was as Deed | null)?.gates && (was as Deed).state !== (now as Deed | null)?.state)
  if (said.length) {
    const brings = new Set(said.flatMap(({ was, now }) => ((now as Deed | null)?.state === 'done' ? (was as Deed).changes.map((one) => `${one.of}/${one.item}`) : []))), more = step.filter((one) => one.of !== 'deed' && !brings.has(`${one.of}/${one.item}`))
    return more.length ? hold(world, who, more, undefined, now, pressed) : null
  }
  const real = step.filter((one) => one.of !== 'deed'), own = step.find((one) => one.of === 'deed' && !one.was)?.now as Deed | undefined, by = yes?.by ?? who
  // An agent that knew it would need a yes asks in its own words: what it wants stands in its deed.
  if (!real.length && own?.state === 'asks' && !own.gates && !own.changes.length) return null
  const wants = real.length || own?.state !== 'asks' ? undefined : own.changes
  const held = wants?.length ? heldAs(world, by, wants, now, own) : real.length ? heldAs(world, by, real, now, yes ?? own, /* Whoever says yes to an app of their own has not said it as somebody else. */ yes && yes.by !== who ? [who] : [], pressed && !yes) : null
  if (!held) return null
  const { deed, old } = held, lang = world.one('house', 'house')?.lang, vi = lang === 'vi', names = deedWaits(world, deed).flatMap((id) => called(world.one('person', id), lang) || []), all = names.length > 1 ? `${names.slice(0, -1).join(', ')} ${deed.needs! > 1 ? (vi ? 'và' : 'and') : vi ? 'hoặc' : 'or'} ${names.at(-1)}` : (names[0] ?? (vi ? 'chủ' : 'an owner'))
  // Somebody else had asked something of the same part: theirs is over, and they hear by whom.
  const over = (one: Deed): Whole[] => { const mine = one.by === by, name = called(world.one('person', by), lang), words = vi ? `${name} vừa đề nghị khác về cùng việc này` : `${name} has asked for something else of the same since`; return [change('deed', one, { ...one, state: 'back', said: { by, at: now, ...(mine ? {} : { words }) } }, by, now), ...(mine || world.one('person', one.by)?.agent ? [] : [change('notice', null, { id: newId(), to: one.by, by, at: now, words, on: { of: 'deed', id: one.id } } satisfies Notice, by, now)])] }
  return { deed: deed.id, words: vi ? `Việc này chờ ${all} duyệt.` : `This waits for a yes from ${all}.`, keep: [...old.flatMap(over), change('deed', world.one('deed', deed.id) ?? null, deed, by, now)] }
}
/** The deed that a step made in this browser says yes to. */
export const yesIn = (step: Change[]): Deed | undefined => step.flatMap(({ of, was, now }) => (of === 'deed' && (was as Deed | null)?.state === 'asks' && (now as Deed | null)?.state === 'done' ? [was as Deed] : []))[0]
