// origin: siso build. A thank-you as a card cut from paper: who it is for, the picture that says why, the words large on its paper, and who said it.
import type { CSSProperties, ReactNode } from 'react'
import { ArrowUpRight, Ellipsis, Heart, Trash2 } from 'lucide-react'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@siso-blocks/bos/ui'
import { CARD_PICTURES, Living } from '@siso-blocks/bos/cards'
import { Who } from '../agents/face.tsx'
import { useBox, useHouse, useMe, useOne, usePeople } from '../base/box.ts'
import { hrefOf, nameOf } from '../base/links.ts'
import type { Thanks } from '../base/model.ts'
import { when, words } from '../base/words.ts'
import { firstName } from '../people/who.tsx'
import { isOwner } from '../base/line.ts'
import { markOf } from './marks.ts'
import { beGlad } from './wall.ts'
import './wins.css'

export const useThanksWords = words({ and: 'and', glad: 'Glad with them', drop: 'Take it off the wall', more: 'More', about: 'About' }, { and: 'và', glad: 'Vui cùng', drop: 'Gỡ khỏi tường', more: 'Thêm', about: 'Về' })
/** "Linh", "Linh and Marcus", "Linh, Marcus and Hana". */
export function useNames() { const people = usePeople(), { lang } = useHouse(), t = useThanksWords(); return (ids: string[]) => { const names = ids.map((id) => people.get(id)).filter((one) => !!one).map((one) => firstName(one, lang)); return names.length > 1 ? `${names.slice(0, -1).join(', ')} ${t.and} ${names.at(-1)}` : names[0] ?? '' } }
/** The same card while it is written: `words` is then the field. */
export function Sheet({ one, words: field, foot, large }: { one: Pick<Thanks, 'by' | 'to' | 'words' | 'mark'>; words?: ReactNode; foot?: ReactNode; large?: boolean }) {
  const people = usePeople(), names = useNames(), { lang } = useHouse(), long = one.words.length
  const { card, [lang]: says } = markOf(one.mark), art = CARD_PICTURES[card]
  return <article className="ws-thx" data-long={long > 150 ? 'l' : long > 84 ? 'm' : long > 36 ? 's' : 'xs'} data-large={large || undefined} style={{ '--b': art.paper, '--t': art.ink, '--shade': art.shade ?? 0 } as CSSProperties}>
    <span className="ws-thx-art"><Living name={card} self={large} label={says} /></span>
    <header><span>{one.to.slice(0, 4).map((id) => <Who key={id} person={people.get(id)} size={large ? 44 : 34} />)}</span><b>{names(one.to)}</b></header>
    {field ?? <p>{one.words || says}</p>}
    <footer><Who person={people.get(one.by)} size={24} /><span>{people.get(one.by)?.name}</span>{foot}</footer>
  </article>
}
export function ThanksCard({ one, fresh }: { one: Thanks; fresh?: boolean }) {
  const box = useBox(), t = useThanksWords(), me = useMe(), glad = Object.keys(one.glad ?? {}).filter((id) => one.glad![id]), mine = glad.includes(me.id), there = useOne(one.on?.of ?? 'row', one.on?.id), name = one.on && there ? nameOf(box)(one.on.of, one.on.id) : '', may = one.by === me.id || isOwner(me)
  return <div className="ws-thx-in" data-fresh={fresh || undefined} id={`thx-${one.id}`}><Sheet one={one} foot={<><time>{when(one.at)}</time><button type="button" className="ws-thx-glad" aria-pressed={mine} aria-label={t.glad} title={t.glad} onClick={() => beGlad(box, one)}><Heart aria-hidden="true" />{glad.length || ''}</button></>} />
    {name || may ? <DropdownMenu><DropdownMenuTrigger className="ws-thx-more" aria-label={t.more}><Ellipsis aria-hidden="true" /></DropdownMenuTrigger><DropdownMenuContent align="end" className="ws-menu">{name ? <DropdownMenuItem onClick={() => { location.hash = hrefOf(box, one.on) }}><ArrowUpRight aria-hidden="true" />{t.about}: {name}</DropdownMenuItem> : null}{may ? <DropdownMenuItem onClick={() => box.drop('thanks', one.id)}><Trash2 aria-hidden="true" />{t.drop}</DropdownMenuItem> : null}</DropdownMenuContent></DropdownMenu> : null}</div>
}
