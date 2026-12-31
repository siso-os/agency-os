// origin: siso build. What runs by itself, row by row: whether each is well, when it last ran and when it is next, and opened, its last runs.
import { useState } from 'react'
import { ChevronDown, Play } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { Waiting } from '../base/art.tsx'
import { useBox, useHouse } from '../base/box.ts'
import { clock, daysTo, when, words } from '../base/words.ts'
import { NAMES, type Line, type Run } from './names.ts'
import { useLines } from './use-runs.ts'
import './runs.css'

const useT = words(
  { last: 'Last', next: 'next', never: 'Not yet', going: 'Runs now', failed: 'Did not work', again: 'Did not work once, tried again in a moment', quiet: 'Quiet for too long', time: 'It took too long and was stopped', now: 'Run it now', done: 'It ran', ran: 'Its last runs', nothing: 'Nothing to do', times: '{n} times', did: '{n} done', every: 'Looks every {n}', soon: 'every {n}', seconds: '{n} seconds', minute: 'minute', minutes: '{n} minutes', hour: 'hour', hours: '{n} hours', since: 'from {when}', any: 'Last had something to do {when}' },
  { last: 'Lần cuối', next: 'lần tới', never: 'Chưa chạy', going: 'Đang chạy', failed: 'Chưa chạy được', again: 'Lỗi một lần, sẽ thử lại ngay', quiet: 'Im quá lâu', time: 'Chạy quá lâu nên đã dừng', now: 'Chạy ngay', done: 'Đã chạy', ran: 'Những lần gần đây', nothing: 'Không có gì để làm', times: '{n} lần', did: 'xong {n}', every: 'Xem lại mỗi {n}', soon: 'mỗi {n}', seconds: '{n} giây', minute: 'phút', minutes: '{n} phút', hour: 'giờ', hours: '{n} giờ', since: 'từ {when}', any: 'Lần cuối có việc: {when}' },
)
type T = ReturnType<typeof useT>
export const BAD = new Set<Run['state']>(['failed', 'quiet'])
export const often = (every: number, t: T, says = t.every) => { const seconds = Math.round(every / 1000), minutes = Math.round(seconds / 60), hours = Math.round(minutes / 60); return says.replace('{n}', seconds < 50 ? t.seconds.replace('{n}', String(Math.round(seconds / 5) * 5)) : minutes === 1 ? t.minute : minutes < 60 ? t.minutes.replace('{n}', String(minutes)) : hours === 1 ? t.hour : t.hours.replace('{n}', String(hours))) }
export const hour = (at: number) => (daysTo(at) ? `${when(at)} ${clock(at)}` : clock(at))
/** So many of them, each a row that opens. */
export function Runs({ all, load }: { all: Run[]; load: () => Promise<void> }) { const [open, setOpen] = useState(''); return <ul>{all.map((one) => <One key={one.id} one={one} load={load} open={open === one.id} onOpen={(on) => setOpen(on ? one.id : '')} />)}</ul> }
function One({ one, open, onOpen, load }: { one: Run; open: boolean; onOpen: (open: boolean) => void; load: () => Promise<void> }) {
  const t = useT(), n = useHouse().lang === 'vi' ? 1 : 0, [name, line] = NAMES[one.id] ?? [one.name ?? [one.id, one.id], undefined], bad = BAD.has(one.state)
  return <li data-bad={bad || undefined} data-open={open || undefined} data-going={one.state === 'going' || undefined}>
    <button type="button" aria-expanded={open} onClick={() => onOpen(!open)}>{one.state === 'going' ? <Waiting name="thinking" size={20} delay={0} /> : <i data-state={one.state} aria-hidden="true" />}<span><b>{name[n]}</b><small>{bad ? `${t[one.state as 'failed' | 'quiet']}${one.why === 'time' ? `. ${t.time}` : ''}` : one.state === 'again' ? t.again : line?.[n] ?? often(one.every, t)}</small></span>
      <span>{one.state === 'never' ? t.never : one.state === 'going' ? t.going : <><b>{hour(one.last!)}</b><small>{one.every > 60_000 && one.next ? `${t.next} ${hour(one.next)}` : often(one.every, t, t.soon)}</small></>}</span><ChevronDown aria-hidden="true" /></button>
    {open ? <More one={one} load={load} /> : null}
  </li>
}
function More({ one, load }: { one: Run; load: () => Promise<void> }) {
  const t = useT(), { source } = useBox(), { toast } = useToast(), lines = useLines(one.id, one.last), [busy, setBusy] = useState(false)
  const now = async () => { setBusy(true); try { const after = await source.runs!.now(one.id); toast(BAD.has(after.state) || after.state === 'again' ? { type: 'error', title: t.failed } : { type: 'success', title: t.done }); await load() } catch (error) { toast({ type: 'error', title: (error as Error).message }) } finally { setBusy(false) } }
  return <div><p>{often(one.every, t)}{one.when ? `. ${t.any.replace('{when}', hour(one.when))}` : ''}</p>{one.why && one.why !== 'time' ? <code>{one.why}</code> : null}
    <Button variant="outline" size="sm" disabled={busy} onClick={() => void now()}><Play aria-hidden="true" />{t.now}</Button>
    {lines?.length ? <><b>{t.ran}</b><ol>{lines.slice(0, 8).map((each) => <Ran key={`${each.at} ${each.many}`} each={each} />)}</ol></> : null}</div>
}
function Ran({ each }: { each: Line }) { const t = useT(); return <li data-bad={each.ok ? undefined : true}><time>{hour(each.at)}</time><span>{!each.ok ? (each.why === 'time' ? t.time : t.failed) : each.did ? t.did.replace('{n}', String(each.did)) : t.nothing}{each.many ? <small>{t.times.replace('{n}', String(each.many))}, {t.since.replace('{when}', hour(each.from!))}</small> : null}</span></li> }
