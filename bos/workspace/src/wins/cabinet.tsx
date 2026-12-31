// origin: siso build. Somebody's trophies as a cabinet: what they earned, the newest first, and on their own page the next three with how
// far they are. Pressed, one comes out and can be turned. How many have the same is a quiet word on it and no order of people.
import { useRef, useState } from 'react'
import { PersonPart } from '@siso-blocks/bos'
import { Dialog, DialogContent, DialogDescription, DialogTitle, dateFormat, formatNumber, getLocale, intlLocale } from '@siso-blocks/bos/ui'
import { Cabinet, ClaySpot, LiftOut, TrophyArt, TurningTrophy } from '../base/art.tsx'
import { useBox, useHouse } from '../base/box.ts'
import { usePhone } from '../base/turn.ts'
import type { Person } from '../base/model.ts'
import { to, words } from '../base/words.ts'
import { dayAt } from '../fields/values.ts'
import { fill } from '../base/money-say.ts'
import { coming, saysOf, standing, trophiesOf, type Trophy } from './trophies.ts'
import { useHave, useRows } from './use-shelf.ts'
import './cabinet.css'

const useT = words(
  { title: 'Trophies', mine: 'Your trophies', next: 'Next', far: '{have} of {need}', have: '{n} of {all} here have it', first: 'Nobody else here has it yet', all: 'All of them', none: 'The first one comes with the first thing you finish.', got: '{n} earned', bronze: 'Bronze', silver: 'Silver', gold: 'Gold', brand: 'Highest', turn: 'Turn it round', front: 'To the front' },
  { title: 'Cúp', mine: 'Cúp của bạn', next: 'Sắp tới', far: '{have} trên {need}', have: '{n} trên {all} người ở đây có', first: 'Ở đây chưa ai khác có', all: 'Xem tất cả', none: 'Chiếc đầu tiên đến cùng việc đầu tiên bạn làm xong.', got: 'đã có {n}', bronze: 'Đồng', silver: 'Bạc', gold: 'Vàng', brand: 'Cao nhất', turn: 'Xoay ra sau', front: 'Về mặt trước' },
)
const NEXT = 3, PHONE = 3
/** @param whole All that are still to come as well, not just the nearest: on one's own page of wins. */
export default function Shelf({ person, whole }: { person: Person; whole?: boolean }) {
  const box = useBox(), t = useT(), phone = usePhone(), house = useHouse(), { lang } = house, mine = person.id === box.me, [out, setOut] = useState<string | null>(null), from = useRef<HTMLElement | null>(null); useRows()
  const day = (key: string, short?: boolean) => dateFormat(intlLocale(getLocale()), { day: 'numeric', month: 'short', ...(short && key.slice(0, 4) === String(new Date().getFullYear()) ? {} : { year: 'numeric' }) }).format(dayAt(key)).replaceAll(' ', '\u00a0'), all = trophiesOf(box, person), got = standing(all)
  // On a phone their own page keeps to two boards; the rest is one press away.
  const shown = [...(phone && mine && !whole ? got.slice(0, PHONE) : got), ...(mine ? coming(all).slice(0, whole ? undefined : NEXT) : [])], one = shown.find((it) => it.id === out), have = useHave(one)
  const far = (it: Trophy) => fill(t.far, { have: formatNumber(it.have), need: formatNumber(it.need) }), art = (it: Trophy) => <ClaySpot name={it.kind.art} tier={it.finish} size={208} />
  if (!shown.length) return null
  return (
    <PersonPart id="trophies" title={mine ? t.mine : t.title} end={mine && !whole ? <a href={to('wins', 'you')}>{t.all}</a> : fill(t.got, { n: formatNumber(got.length) })}>
      <Cabinet label={mine ? t.mine : t.title} next={t.next} picked={out} onPick={(id, pressed) => { from.current = pressed; setOut(id) }} items={shown.map((it) => ({ id: it.id, title: saysOf(it, lang).name, finish: it.finish, art: art(it), thing: it.kind.art, got: !!it.at, line: it.at ? `${t[it.finish]}, ${day(it.at, true)}` : phone ? far(it) : `${t[it.finish]}, ${far(it)}`, progress: it.have / it.need }))} />
      <Dialog open={!!one} onOpenChange={(open) => { if (!open) setOut(null) }}>{one ? <DialogContent className="ws-trophy" data-finish={one.finish}>
        <LiftOut key={one.id} from={from.current} className="ws-trophy-out">{one.at ? <TurningTrophy name={one.kind.art} label={`${saysOf(one, lang).name}. ${saysOf(one, lang).why}, ${day(one.at)}, ${house.name}`} cut={{ front: saysOf(one, lang).name, back: [day(one.at), saysOf(one, lang).why, house.name] }} turn={t.turn} back={t.front} still={<TrophyArt art={art(one)} thing={one.kind.art} got />} /> : <TrophyArt art={art(one)} thing={one.kind.art} progress={one.have / one.need} />}</LiftOut>
        <DialogTitle>{saysOf(one, lang).name}</DialogTitle><DialogDescription>{one.at ? saysOf(one, lang).dry : saysOf(one, lang).why}</DialogDescription>
        <p className="ws-trophy-foot"><b>{t[one.finish]}</b><span>{one.at ? day(one.at) : far(one)}</span>{one.at && have && have.all > 1 ? <span>{have.n <= 1 ? t.first : fill(t.have, { n: formatNumber(have.n), all: formatNumber(have.all) })}</span> : null}</p>
      </DialogContent> : null}</Dialog>
    </PersonPart>
  )
}
