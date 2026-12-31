// origin: siso build. The card that opens on any face or name of a person, on every page: it listens once for the whole app, so no page has
// to do anything. A mouse that comes to rest opens it, a finger that stays opens it, and a press goes where it always went.
import { createPortal } from 'react-dom'
import { Mail, MessageCircle, Phone } from 'lucide-react'
import { Face, PersonCard, useNow } from '@siso-blocks/bos'
import { Button, dateFormat, getLocale, intlLocale } from '@siso-blocks/bos/ui'
import { AgentFace } from '../agents/face.tsx'
import { useBox } from '../base/box.ts'
import type { Person } from '../base/model.ts'
import { awayNow } from '../base/line.ts'
import { go, to, words } from '../base/words.ts'
import { zoneOf } from '../base/clock.ts'
import { placeOfZone } from '../calendar/clocks.ts'
import { dayWords } from '../fields/api.ts'
import { NowAt } from '../live/here.tsx'
import { fill } from '../base/money-say.ts'
import { directRoom } from '../talk/api.ts'
import { aheadOf } from './page/week.ts'
import { PlaceOf } from './page/place.tsx'
import { cardAt, useFaceCard } from './use-face-card.ts'

const useT = words(
  { write: 'Write', call: 'Call', mail: 'Email', here: 'Here', busy: 'Busy', off: 'Done for today', away: 'Not here', until: 'Away until', ahead: '{n} h ahead', behind: '{n} h behind', left: 'No longer here', agent: 'An agent', same: 'same time as here' },
  { write: 'Nhắn', call: 'Gọi', mail: 'Email', here: 'Đang ở đây', busy: 'Đang bận', off: 'Xong hôm nay', away: 'Không có mặt', until: 'Vắng đến', ahead: 'sớm hơn {n} giờ', behind: 'muộn hơn {n} giờ', left: 'Không còn ở đây', agent: 'Trợ lý', same: 'cùng giờ với đây' },
)
export default function FaceCards() {
  const box = useBox(), { open, card, shut } = useFaceCard(box), person = open ? box.one('person', open.id) : undefined
  if (!open || !person) return null
  const { at, foot } = open, { left, ...stands } = cardAt(at, foot, innerWidth, innerHeight)
  const from = { '--from-x': `${Math.round(at.left + at.width / 2 - left)}px`, '--from-y': 'top' in stands ? '0px' : '100%' } as Record<string, string>
  return createPortal(<div ref={card} key={`${open.id} ${Math.round(at.left)} ${Math.round(at.top)}`} popover="manual" className="bos-face-pop" style={{ ...from, left, ...stands }}><One person={person} onGo={shut} /></div>, document.body)
}
function One({ person, onGo }: { person: Person; onGo: () => void }) {
  const box = useBox(), t = useT(), now = useNow(30_000), home = zoneOf(box) || 'UTC', zone = person.zone || home, ahead = aheadOf(zone, home, now), off = person.left ? undefined : awayNow(box, person), mine = person.id === box.me
  const time = dateFormat(intlLocale(getLocale()), { hour: '2-digit', minute: '2-digit', timeZone: zone }).format(now), state = person.left ? 'off' : off ? 'away' : person.presence ?? 'away', reach = !mine && !person.left
  return <PersonCard label={person.name} href={to(person.agent ? 'agents' : 'people', person.id)} onGo={onGo} name={person.name} role={person.role} {...(person.agent ? {} : { state, time, where: `${placeOfZone(zone)}, ${ahead ? fill(ahead > 0 ? t.ahead : t.behind, { n: String(Math.abs(ahead)) }) : t.same}` })}
    place={<PlaceOf cover={person.cover} who={person.id} zone={zone} now={now} />} face={person.agent ? <AgentFace person={person} size={68} /> : <Face name={person.name} src={person.photo} size={68} />}
    now={person.agent ? t.agent : person.left ? t.left : off ? `${t.until} ${dayWords(off.until)}` : <>{t[state]}<NowAt who={person.id} /></>}
    ways={reach ? <><Button size="sm" onClick={() => { onGo(); go('talk', directRoom(box, person.id).id) }}><MessageCircle aria-hidden="true" />{t.write}</Button>
      {person.phone ? <Button size="sm" variant="outline" nativeButton={false} render={<a href={`tel:${person.phone}`} title={person.phone} />}><Phone aria-hidden="true" />{t.call}</Button> : null}
      {person.email && !person.agent ? <Button size="sm" variant="outline" nativeButton={false} render={<a href={`mailto:${person.email}`} title={person.email} />}><Mail aria-hidden="true" />{t.mail}</Button> : null}</> : undefined} />
}
