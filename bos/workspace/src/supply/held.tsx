// origin: siso build. A list that came and looked wrong: what is odd about it, line by line where prices moved, what came, and the two answers. Nothing on
// the other pages changes until one of them is given. And the switch that lets a list come by itself.
import { useState } from 'react'
import { Button, Switch, formatNumber, useToast } from '@siso-blocks/bos/ui'
import { Fold } from '@siso-blocks/bos/desk'
import { TurnIcon } from '../base/art.tsx'
import { useBox } from '../base/box.ts'
import type { Supply, SupplyRead } from '../base/model.ts'
import { words } from '../base/words.ts'
import { newKey } from '../doors/keys.ts'
import { comesAlone, heldStrange, leaveHeld, takeHeld, type Strange } from './hold.ts'
import { Coverage } from './review-list.tsx'
import { Amount } from './parts.tsx'
import { fill, leftWords, momentOf, useT } from './say.ts'

export const useHeldT = words({
  oneLine: '1 line', title: 'The list of {d} is held', why: 'It looks wrong, so nothing has changed. You still see the one before it.', few: '{n} lines came, the one before had {was}.', missing: '{n} codes from the list before are missing ({was} → {now}).', jump: '{n} prices moved by more than a third, out of {of}.', jumpOne: '1 price moved by more than a third, out of {of}.', bare: 'Only {n} lines have a price now, before it was {was}.',
  bareNone: 'No line has a price now, before {was} had one.', blind: 'It does not say how many there are any more, before {was} lines did.', take: 'It is right, use it', leave: 'Leave it out', took: '{name} is in use now', left: '{name} stays as it was', came: 'What came', more: 'and {n} more',
  alone: 'Read it by itself every morning', aloneWhy: 'Broken lists wait for you. Price jumps wait separately.', sent: 'Take in what is sent to it', sentWhy: 'Give this address to your mail service or the supplier. A sheet sent to it comes in by itself; one that looks wrong waits for you.', copy: 'Copy the address', copied: 'Copied',
}, {
  oneLine: '1 dòng', title: 'Danh sách {d} đang chờ', why: 'Trông không ổn nên chưa thay đổi gì. Bạn vẫn đang xem danh sách lần trước.', few: 'Lần này có {n} dòng, lần trước có {was}.', missing: 'Thiếu {n} mã so với danh sách trước ({was} → {now}).', jump: '{n} giá lệch hơn một phần ba, trong {of} giá.', jumpOne: '1 giá lệch hơn một phần ba, trong {of} giá.', bare: 'Chỉ còn {n} dòng có giá, lần trước có {was}.',
  bareNone: 'Không dòng nào có giá, lần trước {was} dòng có giá.', blind: 'Không còn cho biết số lượng, lần trước {was} dòng có.', take: 'Đúng rồi, dùng nó', leave: 'Bỏ qua', took: 'Đã dùng {name} mới', left: '{name} giữ như cũ', came: 'Nội dung vừa nhận', more: 'và {n} dòng nữa',
  alone: 'Tự đọc mỗi sáng', aloneWhy: 'Danh sách lỗi sẽ chờ bạn xem. Giá thay đổi lớn sẽ chờ duyệt riêng.', sent: 'Nhận file gửi tới', sentWhy: 'Đưa địa chỉ này cho dịch vụ thư hoặc nhà cung cấp. File gửi tới sẽ tự vào; file trông không ổn sẽ chờ bạn.', copy: 'Chép địa chỉ', copied: 'Đã chép',
})
type HeldT = ReturnType<typeof useHeldT>
export const strangeWords = (t: HeldT, one: Strange): string => (one.what === 'few' ? fill(t.few, { n: formatNumber(one.now), was: formatNumber(one.was) }) : one.what === 'missing' ? fill(t.missing, { n: formatNumber(one.missing), was: formatNumber(one.was), now: formatNumber(one.now) }) : one.what === 'jump' ? fill(one.n === 1 ? t.jumpOne : t.jump, { n: formatNumber(one.n), of: formatNumber(one.of) }) : one.what === 'blind' ? fill(t.blind, { was: formatNumber(one.was) }) : fill(one.now ? t.bare : t.bareNone, { n: formatNumber(one.now), was: formatNumber(one.was) }))
/** The prices that moved the most, before and after. */
export const Jumps = ({ all, currency }: { all: readonly Strange[]; currency: string }) => { const some = all.flatMap((one) => (one.what === 'jump' ? one.some : [])); return some.length ? <ul className="ws-sup-few">{some.map((one) => <li key={one.code}><span className="min-w-0"><b>{one.name}</b><small>{one.code}</small></span><span className="ws-sup-jump"><s><Amount cents={one.was} currency={currency} /></s><Amount cents={one.now} currency={currency} /></span></li>)}</ul> : null }
const FIRST = 5
/** These say something about prices, and are not said to whoever may not see them. */
export const PRICES: ReadonlySet<Strange['what']> = new Set(['jump', 'bare'])
export function HeldList({ one, now, write, money }: { one: Supply; now: number; write: boolean; money: boolean }) {
  const [replace,choose] = useState<boolean | undefined>()
  const box = useBox(), t = useHeldT(), s = useT(), { toast } = useToast(), held = one.held; if (!held) return null
  const odd = heldStrange(one, held), says = (title: string) => toast({ type: 'success', title: fill(title, { name: one.name }), action: { label: s.undoIt, onClick: () => { box.undo() } } })
  return (
    <div className="ws-sup-held">
      <p><b>{fill(t.title, { d: momentOf(held.at, now) })}.</b> {[...odd.filter((each) => money || !PRICES.has(each.what)).map((each) => strangeWords(t, each)), t.why].join(' ')}</p>
      {money ? <Jumps all={odd} currency={held.currency} /> : null}
      <Fold title={t.came} says={held.lines.length === 1 ? t.oneLine : fill(s.rowsIn, { n: formatNumber(held.lines.length) })}><ul className="ws-sup-few">{held.lines.slice(0, FIRST).map((line) => <li key={line.code}><span className="min-w-0"><b>{line.name}</b><small>{line.code}</small></span><span>{leftWords(s, line)}</span>{money ? <span><Amount cents={line.price} currency={held.currency} /></span> : null}</li>)}</ul>{held.lines.length > FIRST ? <p className="text-sm text-muted-foreground">{fill(t.more, { n: formatNumber(held.lines.length - FIRST) })}</p> : null}</Fold>
      {write && <Coverage one={one} list={{lines:held.lines}} replace={replace} choose={choose} />}
      {write ? <div className="ws-sup-answer"><Button onClick={() => { takeHeld(box, one.id, replace); says(t.took) }}>{t.take}</Button><Button variant="outline" onClick={() => { leaveHeld(box, one.id); says(t.left) }}>{t.leave}</Button></div> : null}
    </div>
  )
}
/** The address a sheet is sent to, as whoever sends it needs it. */
const dropAt = (key: string) => `${location.origin}/in/sheet/${key}`
export function Alone({ one }: { one: Supply }) {
  const box = useBox(), t = useHeldT(), [did, setDid] = useState(false), on = comesAlone(one), link = one.way === 'link'
  const copy = () => { void navigator.clipboard?.writeText(dropAt(one.drop!)).then(() => { setDid(true) }, () => {}) }
  return (
    <div className="ws-sup-alone">
      <Switch label={link ? t.alone : t.sent} checked={on} onCheckedChange={(to: boolean) => { box.patch('supply', one.id, { daily: to, ...(to && !link && !one.drop ? { drop: newKey() } : {}) }) }} />
      <p>{link ? t.aloneWhy : t.sentWhy}</p>
      {on && !link && one.drop ? <p className="ws-sup-address"><code>{dropAt(one.drop)}</code><Button size="sm" variant="outline" onClick={copy}><TurnIcon from="copy" to="done" on={did} size={16} tone="plain" />{did ? t.copied : t.copy}</Button></p> : null}
    </div>
  )
}
/** A read that was held, in the list of reads: its first oddity in a few words. */
export const wasHeld = (read: SupplyRead): boolean => ['few', 'missing', 'jump', 'bare', 'blind'].includes(read.wrong ?? '')
