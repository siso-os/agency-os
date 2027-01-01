// origin: siso build. A field on screen: read (Value) and changed (Change), for every kind of field, in one place. The record page,
// the form, cards and filters all draw through these two.
import { Bar } from './bar.tsx'
export { Bar } from './bar.tsx'
import { useState, type FocusEvent } from 'react'
import { flushSync } from 'react-dom'
import { ArrowUpRight, Check, Clock, FileText, Lock, Plus, Star, X } from 'lucide-react'
import { DayPicker, formatNumber, Switch, TimeBox } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { useAll, useBox } from '../base/box.ts'
import { Away, newId, type Field, type Person, type Row, type Table } from '../base/model.ts'
import { useSafeSave } from '../base/safe-save.ts'
import { SaveState } from '../base/save-state.tsx'
import { TONES } from '../base/glyph.tsx'
import { hrefOf, rowName } from '../base/links.ts'
import { Faces, Ground, PickGround, Tag } from '../base/parts.tsx'
import { typedIn, useDraft } from '../base/typed.ts'
import { PickList, Pop } from '../base/pop.tsx'
import { daysTo, words } from '../base/words.ts'
import { Mention } from '../docs/mention.tsx'
import { isOwner } from '../base/line.ts'
import { living, runningOn, seesLive } from '../fields/live.ts'
import { cash, dayAt, dayKey, empty, faultIn, figureWords, fixed, isDone, hourKey, list, makeRow, money, num, onDay, optionOf, read, readAs, say, setValue, timeIn } from '../fields/values.ts'

const useT = words({ hour: 'At what time', add: 'Add', none: 'Empty', take: 'Take away', open: 'Open', worked: 'Worked out from the other fields', owners: 'Only an owner sees this', mine: 'Your hours and those of your people', of: 'of', nought: 'Divided by zero', figure: 'Not a number:', field: 'No field called', circle: 'It uses itself', above: 'Something is wrong in', wrong: 'The formula cannot be read' }, { hour: 'Lúc mấy giờ', add: 'Thêm', none: 'Trống', take: 'Bỏ', open: 'Mở', worked: 'Tính từ các trường khác', owners: 'Chỉ chủ mới thấy mục này', mine: 'Giờ của bạn và người dưới quyền', of: 'trên', nought: 'Chia cho số không', figure: 'Không phải là số:', field: 'Không có trường tên', circle: 'Nó dùng chính nó', above: 'Có lỗi trong', wrong: 'Không đọc được công thức' })

export function Stars({ value, onChange, label }: { value: number; onChange?: (value: number) => void; label: string }) {
  return <span className="ws-stars" role={onChange ? 'radiogroup' : 'img'} aria-label={`${label}: ${value} / 5`}>{[1, 2, 3, 4, 5].map((n) => onChange ? <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={String(n)} data-on={n <= value || undefined} onClick={() => onChange(value === n ? 0 : n)}><Star aria-hidden="true" /></button> : <Star key={n} aria-hidden="true" data-on={n <= value || undefined} />)}</span>
}

