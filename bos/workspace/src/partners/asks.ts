// origin: siso build. What the partners ask of whoever must decide, for Home and for a phone.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/model.ts'
import { to } from '../base/words.ts'
import { shortDay } from '../debts/say.ts'
import type { Ask } from '../modules.tsx'
import { isOwner } from '../base/line.ts'
import { approvePartner, refusePartner } from './acts.ts'
import { partnersOf } from './engine.ts'
import { waitsOf } from './waits.ts'
import { EN, VI } from './words.ts'

/** An agent, a guest and whoever may not see customers are asked nothing: their rows are not theirs to read either. */
export function partnerAsks(box: Box, lang: Lang): Ask[] {
  const me = box.one('person', box.me), t = lang === 'vi' ? VI : EN; if (!me || me.access === 'guest' || me.agent || !box.one('house', 'house')?.partners) return []
  return waitsOf(box, partnersOf(box), t, { owner: isOwner(me), day: shortDay }).filter((one) => one.is !== 'known' || isOwner(me)).map((one): Ask => ({
    id: `partner ${one.id}`, at: one.at, title: one.title, ...(one.line ? { line: one.line } : {}), ...(one.until ? { until: Date.parse(`${one.until}T23:59`) } : {}), href: to('partners', one.partner),
    ...(one.yes ? { yes: { label: one.yes.label, run: () => one.yes!.run(box) } } : {}),
    ...(one.is === 'join' ? { yes: { label: t.approve, run: () => { approvePartner(box, one.partner) } }, refuse: (why: string) => { refusePartner(box, one.partner, why) } } : {}),
  }))
}
