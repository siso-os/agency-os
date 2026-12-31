// origin: siso build. Reports: own boards and ready pages side by side, one sentence that narrows all their cards, goals, what goes out by itself, and the wall.
import { useState, type CSSProperties } from 'react'
import { GripVertical, LayoutDashboard, Mail, Maximize2, Minimize2, Monitor, Pencil, Plus, Send, Trash2, Trophy } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse } from '../base/box.ts'
import type { BoardFilter, Card, Panel } from '../base/model.ts'
import { Fill } from '../base/fill.tsx'
import { Nothing as Empty } from '../base/nothing.tsx'
import { Bar } from '../base/page-bar.tsx'
import { count, go, to, words } from '../base/words.ts'
import { CardFace } from './card.tsx'
import { gone, refuseAsk, shopsIn } from './facts.ts'
import { useGoWith, useOn, useWithOn } from '../live/live.ts'
import { Hold, Lit } from '../live/marks.tsx'
import { Goals, Moment, NewGoal, OpenGoal } from './goals.tsx'
import { useFirst } from './hooks.ts'
import { titleOf } from './names.ts'
import { New, Nothing } from './new.tsx'
import { OpenCard, OpenReady } from './open.tsx'
import { readyCards, readyPage, visibleReadyPages, type ReadyPage } from './ready.ts'
import { sendIt, SentPage } from './send-ui.tsx'
import { addCard, cardsOf, fillBoard, ideasFor, newPanel, panelsOf } from './start.ts'
import { GAP, ROW, useBoard } from './use-board.ts'
import { Wall } from './wall.tsx'
import { SalesBand } from './sales-band.tsx'
import './numbers.css'

const useT = words(
  {
    title: 'Reports', add: 'Add a card', goals: 'Goals', wall: 'On the wall', more: 'More', fresh: 'New board',
    name: 'Name of this board', rename: 'Rename', away: 'Take this board away', first: 'Overview', empty: 'An empty board',
    fill: 'Fill it for me', lift: 'Move', wide: 'Make wider or narrower', half: 'Half width', full: 'Full width',
    place: '{name}, {n} of {all}, {wide} of twelve wide', lost: 'card asks about something that is gone|cards ask about something that is gone', tidy: 'Take away',
    sent: 'Sent by itself', mail: 'Mail it every week', copyBoard: 'Make it my own board', boards: 'Reports',
    show: 'Show', days: 'Which days?', ownDays: 'each card’s own days', last: 'the last {n} days', year: 'the last year',
    in: 'in', shops: 'Which shop?', allShops: 'all shops', by: 'by', people: 'Whose?', everyone: 'everyone',
  },
  {
    title: 'Báo cáo', add: 'Thêm thẻ', goals: 'Mục tiêu', wall: 'Lên màn hình lớn', more: 'Thêm', fresh: 'Bảng mới',
    name: 'Tên bảng', rename: 'Đổi tên', away: 'Bỏ bảng này', first: 'Tổng quan', empty: 'Bảng còn trống',
    fill: 'Xếp sẵn cho tôi', lift: 'Di chuyển', wide: 'Kéo rộng hoặc hẹp', half: 'Nửa chiều ngang', full: 'Toàn chiều ngang',
    place: '{name}, thứ {n} trên {all}, rộng {wide} phần mười hai', lost: 'thẻ hỏi về thứ không còn nữa', tidy: 'Bỏ đi',
    sent: 'Tự gửi đi', mail: 'Gửi email hằng tuần', copyBoard: 'Chép thành bảng của tôi', boards: 'Báo cáo',
    show: 'Xem', days: 'Những ngày nào?', ownDays: 'đúng khoảng ngày của từng thẻ', last: '{n} ngày qua', year: 'một năm qua',
    in: 'tại', shops: 'Cửa hàng nào?', allShops: 'mọi cửa hàng', by: 'của', people: 'Của ai?', everyone: 'mọi người',
  },
)

