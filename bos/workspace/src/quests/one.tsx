// origin: siso build. One quest, opened at the side: how it counts, how far you are, what it is worth and why, and where a picture or a link is handed in.
import { useState } from 'react'
import { Camera, Link2, X } from 'lucide-react'
import { Button, Drawer, Input, formatNumber } from '@siso-blocks/bos/ui'
import { PaperSheet } from '@siso-blocks/bos/papercut'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import { newId, type QuestPart, type QuestProof } from '../base/model.ts'
import { when, words } from '../base/words.ts'
import { usePicture } from '../files/use-kept.ts'
import { shrink } from '../goods-pics/shrink-canvas.ts'
import { firstName } from '../people/who.tsx'
import { show, type Shot } from './acts.ts'
import { cutOf } from './cut.ts'
import { LINK, worthOf, type Stand } from './quests.ts'
import { useGame } from './use-game.ts'
import { counted, far, fill, goFor, pointsSaid, until, useSay } from './words.ts'

const useT = words(
  { close: 'Close', counts: 'What counts', far: 'How far', till: 'Time', worth: 'What it is worth', time: 'About {n} minutes of work', hours: 'About {n} hours of work', kept: 'For keeping at it', picture: 'Take a picture', link: 'Or paste a link', send: 'Send it', need: 'It asks for {n}. {have} there so far.', notLink: 'A link begins with https://', bad: 'This picture could not be read.', lost: 'It did not go through. Nothing is lost: send it again.', shot: 'Picture {n}', drop: 'Take it out', yes: '{who} said yes, {at}', not: '{who} said not yet', shown: 'What you showed', open: 'Open the link', same: 'It stays yours at this worth, also when the quest changes.' },
  { close: 'Đóng', counts: 'Tính những gì', far: 'Đã được', till: 'Thời hạn', worth: 'Được bao nhiêu điểm', time: 'Khoảng {n} phút làm việc', hours: 'Khoảng {n} giờ làm việc', kept: 'Vì giữ đều', picture: 'Chụp ảnh', link: 'Hoặc dán đường dẫn', send: 'Gửi đi', need: 'Cần {n}. Đã có {have}.', notLink: 'Đường dẫn bắt đầu bằng https://', bad: 'Không đọc được ảnh này.', lost: 'Chưa gửi được. Không mất gì: hãy gửi lại.', shot: 'Ảnh {n}', drop: 'Bỏ ra', yes: '{who} đã duyệt, {at}', not: '{who} nói chưa được', shown: 'Bạn đã gửi', open: 'Mở đường dẫn', same: 'Điểm này là của bạn, dù nhiệm vụ có đổi.' },
)
export function Parts({ parts, total }: { parts: QuestPart[]; total: number }) {
  const t = useT(), say = useSay()
  return <ul className="ws-quest-parts">{parts.map((one) => <li key={one.what}><span>{one.what === 'kept' ? t.kept : (one.minutes ?? 0) >= 120 ? fill(t.hours, { n: formatNumber(Math.round((one.minutes ?? 0) / 30) / 2) }) : fill(t.time, { n: one.minutes ?? 0 })}</span><b>{one.points}</b></li>)}{parts.length > 1 ? <li><span /><b>{pointsSaid(say, total)}</b></li> : null}</ul>
}
export function Proof({ proof }: { proof: QuestProof[] }) {
  const t = useT()
  return <ul className="ws-quest-proof">{proof.map((one, n) => <li key={one.id}>{one.file ? <Shown file={one.file} name={fill(t.shot, { n: n + 1 })} /> : one.link ? <a href={one.link} target="_blank" rel="noreferrer noopener"><Link2 aria-hidden="true" /><span>{one.link.replace(/^https?:\/\/(www\.)?/, '')}</span></a> : null}</li>)}</ul>
}
/** Its place is there before it is: the page does not jump when it comes. */
function Shown({ file, name }: { file: string; name: string }) {
  const src = usePicture(`kept:${file}`), { wide, high } = useBox().one('file', file) ?? {}
  return <img src={src ?? undefined} alt={name} width={wide} height={high} data-none={!src || undefined} />
}
export function OneQuest({ stand, onClose }: { stand: Stand | undefined; onClose: () => void }) {
  const t = useT()
  return <Drawer open={!!stand} onClose={onClose} title={stand?.quest.name ?? ''} closeLabel={t.close}>{stand ? <Inside key={stand.quest.id} stand={stand} onClose={onClose} /> : null}</Drawer>
}
function Inside({ stand, onClose }: { stand: Stand; onClose: () => void }) {
  const t = useT(), say = useSay(), { today } = useGame(), people = usePeople(), house = useHouse(), { quest, done, is } = stand, worth = done && is !== 'again' ? done : worthOf(quest), by = done?.seen ? people.get(done.seen.by) : undefined, go = is === 'open' ? goFor(say, house, quest) : undefined, first = by ? firstName(by) : ''
  return <div className="ws-quest-one">
    <PaperSheet cut={cutOf(quest)} need={quest.need} have={stand.have ?? 0} is={is} />
    {quest.about ? <p>{quest.about}</p> : null}
    {is === 'again' ? <p className="ws-quest-again"><b>{fill(t.not, { who: first })}</b>{done?.said}</p> : null}
    {quest.counts.by === 'eye' && (is === 'open' || is === 'again') ? <HandIn stand={stand} onClose={onClose} /> : null}
    {done?.proof?.length && is !== 'again' ? <section><h3>{t.shown}</h3><Proof proof={done.proof} /></section> : null}
    <dl><div><dt>{t.counts}</dt><dd>{counted(say, quest)}</dd></div>{is === 'again' || (is === 'open' && quest.counts.by === 'eye') ? null : <div><dt>{t.far}</dt><dd>{is === 'done' && by && done?.seen ? fill(t.yes, { who: first, at: when(done.seen.at) }) : far(say, stand)}</dd></div>}{is === 'done' ? null : <div><dt>{t.till}</dt><dd>{until(say, stand, today) || say.once}</dd></div>}</dl>
    <section><h3>{t.worth}</h3><Parts parts={worth.parts} total={worth.points} />{is === 'done' ? <small>{t.same}</small> : null}</section>
    {go ? <Button render={<a href={go.href} />} nativeButton={false}>{go.label}</Button> : null}
  </div>
}
function HandIn({ stand: { quest, done }, onClose }: { stand: Stand; onClose: () => void }) {
  const t = useT(), { box } = useGame(), [some, setSome] = useState<(Shot & { src: string })[]>([]), [link, setLink] = useState(''), [wrong, setWrong] = useState(''), [going, setGoing] = useState(false), typed = link.trim(), all: (Shot | QuestProof)[] = typed && LINK.test(typed) ? [...some, { id: 'link', link: typed }] : some, ready = all.length >= quest.need
  const add = async (file: File | undefined) => { if (!file) return; setWrong(''); try { const { blob, wide, high } = await shrink(file); setSome((was) => [...was, { id: newId(), blob, wide, high, src: URL.createObjectURL(blob) }].slice(0, 12)) } catch { setWrong(t.bad) } }
  const drop = (one: { id: string; src: string }) => { URL.revokeObjectURL(one.src); setSome((was) => was.filter((each) => each.id !== one.id)) }
  const send = async () => { if (typed && !LINK.test(typed)) return setWrong(t.notLink); if (!ready || going) return; setGoing(true); try { await show(box, quest, all.map((one) => (one.id === 'link' ? { ...one, id: newId() } : one)), done); for (const one of some) URL.revokeObjectURL(one.src); onClose() } catch { setWrong(t.lost); setGoing(false) } }
  return <form className="ws-quest-hand" onSubmit={(event) => { event.preventDefault(); void send() }}>
    {some.length ? <ul className="ws-quest-proof">{some.map((one, n) => <li key={one.id}><img src={one.src} alt={fill(t.shot, { n: n + 1 })} /><button type="button" aria-label={t.drop} title={t.drop} onClick={() => drop(one)}><X aria-hidden="true" /></button></li>)}</ul> : null}
    <label className="ws-quest-shoot"><Camera aria-hidden="true" />{t.picture}<input type="file" accept="image/*" className="sr-only" onChange={(event) => { void add(event.target.files?.[0]); event.target.value = '' }} /></label>
    <Input type="url" inputMode="url" aria-label={t.link} placeholder={t.link} value={link} onChange={(event) => { setLink(event.target.value); setWrong('') }} />
    {wrong ? <p role="alert" className="ws-quest-wrong">{wrong}</p> : quest.need > 1 ? <small>{fill(t.need, { n: quest.need, have: all.length })}</small> : null}
    <Button type="submit" disabled={(!ready && !typed) || going}>{t.send}</Button>
  </form>
}
