// origin: siso build. What the server says in a client's room by itself, right after what a rule waits for was written, so nobody has to have the app open.
// `acts.ts` does the saying: once for each rule and each thing that happened, and never past the rule's cap an hour.
import type { Box } from '../base/box.ts'
import type { Kind, Kinds } from '../base/model.ts'
import { tellRooms } from './acts.ts'
import type { RoomRule } from './kinds.ts'

export interface Written { of: Kind; had: unknown; whole: unknown }
/** In the name of whoever did it, where they stand in the rule's room and may see the rule; else of whoever set the rule. Nobody allowed: nothing is said. */
export function spokenAfter(box: Box, done: readonly Written[], who: string, may?: (person: string, rule: RoomRule) => boolean): void {
  const stands = (id: string, rule: RoomRule) => { const one = box.one('person', id); return !!one && !one.agent && !one.off && !one.left && !!box.one('room', rule.room)?.people.includes(id) && (!may || may(id, rule)) }
  const by = (rule: RoomRule) => (stands(who, rule) ? who : undefined)
  for (const { of, had, whole } of done) {
    if (!whole) continue
    const say = (when: 'file.new' | 'post.out', one: { id: string; client: string }) => tellRooms(box, when, one.client, one.id, (rule) => by(rule) ?? (stands(rule.by, rule) ? rule.by : undefined))
    if (of === 'driveitem' && !had) say('file.new', whole as Kinds['driveitem'])
    // Out, and somebody else has just looked: now the client's room may hear of it.
    if (of === 'clientpost') { const post = whole as Kinds['clientpost']; if (post.state === 'published' && post.checked && !(had as Kinds['clientpost'] | null)?.checked) say('post.out', post) }
  }
}