export default function Numbers({ path: [what, id, sub, a, b] }: { path: string[] }) {
  const box = useBox(), t = useT(), panels = useAll('panel'); useFirst(t.first, !panels.length)
  const panel = panels.find((one) => what === 'board' && one.id === id) ?? (panels.length ? panelsOf(box)[0] : undefined)
  if (what === 'wall' && panel) return <Wall panel={id ?? panel.id} />
  if (what === 'send') return <><SentPage id={id} /><Moment /></>
  if (what === 'ready' && id) {
    if (sub === 'card' && a) return <><OpenReady key={`${id}:${a}`} pageId={id} cardId={a} at={b?.startsWith('at~') ? b.slice(3) : undefined} /><Moment /></>
    const page = readyPage(id)
    if (page) return <><ReadyBoard key={page.id} page={page} /><Moment /></>
  }
  return <>{what === 'card' && id ? <OpenCard key={id} id={id} at={sub === 'at' ? a : undefined} /> : what === 'goals' ? <Goals /> : what === 'goal' && id === 'new' ? <NewGoal /> : what === 'goal' && id ? <OpenGoal key={id} id={id} at={sub === 'at' ? a : undefined} /> : !panel ? null : sub === 'new' ? <New key={`${a}${b}`} panel={panel.id} of={a} table={b} /> : <Board key={panel.id} panel={panel} fresh={sub === 'at' ? a : undefined} />}<Moment /></>
}

/** Which of it the whole page shows, as one sentence. A shop or a person is only asked about where there are several. */
function Narrowed({ filter, onChange, own }: { filter: BoardFilter; onChange: (next: BoardFilter) => void; /** Its cards each have days of their own. */ own?: boolean }) {
  const box = useBox(), t = useT(), shops = shopsIn(box), staff = useAll('person').filter((one) => !one.agent && !one.left && one.access !== 'guest')
  const over = (days: number) => (days === 365 ? t.year : t.last.replace('{n}', String(days)))
  return <p className="ws-num-only">
    {t.show}{' '}<Fill label={t.days} said={filter.days ? over(filter.days) : t.ownDays} items={[...(own ? [{ id: '', label: t.ownDays }] : []), ...[7, 30, 90, 365].map((one) => ({ id: String(one), label: over(one) }))]} chosen={[String(filter.days ?? '')]} onPick={(next) => { onChange({ ...filter, days: Number(next) || undefined }) }} />
    {shops.length > 1 ? <>{' '}{t.in}{' '}<Fill label={t.shops} said={filter.shop ?? t.allShops} items={[{ id: '', label: t.allShops }, ...shops.map((one) => ({ id: one, label: one }))]} chosen={[filter.shop ?? '']} onPick={(next) => { onChange({ ...filter, shop: next || undefined }) }} /></> : null}
    {staff.length > 1 ? <>{' '}{t.by}{' '}<Fill label={t.people} said={box.one('person', filter.who)?.name ?? t.everyone} items={[{ id: '', label: t.everyone }, ...staff.map((one) => ({ id: one.id, label: one.name }))]} chosen={[filter.who ?? '']} onPick={(next) => { onChange({ ...filter, who: next || undefined }) }} /></> : null}
  </p>
}

/** Every report there is, in one row: the boards made here first, then the ready pages this person may see. */
function Tabs({ on }: { on: string }) {
  const box = useBox(), t = useT(), { lang } = useHouse()
  return <header className="ws-num-top"><nav aria-label={t.boards}>
    {panelsOf(box).map((one) => (one.id === on ? <h2 key={one.id} data-name={one.name} ref={show}><input size={1} key={one.name} defaultValue={one.name} aria-label={t.name} onInput={(event) => { event.currentTarget.parentElement!.dataset.name = event.currentTarget.value }} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} onBlur={(event) => { const name = event.target.value.trim(); if (name && name !== one.name) box.patch('panel', one.id, { name }) }} /></h2> : <a key={one.id} href={to('numbers', 'board', one.id)}>{one.name}</a>))}
    {(() => { const taken = new Set(panelsOf(box).map((p) => p.name.trim().toLowerCase())); return visibleReadyPages(box).filter((one) => one.id === on || !taken.has(one.name[lang].trim().toLowerCase())).map((one) => (one.id === on ? <h2 key={one.id} ref={show}>{one.name[lang]}</h2> : <a key={one.id} href={to('numbers', 'ready', one.id)} title={one.line[lang]}>{one.name[lang]}</a>)) })()}
    <button type="button" className="ws-tool" aria-label={t.fresh} title={t.fresh} onClick={() => { go('numbers', 'board', newPanel(box, t.fresh).id) }}><Plus aria-hidden="true" /></button>
  </nav></header>
}

