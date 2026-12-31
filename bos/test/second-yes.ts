// What a second person does in the queue: reads the last thing that waits, and says yes to it over the server's own step.
import { newId, type Change, type Deed, type Kind, type Kinds } from '../workspace/src/base/model.ts'
import type { Served } from '../workspace/src/server/server.ts'

export const waiting = (os: Pick<Served, 'box'>): Deed[] => os.box.all('deed').filter((one) => one.state === 'asks' && !!one.gates)
export async function secondYes(os: Pick<Served, 'box' | 'write'>, who: string, deed: Deed | undefined = waiting(os).at(-1)): Promise<Deed> {
  if (!deed) throw new Error('Nothing waits for a yes')
  const at = Date.now(), edit = <K extends Kind>(of: K, was: Kinds[K] | null, now: Kinds[K] | null): Change => ({ id: newId(), of, item: (now ?? was)!.id, was, now, by: who, at })
  await os.write(who, [...deed.changes.map((one) => edit(one.of, (os.box.one(one.of, one.item) ?? null) as never, one.now as never)), edit('deed', deed, { ...deed, state: 'done', said: { by: who, at } })])
  return deed
}