/** What went wrong in a formula, in the cell where its answer would stand. */
function Wrong({ table, row, field }: { table: Table; row: Row; field: Field }) {
  const box = useBox(), t = useT(), fault = faultIn(box, table, row, field)
  if (!fault) return null
  const said = fault.why === 'nought' || fault.why === 'circle' ? t[fault.why] : fault.why === 'figure' || fault.why === 'field' || fault.why === 'above' ? `${t[fault.why]} ${fault.at}` : t.wrong
  return <span className="ws-fault" title={said}>{said}</span>
}
/** A figure that adds itself up. While a clock runs on the row it moves. */
function Live({ table, row, field }: { table: Table; row: Row; field: Field }) {
  const box = useBox(), t = useT(), what = field.live ?? 'hours', clocks = what === 'hours' || what === 'cost' || what === 'left' ? runningOn(box, row.id) : [], now = useNow(1000, clocks.length > 0)
  useAll('shift'); useAll('bill')
  if (!seesLive(box, field)) return <span className="ws-counts-shut" title={t.owners}><Lock aria-hidden="true" /></span>
  const { value, of, part } = living(box, row, field, clocks.length ? now : undefined)
  if (value === undefined) return null
  const over = part !== undefined && part > 1, said = what === 'hours' && clocks.length ? hms(value) : what === 'cost' && clocks.length ? cash(box, Math.round(value * 100) / 100, field.currency, true) : figureWords(box, field, value)
  return <span className="ws-counts" data-on={clocks.length ? '' : undefined} data-over={over || undefined} title={[of === undefined ? '' : `${said} ${t.of} ${figureWords(box, table.fields.find((one) => one.id === field.of) ? { ...field, currency: field.currency } : field, of)}`, what === 'hours' && !isOwner(box.one('person', box.me)) ? t.mine : ''].filter(Boolean).join(' · ') || undefined}>{part === undefined ? null : <Bar value={part * 100} tone={over ? 'crit' : part > .85 && what !== 'paid' && what !== 'invoiced' ? 'warn' : undefined} />}<b>{said}</b></span>
}
const hms = (hours: number) => { const all = Math.floor(hours * 3600), two = (n: number) => String(n).padStart(2, '0'); return `${Math.floor(all / 3600)}:${two(Math.floor(all / 60) % 60)}:${two(all % 60)}` }