function ReadyBoard({ page }: { page: ReadyPage }) {
  const box = useBox(), t = useT(), { lang } = useHouse()
  const [filter, setFilter] = useState<BoardFilter>({ days: page.days })
  const cards = readyCards(page, lang).filter((one) => !refuseAsk(box, box.me, one.ask))
  const copy = () => {
    const made = newPanel(box, page.name[lang])
    box.together(() => { for (const one of cards) addCard(box, made.id, { ask: one.ask, as: one.as ?? 'number', name: one.name }) })
    go('numbers', 'board', made.id)
  }
  return (
    <div className="ws-sheet ws-num">
      <Bar title={t.title} say={t.more} act={{ icon: <Mail aria-hidden="true" />, label: t.mail, run: () => { sendIt(box, { ready: page.id }, page.name[lang], filter) } }} more={[
        { id: 'copy', icon: <LayoutDashboard aria-hidden="true" />, label: t.copyBoard, onSelect: copy },
        { id: 'send', icon: <Send aria-hidden="true" />, label: t.sent, onSelect: () => go('numbers', 'send') },
        { id: 'goals', icon: <Trophy aria-hidden="true" />, label: t.goals, onSelect: () => go('numbers', 'goals') },
      ]} />
      <Tabs on={page.id} />
      <Narrowed filter={filter} onChange={setFilter} />
      {page.id === 'sales' ? <SalesBand key={JSON.stringify(filter)} filter={filter} /> : null}
      <div className="ws-num-rgrid">
        {cards.map((one) => (
          <article key={one.id} data-wide={one.wide} data-tall={one.tall || undefined}>
            <CardFace
              card={one}
              filter={filter}
              href={to('numbers', 'ready', page.id, 'card', one.id)}
              onOpen={(key) => go('numbers', 'ready', page.id, 'card', one.id, key ? `at~${key}` : '')}
            />
          </article>
        ))}
      </div>
    </div>
  )
}

