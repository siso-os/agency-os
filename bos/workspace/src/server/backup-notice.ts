// origin: siso build. What the owners' own page shows of the backup is what is so: it stands on the newest word each of them had about it, follows what is wrong,
// and goes when the server has a good one, whether or not they have read that word.
import type { Box } from '../base/box.ts'
import type { Notice, Person } from '../base/model.ts'
import type { BadBackup } from '../watch/copies.ts'

/** Gives whether anything changed. */
export function standBackup(box: Box, owners: readonly Pick<Person, 'id'>[], bad: BadBackup | undefined): boolean {
  const about = box.all('notice').filter((one) => one.wrong?.includes('copies')), newest = new Map<string, Notice>()
  for (const one of about) if ((newest.get(one.to)?.at ?? -1) < one.at) newest.set(one.to, one)
  const on = new Set(bad ? owners.flatMap(({ id }) => newest.get(id)?.id ?? []) : [])
  let news = false
  for (const one of about) { const backup = on.has(one.id) ? bad : undefined; if (JSON.stringify(backup) !== JSON.stringify(one.backup)) { box.patch('notice', one.id, { backup }); news = true } }
  return news
}
