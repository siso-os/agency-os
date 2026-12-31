// origin: siso build. An address of this workspace pasted in a page becomes the thing itself, by its name of today, for whoever may see it.
import type { Box } from '../base/box.ts'
import { allows, limitsOf, pageOn } from '../roles/api.ts'
import { seenBy } from '../base/seen.ts'

type Kind = 'person' | 'doc' | 'row' | 'order'
export interface Destination { of: Kind; id: string }

// Only workspace URLs can turn into live references. Neither a title nor a
// person's name is copied into the block. The reader resolves it again.
export function destination(url: string, current: string): Destination | undefined {
  try {
    const link = new URL(url, current), here = new URL(current)
    if (link.origin !== here.origin || link.pathname !== here.pathname || !link.hash.startsWith('#/')) return
    const [screen, key, sub, item] = link.hash.slice(2).split('/').map(decodeURIComponent)
    if (!key) return
    if (screen === 'docs' && !['new', 'bin'].includes(key)) return { of: 'doc', id: key }
    if (screen === 'people') return { of: 'person', id: key }
    if (screen === 'orders') return { of: 'order', id: key }
    if (screen === 'tables' && sub === 'row' && item) return { of: 'row', id: item }
  } catch { /* Keep malformed addresses as text. */ }
}

export function visible(box: Box, { of, id }: Destination) {
  const me = box.one('person', box.me)
  if (!me || me.left) return false
  // A colleague's name in a text is only a name: whoever sees them sees it, also where the page of people is closed.
  if (of !== 'person' && (me.talent || !pageOn(box, { doc: 'docs', row: 'tables', order: 'orders' }[of], me))) return false
  if (of === 'doc' && box.one('doc', id)?.bin) return false
  if (of === 'row' && box.one('row', id)?.bin) return false
  const item = box.one(of, id)
  return !!item && seenBy((kind, key) => box.one(kind, key), me.id, of, item) && allows(box, limitsOf(box, me), of, item, (kind, row) => !!box.one(kind, row.id))
}
