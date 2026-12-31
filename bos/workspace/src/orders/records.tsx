// origin: siso build. Presentation only. The queue owns the current window, permissions and next action.
import { useState } from 'react'
import { Thing, portraitGround, useFaces } from '@siso-blocks/bos/ui'
import { RowMenu } from '@siso-blocks/bos/desk'
import { usePersonal } from '../yours/use-personal.ts'
import type { RecordView } from '../yours/queue.tsx'
import { go, words } from '../base/words.ts'
import { useOrderPortrait } from './use-order-portrait.ts'
import { ClaySpot } from '../base/art.tsx'
import { ContactFace } from '../base/bust.tsx'
import { ThingPicture } from '../base/thing-picture.tsx'
import { numbered } from '../till/said.ts'
import type { OrdersLine, useOrdersList } from './use-orders-list.ts'
import './records.css'

const useOrderRecordWords = words({ choose: 'Select order' }, { choose: 'Chọn đơn hàng' })
type Model = ReturnType<typeof useOrdersList>
export function OrderRecords({ model, rows, view, pick }: { model: Model; rows: OrdersLine[]; view: RecordView; pick: (v: RecordView) => void }) {
  const { t, pictures, money, under, stateLabel, whoUnder, limits, wants, selection, does, otherLabel, totalText, pays } = model
  const [focus, setFocus] = useState(''), { choose } = useOrderRecordWords(), { safe } = usePersonal()
  const portrait = useOrderPortrait(model.box), faces = useFaces()
  const lead = rows.some(one => one.order.id === focus) ? focus : rows[0]?.order.id
  return <div className="kit-things ws-order-records" data-view={view} role="group" aria-label={t.orders}>
    {rows.map(one => {
      const { order, pot } = one, id = order.id, next = does(one), when = under(one), late = when?.tone === 'late', open = view === 'open' && lead === id
      const due = model.phone && order.day === model.today && !when?.tone ? when?.says.replace(' ', '\u00a0') : when?.says
      const payment = money ? pays(pot) : null, note = [limits.get(id), wants(one), !late && due].filter(Boolean).join(' · ')
      const selected = selection.keys.has(id)
      const change = () => { const keys = new Set(selection.keys); if (selected) keys.delete(id); else keys.add(id); selection.onChange(keys) }
      const lines = order.lines.filter(line => line.words.trim())
      const photos = lines.filter(line => pictures(line.stock))
      const { job, work, clay } = portrait(id)
      const side = view === 'list' ? 40 : open ? 152 : model.phone ? 48 : 92
      const description = lines.map(line => `${numbered(line.count)} × ${line.words}`)
      const menu = <RowMenu label={otherLabel(order)} items={[
        { id: 'open', label: t.openIt, onSelect: () => go('orders', id) },
        { id: 'print', label: t.papers, onSelect: () => go('print', 'order', id) },
        !!order.row && { id: 'page', label: t.page, onSelect: () => go('customers', order.row) },
      ]} />
      return <Thing layout={view + lead} key={id} name={order.who || t.walkIn} size={view === 'list' ? 'row' : open ? 'open' : 'card'}
        onSize={size => {
          if (selection.selecting) return change()
          if (safe) return go('orders', id)
          setFocus(id); pick(size === 'open' ? 'open' : 'cards')
        }}
        late={late} selected={selection.selecting && selected}
        state={<span>{late ? when.says : stateLabel(order)}</span>}
        who={<span>{view === 'list' ? whoUnder(order) : order.number}</span>}
        accent={photos.length || work ? undefined : portraitGround(order.who || t.walkIn, faces)}
        picture={work ? <ThingPicture first src={work} name={job!.title} /> : photos.length ? photos.slice(0, 3).map((line, i) => <ThingPicture first={i === 0} key={line.id} src={pictures(line.stock)} name={line.words} />) : clay ? <ClaySpot name={clay} size={side} /> : order.who ? <ContactFace name={order.who} size={side} /> : <ThingPicture first name={t.what} />}
        sum={money ? <span className="ws-sale-sum"><span><span className="sr-only">{t.total} </span>{totalText(pot)}</span>{payment?.says ? <small data-pays={payment.is}>{payment.says}</small> : null}</span> : null}
        line={open ? description.join(' · ') : [late && stateLabel(order), !photos.length && lines[0]?.words, note, lines.length > 3 && `+${numbered(lines.length - 3)}`].filter(Boolean).join(' · ')}
        facts={<><span>{t.channel}<b>{whoUnder(order)}</b></span>{note && <span>{note}</span>}</>}
        menu={selection.selecting ? <label><input type="checkbox" checked={selected} onChange={change} aria-label={`${choose} ${order.number}`} /></label> : menu}
        act={next ? { label: next[0], run: next[1] } : { label: t.openIt, run: () => go('orders', id) }} />
    })}
  </div>
}