/** The value as it is read. `plain` leaves links as words (inside a card that is one link itself). */
export function Value({ table, row, field, plain }: { table: Table; row: Row; field: Field; plain?: boolean }) {
  const box = useBox(), value = read(box, table, row, field)
  if (field.type === 'rating') return num(value) ? <Stars value={num(value)} label={field.name} /> : null
  if (field.type === 'live') return <Live table={table} row={row} field={field} />
  if (empty(value) && value !== 0) return field.type === 'sum' && value === null ? <Wrong table={table} row={row} field={field} /> : null
  switch (field.type) {
    case 'choice': return <Tag choice={optionOf(field, value)} dot />
    case 'choices': return <span className="ws-tags">{list(value).map((one) => <Tag key={one} choice={optionOf(field, one)} />)}</span>
    case 'person': return <Faces ids={list(value)} names />
    case 'percent': return <span className="ws-percent"><Bar value={num(value)} />{say(box, table, row, field)}</span>
    case 'date': { const off = daysTo(dayAt(value)); return <time data-late={(off < 0 && !isDone(table, row) && field.due) || undefined}>{say(box, table, row, field)}</time> }
    case 'picture': return <Ground cover={list(value)[0]} />
    case 'check': return <span className="ws-tick" data-on=""><Check aria-hidden="true" /></span>
    case 'link': return plain ? <>{say(box, table, row, field)}</> : <span className="ws-tags">{list(value).map((one) => <Mention key={one} of="row" id={one} />)}</span>
    case 'url': return plain ? <>{String(value).replace(/^https?:\/\//, '')}</> : <a href={String(value)} target="_blank" rel="noreferrer">{String(value).replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}<ArrowUpRight aria-hidden="true" /></a>
    case 'email': return plain ? <>{String(value)}</> : <a href={`mailto:${String(value)}`}>{String(value)}</a>
    case 'phone': return plain ? <>{String(value)}</> : <a href={`tel:${String(value)}`}>{String(value)}</a>
    case 'file': return <span className="ws-tags">{list(value).map((one) => <span key={one} className="ws-mention"><FileText aria-hidden="true" />{box.one('file', one)?.name}</span>)}</span>
    default: return <span className="ws-plainly">{say(box, table, row, field)}</span>
  }
}

function LongWords({ field, value, rowId, onChange }: { field: Field; value: unknown; rowId?: string; onChange: (value: unknown) => void }) {
  const box = useBox(), t = useT(), raw = empty(value) ? '' : String(value)
  const { draft, status, change, flush, retry } = useSafeSave<string>({
    id: `${rowId ?? 'form'}/${field.id}`,
    value: raw,
    delay: 600,
    canSave: () => !box.still && (!rowId || !!box.one('row', rowId)),
    write: async (next) => {
      if (box.saving.state === 'waiting' && box.unsaved > 0) box.retry()
      else onChange(readAs(box, field, next))
      const saved = await box.settled()
      if (saved.state === 'waiting') throw new Away('No connection')
      if (saved.state === 'refused') throw new Error(saved.why)
    },
  })
  return (
    <>
      <span className="ws-name ws-long" data-words={draft || t.none}>
        <textarea rows={1} value={draft} placeholder={t.none} aria-label={field.name} onChange={(event) => change(event.target.value)} onBlur={() => { void flush() }} />
      </span>
      <SaveState status={status} onRetry={() => { void retry() }} />
    </>
  )
}
function Words({ field, value, rowId, onChange }: { field: Field; value: unknown; rowId?: string; onChange: (value: unknown) => void }) {
  const box = useBox(), t = useT(), [draft, setDraft] = useDraft((said) => onChange(readAs(box, field, said))), [at, setAt] = useState(false), figure = ['money', 'number'].includes(field.type), raw = empty(value) ? '' : String(value), shown = draft ?? (figure && raw && !at ? field.type === 'money' ? cash(box, num(value), field.currency) : formatNumber(num(value)) : raw), keep = ({ currentTarget: at }: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => { const said = draft !== null || typedIn(at, shown) !== null ? at.value : null; setDraft(null); setAt(false); if (said !== null) onChange(readAs(box, field, said)) }
  if (field.type === 'long') return <LongWords field={field} value={value} rowId={rowId} onChange={onChange} />
  return <input className="ws-in" type={field.type === 'email' ? 'email' : field.type === 'url' ? 'url' : field.type === 'phone' ? 'tel' : 'text'} inputMode={['number', 'money', 'percent'].includes(field.type) ? 'decimal' : undefined} value={shown} placeholder={t.none} aria-label={field.name} onFocus={(event) => { if (!figure) return; const input = event.currentTarget; flushSync(() => setAt(true)); input.select() }} onChange={(event) => setDraft(event.target.value)} onBlur={keep} onKeyDown={(event) => { if (event.key === 'Enter' && !event.nativeEvent.isComposing) event.currentTarget.blur(); else if (event.key === 'Escape') { setDraft(null) } }} />
}
/** The value as it is changed. `values` is a form's draft; without it the change goes straight to the row. */
export function Change({ table, row, field, none, make = true, onChange }: { /** Whether a word that is no choice yet can become one. */ make?: boolean;  table: Table; row: Row; field: Field; /** Said where there is nothing yet. */ none?: string; onChange?: (value: unknown) => void }) {
  const box = useBox(), t = useT(), value = field.type === 'number' ? read(box, table, row, field) : row.values[field.id], set = onChange ?? ((next: unknown) => setValue(box, row, field.id, next))
  const chosen = list(value), many = field.type === 'choices' || field.type === 'link', turn = (id: string) => set(many ? (chosen.includes(id) ? chosen.filter((one) => one !== id) : [...chosen, id]) : chosen.includes(id) ? undefined : id)
  const face = <button type="button" className="ws-field" aria-label={field.name}>{empty(value) ? <span className="ws-faint">{none ?? t.none}</span> : <Value table={table} row={row} field={field} plain />}</button>
  if (fixed(field)) return <span className="ws-field" title={field.type === 'sum' ? t.worked : undefined}><Value table={table} row={row} field={field} /></span>
  if (field.type === 'check') return <Switch checked={!!value} hideLabel label={field.name} onCheckedChange={(on: boolean) => set(on)} />
  if (field.type === 'rating') return <Stars value={num(value)} label={field.name} onChange={(next) => set(next || undefined)} />
  if (field.type === 'date') return <Pop label={field.name} className="ws-pop-day" trigger={face}>{(close) => <><DayPicker value={empty(value) ? undefined : new Date(dayAt(value))} weekStartsOn={1} showToday onChange={(day) => { const to = dayKey(day.getTime()); set(field.hour ? onDay(empty(value) ? hourKey(new Date().setMinutes(60, 0, 0)) : value, to) : to); if (!field.hour) close() }} />{field.hour && !empty(value) ? <label className="ws-pop-hour"><Clock aria-hidden="true" /><TimeBox className="ws-box" every={5} value={timeIn(value)} aria-label={t.hour} onChange={(event) => set(event.target.value ? `${String(value).slice(0, 10)}T${event.target.value}` : String(value).slice(0, 10))} /></label> : null}{empty(value) ? null : <button type="button" className="ws-quiet" onClick={() => { set(undefined); close() }}><X aria-hidden="true" />{t.take}</button>}</>}</Pop>
  if (field.type === 'choice' || field.type === 'choices') return <Pop label={field.name} trigger={face}>{(close) => <PickList label={field.name} find={(field.options?.length ?? 0) > 7 || true} items={(field.options ?? []).map((one) => ({ id: one.id, label: one.label, mark: <i className="ws-dot" data-tone={one.tone} /> }))} chosen={chosen} onPick={(id) => { turn(id); if (!many) close() }} onMake={!make ? undefined : (label) => { const choice = { id: newId(), label, tone: TONES[((field.options?.length ?? 0) % 5) + 1]! }; box.together(() => { box.patch('table', table.id, { fields: table.fields.map((one) => (one.id === field.id ? { ...one, options: [...(one.options ?? []), choice] } : one)) }); turn(choice.id) }); if (!many) close() }} />}</Pop>
  if (field.type === 'person') return <Pop label={field.name} trigger={face}>{(close) => <PickPerson label={field.name} chosen={chosen} onPick={(id) => { turn(id); close() }} />}</Pop>
  if (field.type === 'picture') return <Pop label={field.name} className="ws-pop-grounds" trigger={face}>{(close) => <PickGround value={list(value)[0] ?? ''} onPick={(cover) => { const [, ...further] = list(value); set(further.length ? [cover, ...further] : cover); close() }} />}</Pop>
  if (field.type === 'link') return <Pop label={field.name} trigger={face}>{() => <PickRow table={field.to ?? ''} label={field.name} chosen={chosen} onPick={turn} />}</Pop>
  if (field.type === 'file') return <span className="ws-tags">{chosen.map((one) => <button key={one} type="button" className="ws-mention" aria-label={`${t.take} ${box.one('file', one)?.name ?? ''}`} onClick={() => set(chosen.filter((other) => other !== one))}>{box.one('file', one)?.name}<X aria-hidden="true" /></button>)}<label className="ws-quiet"><Plus aria-hidden="true" />{t.add}<input type="file" multiple className="sr-only" onChange={(event) => { void Promise.allSettled([...(event.target.files ?? [])].map(async (file) => { const id = newId(); await box.source.keepFile?.(id, file); box.put('file', { id, name: file.name, folder: null, type: file.type, size: file.size, by: box.me, at: Date.now() }); return id })).then((all) => set([...chosen, ...all.flatMap((one) => (one.status === 'fulfilled' ? [one.value] : []))])) }} /></label></span>
  if (field.type === 'percent') return <span className="ws-percent ws-percent-in"><Bar value={num(value)} /><Words field={field} value={value} rowId={onChange ? undefined : row.id} onChange={set} /><small>%</small></span>
  return <Words field={field} value={value} rowId={onChange ? undefined : row.id} onChange={set} />
}
export function PickPerson({ label, chosen, onPick, only }: { label: string; chosen: string[]; onPick: (id: string) => void; /** Those to choose from, when it is not everybody. */ only?: (one: Person) => boolean }) { const people = useAll('person').filter((one) => (!one.left || chosen.includes(one.id)) && (!only || only(one))); return <PickList label={label} chosen={chosen} onPick={onPick} items={people.map((one) => ({ id: one.id, label: one.name, line: one.role, mark: <Who person={one} size={26} /> }))} /> }
export function PickRow({ table: id, label, chosen, onPick }: { table: string; label: string; chosen: string[]; onPick: (id: string) => void }) {
  const box = useBox(), rows = useAll('row').filter((one) => one.table === id && !one.bin), table = box.one('table', id), first = table?.fields[0]
  return <PickList label={label} chosen={chosen} onPick={onPick} items={rows.map((one) => ({ id: one.id, label: rowName(box, one.id) || '…' }))} onMake={table && first ? (name) => onPick(makeRow(box, table, { [first.id]: name }).id) : undefined} />
}
export const openHref = (box: Parameters<typeof hrefOf>[0], id: string) => hrefOf(box, { of: 'row', id })