function Board({ panel, fresh }: { panel: Panel; fresh?: string }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), all = useAll('card'); useAll('table')
  const [filter, setFilter] = useState<BoardFilter>({})
  const every = cardsOf(all, panel.id), lost = every.filter((one) => gone(box, one.ask)), cards = every.filter((one) => !lost.includes(one)), named = (one: Card) => box.one('goal', one.goal)?.name ?? titleOf(box, one, lang, one.as)
  const { board, packed, held, width, said, grab, keys, dragged } = useBoard(box, cards, (id, n, many, wide) => t.place.replace('{name}', named(cards.find((one) => one.id === id)!)).replace('{n}', String(n)).replace('{all}', String(many)).replace('{wide}', String(wide)))
  useOn(held ? `${held.id}/` : undefined, 'writes'); useGoWith(useWithOn(panel.id), (on) => { board.current?.querySelector(`[data-card="${on.split('/')[0]}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) })
  const cell = (width + GAP) / packed.cols, rowH = packed.cols === 1 ? 176 : ROW, gap = packed.cols === 1 ? 26 : GAP, step = rowH + gap, add = () => { go('numbers', 'board', panel.id, 'new') }
  const several = panelsOf(box).length > 1
  return <div className="ws-sheet ws-num">
    <Bar title={t.title} say={t.more} act={{ icon: <Plus aria-hidden="true" />, label: t.add, run: add }} more={[
      { id: 'mail', icon: <Mail aria-hidden="true" />, label: t.mail, onSelect: () => { sendIt(box, { panel: panel.id }, panel.name, filter) } },
      { id: 'send', icon: <Send aria-hidden="true" />, label: t.sent, onSelect: () => go('numbers', 'send') },
      { id: 'goals', icon: <Trophy aria-hidden="true" />, label: t.goals, onSelect: () => go('numbers', 'goals') },
      { id: 'wall', icon: <Monitor aria-hidden="true" />, label: t.wall, onSelect: () => { void document.documentElement.requestFullscreen?.().catch(() => undefined); go('numbers', 'wall', panel.id) } },
      several && { id: 'name', icon: <Pencil aria-hidden="true" />, label: t.rename, onSelect: () => { document.querySelector<HTMLInputElement>('.ws-num-top h2 input')?.select() } },
      several && { id: 'away', icon: <Trash2 aria-hidden="true" />, label: t.away, onSelect: () => { box.together(() => { for (const one of every) box.drop('card', one.id); box.drop('panel', panel.id) }); go('numbers') } },
    ]} />
    <Tabs on={panel.id} />
    {cards.length ? <Narrowed own filter={filter} onChange={setFilter} /> : null}
    {cards.length && panel.id === 'first' ? <SalesBand key={JSON.stringify(filter)} filter={filter} /> : null}
    {every.length ? null : ideasFor(box).length ? <Empty scene="workshop-bench" picture="reports" title={t.empty} under><Button onClick={() => { fillBoard(box, panel.id) }}><LayoutDashboard aria-hidden="true" />{t.fill}</Button><Button variant="ghost" onClick={add}><Plus aria-hidden="true" />{t.add}</Button></Empty> : <Nothing />}
    <div ref={board} className="ws-num-board" data-held={held?.how} style={{ blockSize: Math.max(0, packed.rows * step - gap) }} onClickCapture={(event) => { if (dragged()) { event.preventDefault(); event.stopPropagation() } }}>
      {width ? cards.map((one, n) => { const spot = packed.places.get(one.id)!, up = held?.id === one.id && held.how === 'move', isFull = one.wide >= 10; return <article key={one.id} data-card={one.id} data-up={up || undefined} data-sized={(held?.id === one.id && held.how === 'size') || undefined} data-fresh={fresh === one.id || undefined} ref={fresh === one.id ? arrive : undefined}
        style={{ inlineSize: packed.cols === 1 ? width : spot.w * cell - GAP, blockSize: spot.h * step - gap, transform: up ? `translate(${held.x}px, ${held.y}px)` : `translate(${spot.x * cell}px, ${spot.y * step}px)`, '--i': n } as CSSProperties}
        onPointerDown={(event) => { if (event.pointerType === 'mouse' && !(event.target as Element).closest('button')) grab(event, one.id, 'move') }} onKeyDown={(event) => { if ((event.target as Element).matches('h3 a')) keys(event, one.id) }}>
        <CardFace card={one} filter={filter} dragged={dragged} /><Lit of="card" id={one.id} /><Hold of="panel" item={panel.id} on={one.id} />
        {packed.cols > 1 ? (
          <button
            type="button"
            className="ws-num-wide"
            aria-label={isFull ? t.half : t.full}
            title={isFull ? t.half : t.full}
            onPointerDown={(event) => event.stopPropagation()}
            onClick={(event) => { event.stopPropagation(); box.patch('card', one.id, { wide: isFull ? 6 : 12 }) }}
          >
            {isFull ? <Minimize2 aria-hidden="true" /> : <Maximize2 aria-hidden="true" />}
          </button>
        ) : null}
        <span className="ws-num-grip" aria-hidden="true" title={t.lift} onPointerDown={(event) => { event.stopPropagation(); grab(event, one.id, 'move') }}><GripVertical /></span>
        {packed.cols > 1 ? <span className="ws-num-edge" aria-hidden="true" title={t.wide} onPointerDown={(event) => { event.stopPropagation(); event.preventDefault(); grab(event, one.id, 'size') }} /> : null}
      </article> }) : null}
      {held?.how === 'move' && packed.places.get(held.id) ? (() => { const spot = packed.places.get(held.id)!; return <i className="ws-num-slot" style={{ inlineSize: packed.cols === 1 ? width : spot.w * cell - GAP, blockSize: spot.h * step - gap, transform: `translate(${spot.x * cell}px, ${spot.y * step}px)` }} /> })() : null}
    </div>
    <p className="sr-only" aria-live="polite">{said}</p>
    {lost.length ? <p className="ws-num-lost">{count(lost.length, t.lost)}<button type="button" className="ws-tool" onClick={() => { box.together(() => { for (const one of lost) box.drop('card', one.id) }) }}>{t.tidy}</button></p> : null}
  </div>
}
/** Moves its own row and nothing else: `scrollIntoView` would push the whole window aside while the top bar still finds its width. */
const show = (at: HTMLElement | null) => { const row = at?.parentElement; if (row) row.scrollLeft += at.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - at.offsetWidth) / 2 }
const arrive = (at: HTMLElement | null) => { at?.scrollIntoView({ block: 'center' }) }
