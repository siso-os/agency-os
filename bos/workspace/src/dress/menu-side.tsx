// origin: siso build. The side of the menu: every page this person may open, as it stands in the menu. Drag one, step it with the keys, or
// switch it off, and the menu beside it is another one at once. Switching off tidies and shuts nothing: the page stands under Hidden behind More.
import { useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { ArrowDown, ArrowUp, GripVertical } from 'lucide-react'
import { Button, Switch, useToast } from '@siso-blocks/bos/ui'
import { usePhone } from '../base/turn.ts'
import { words } from '../base/words.ts'
import { say, useArrangeWords } from '../home-board/index.ts'
import { usePersonal } from '../yours/index.ts'
import { glideRows, useAboveBar, useMenuHands } from './menu-hands.ts'
import { choiceOf, linesOf, settled, stepLine, switchLine, staysIn, type Line, type MenuLook } from './menu-lines.ts'
import { menuStep, useMenuHand } from './menu-steps.ts'

const useT = words(
  { how: 'Drag a page to its place. One you switch off moves to Hidden, at the end of the menu, and still opens from search and links.', howPhone: 'The first ones stand in the bar below. One you switch off moves to Hidden, and still opens from search and links.', dept: 'You are looking at {name}: its own pages stand first.', bar: 'In the bar', top: 'Every day', more: 'More', up: 'Move {name} up', down: 'Move {name} down', show: '{name} in the menu', off: '{name} is hidden', on: '{name} is in the menu', always: 'Always here', was: 'As it was', fresh: 'The menu is as it was', waits: 'waiting' },
  { how: 'Kéo một mục đến chỗ bạn muốn. Mục đã tắt nằm trong phần Đã ẩn, ở cuối danh sách, và vẫn mở được từ ô tìm kiếm và liên kết.', howPhone: 'Các mục đầu tiên nằm ở thanh bên dưới. Mục đã tắt nằm trong phần Đã ẩn, và vẫn mở được từ ô tìm kiếm và liên kết.', dept: 'Bạn đang xem {name}: các mục của bộ phận này đứng trước.', bar: 'Trên thanh', top: 'Mỗi ngày', more: 'Thêm', up: 'Đưa {name} lên', down: 'Đưa {name} xuống', show: '{name} trong thanh mục', off: 'Đã ẩn {name}', on: '{name} đang hiện', always: 'Luôn có', was: 'Như ban đầu', fresh: 'Các mục đã về như ban đầu', waits: 'đang chờ' },
)
export default function MenuSide({ look }: { look: MenuLook }) {
  const t = useT(), a = useArrangeWords(), phone = usePhone(), { active, me, screen, safe, change, reset } = usePersonal(), { toast } = useToast()
  const key = `menu.${screen}` as const, choice = active[key]?.value, mine = !!me.personal?.[key], list = useRef<HTMLOListElement>(null), [said, setSaid] = useState('')
  const lines = useMemo(() => linesOf(look, choice, { front: look.flat && !phone ? t.top : t.bar, more: t.more }), [look, choice, t, phone])
  const put = (was: typeof choice) => glideRows(list.current, () => { if (was) change(key, was); else reset(key) })
  useMenuHand(put); useAboveBar(list, phone)
  const keep = (next: Line[]) => { menuStep(me.personal?.[key]?.value); change(key, choiceOf(next, choice)) }
  const tells = (next: Line[], id: string) => { const pages = next.filter((one) => !one.head), one = pages.find((each) => each.id === id)!; setSaid(say(a.at, { name: one.name, n: pages.indexOf(one) + 1, all: pages.length })) }
  const hands = useMenuHands(list, lines, (laid, id) => { const next = settled(lines, laid, id); keep(next); tells(next, id) })
  const step = (id: string, way: 1 | -1) => { const next = stepLine(lines, id, way); if (next === lines) return; glideRows(list.current, () => { keep(next) }); tells(next, id) }
  const keys = (event: KeyboardEvent, id: string) => { const way = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0; if (way) { event.preventDefault(); step(id, way) } }
  return <>
    <section className="ws-mn">
      <p>{phone ? t.howPhone : t.how}{look.dept ? ` ${say(t.dept, { name: look.dept })}` : ''}</p>
      <ol ref={list}>{hands.lines.map((one) => one.head ? <li key={one.id} data-line={one.id} className="ws-mn-head"><h3>{one.name}</h3></li>
        : <li key={one.id} data-line={one.id} data-under={one.under} data-off={one.off} data-held={hands.held?.has(one.id) || undefined} onPointerDown={(event) => { if (event.pointerType === 'mouse' && !(event.target as Element).closest('button, [role=switch], label')) hands.press(event, one.id) }}>
          <button type="button" className="ws-mn-grip" disabled={safe} aria-label={say(a.move, { name: one.name })} onPointerDown={(event) => { hands.press(event, one.id) }} onKeyDown={(event) => { keys(event, one.id) }}><GripVertical aria-hidden="true" /></button>
          <i aria-hidden="true">{one.place!.icon}</i><b title={one.name}><span>{one.name}</span>{one.off && one.place!.badge ? <em>{one.place!.badge} {t.waits}</em> : null}</b>
          <span className="ws-mn-steps"><button type="button" onClick={() => { step(one.id, -1) }} aria-label={say(t.up, { name: one.name })}><ArrowUp aria-hidden="true" /></button><button type="button" onClick={() => { step(one.id, 1) }} aria-label={say(t.down, { name: one.name })}><ArrowDown aria-hidden="true" /></button></span>
          {staysIn(one.id) ? <small>{t.always}</small> : <Switch hideLabel checked={!one.off} disabled={safe} label={say(t.show, { name: one.name })} onCheckedChange={(on) => { glideRows(list.current, () => { keep(switchLine(lines, one.id, on)) }); setSaid(say(on ? t.on : t.off, { name: one.name })) }} />}
        </li>)}</ol>
      <p className="sr-only" role="status">{said}</p>
    </section>
    {mine ? <section className="ws-dp-all"><Button variant="ghost" onClick={() => { menuStep(me.personal?.[key]?.value); put(undefined); toast({ type: 'success', title: t.fresh }) }}>{t.was}</Button></section> : null}
  </>
}
