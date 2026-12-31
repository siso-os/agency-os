// origin: siso build. Dual-clock call scheduler drawer: good-for-both slots first, DST-safe time confirmation message ready to copy.
import { useMemo, useState } from 'react'
import { Check, Copy, Moon } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { useBox, useHouse } from '../base/box.ts'
import { cityName, confirmCallMessage, formatClock, goodSlots, isQuietThere } from './clock.ts'
import { bookCall, type DeskItem } from './queue.ts'
import { Word } from './parts.tsx'
import { useReachT } from './words.ts'

export function CallPicker({ item, onClose }: { item: DeskItem; onClose: () => void }) {
  const box = useBox(), house = useHouse(), t = useReachT(), { toast } = useToast(), now = useNow(60_000)
  const theirZone = item.zone ?? house.zone
  const slots = useMemo(() => goodSlots(house, theirZone, now, 5, item.reach.quietFrom, item.reach.quietUntil), [house, theirZone, now, item.reach.quietFrom, item.reach.quietUntil])
  const [picked, setPicked] = useState<number>(slots[0]?.start ?? 0)
  const [copied, setCopied] = useState(false)
  const slot = slots.find((s) => s.start === picked) ?? slots[0]
  const message = slot ? confirmCallMessage(slot.start, theirZone, house.zone, house.lang, item.name) : ''
  const asleepNow = item.zone ? isQuietThere(now, item.zone, item.reach.quietFrom, item.reach.quietUntil) : false

  const copy = () => {
    if (!message) return
    void navigator.clipboard?.writeText(message)
    setCopied(true)
    toast({ type: 'success', title: t.copied })
  }

  const save = () => {
    if (!slot) return
    bookCall(box, item.id, slot.start, slot.end, `${t.call}: ${item.name}`, message)
    toast({ type: 'success', title: t.callBookedToast })
    onClose()
  }

  return (
    <div className="rc-drawer-form">
      <dl className="rc-clocks">
        <div><dt>{t.theirTime}{item.zone ? ` · ${cityName(item.zone)}` : ''}</dt><dd>{formatClock(now, theirZone, house.lang)}{asleepNow ? <Moon aria-label={t.asleep} /> : null}</dd></div>
        <div><dt>{t.ourTime}</dt><dd>{formatClock(now, house.zone, house.lang)}</dd></div>
      </dl>
      <p className="rc-small-note">{t.daylightNote}</p>
      <ul className="rc-slots" role="listbox" aria-label={t.callPickerTitle}>
        {slots.map((s) => (
          <li key={s.start}>
            <button type="button" className="rc-slot-btn" aria-pressed={slot?.start === s.start} onClick={() => { setPicked(s.start); setCopied(false) }}>
              <span>{s.theirLabel}</span>
              <span className="rc-muted">{s.ourLabel}</span>
              {s.goodForBoth ? <Word tone="ok">{t.goodForBoth}</Word> : <Word>{t.quietHours}</Word>}
            </button>
          </li>
        ))}
      </ul>
      {message ? (
        <div className="rc-copy">
          <p>{message}</p>
          <div>
            <Button variant="outline" size="sm" onClick={copy}>
              {copied ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
              {copied ? t.copied : t.copyMsg}
            </Button>
          </div>
        </div>
      ) : null}
      <div className="rc-compose-tools">
        <Button onClick={save} disabled={!slot}>{t.scheduleCall}</Button>
        <Button variant="ghost" onClick={onClose}>{t.cancel}</Button>
      </div>
    </div>
  )
}
