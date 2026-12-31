// origin: siso build. Who comes on a day, and the word they get before it. The message stands once, for everybody; whoever it may not go to by
// itself is one press away: our own WhatsApp opens with the words in it.
import { useMemo, useRef, useState } from 'react'
import { ArrowLeft, Check, CheckCheck, ChevronLeft, ChevronRight, Mail, MessageCircle, MessageSquareText, PencilLine, Phone, RotateCcw, Send } from 'lucide-react'
import { Button, Select, Switch, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { nameOf, rowName } from '../base/links.ts'
import { newId, type Act, type Rule, type Table } from '../base/model.ts'
import { Do } from '../base/do.tsx'
import { clock, count, go, to, when, words } from '../base/words.ts'
import { dialOf, digits, shown } from '../base/phones.ts'
import { blanksOf, fillBlanks, goesOut } from '../inbox/threads.ts'
import { isOwner } from '../base/line.ts'
import { fill } from '../rules/run.ts'
import { dayAt, dayKey, momentAt, timeIn } from '../fields/values.ts'
import { daysOn } from '../time/hours.ts'
import { dateOf } from './left.ts'
import { USUAL, blanksFor, blanksOut, factsFor, notTold, pathFor, reachOf, reminderOf, sendWord, tellByHand, wants, waysTo, wordsOn, type Path, type Stand, type Word } from './remind.ts'
import { afterwards, handOn, putIn } from './hands.ts'
import './remind.css'

const useT = words(
  { today: 'Today', tomorrow: 'Tomorrow', back: 'Back to', before: 'The day before', after: 'The day after', edit: 'Change the words', done: 'Done', put: 'Put in', who: 'Who', when: 'When', house: 'House', self: 'By itself, {n} before, at 8:00', selfOff: 'Send it by itself, {n} before', oneDay: 'the day', days: 'days', goes: 'WhatsApp lets it go by itself to whoever wrote in the last 24 hours, or in words it has agreed to. Everybody else waits here for one press.', goesReady: 'Goes to everybody with a number, as a message WhatsApp has agreed to.', pick: 'Agreed message', none: 'None', settings: 'Ready messages', hears: 'to', whatsapp: 'WhatsApp', sms: 'Text message', mail: 'Email', send: 'Send', all: 'Send to', told: 'told', of: 'of', empty: 'Nobody comes on this day', next: 'Who comes next', noNumber: 'No number', add: 'Add it', nobody: 'Nobody is linked', open: 'Open', stop: 'Asked not to be written to', ring: 'Ring', undo: 'It was not sent', sending: 'On its way', sent: 'Sent', delivered: 'Arrived', read: 'Read', hand: 'Sent', failed: 'Did not arrive', was: 'Was told', by: 'by', blank: 'Blank', gone: 'message gone out|messages gone out' },
  { today: 'Hôm nay', tomorrow: 'Ngày mai', back: 'Về', before: 'Hôm trước', after: 'Hôm sau', edit: 'Sửa lời nhắn', done: 'Xong', put: 'Chèn', who: 'Ai', when: 'Lúc', house: 'Nhà', self: 'Tự gửi trước {n}, lúc 8:00', selfOff: 'Tự gửi trước {n}', oneDay: 'một ngày', days: 'ngày', goes: 'WhatsApp chỉ cho tự gửi tới người vừa nhắn trong 24 giờ qua, hoặc bằng tin đã được duyệt. Những người khác chờ bạn bấm một lần ở đây.', goesReady: 'Gửi cho mọi người có số, bằng tin WhatsApp đã duyệt.', pick: 'Tin đã duyệt', none: 'Chưa có', settings: 'Tin đã duyệt', hears: 'gửi', whatsapp: 'WhatsApp', sms: 'Tin nhắn SMS', mail: 'Email', send: 'Gửi', all: 'Gửi cho', told: 'đã biết', of: 'trên', empty: 'Hôm này không có ai đến', next: 'Người đến kế tiếp', noNumber: 'Chưa có số', add: 'Thêm số', nobody: 'Chưa gắn với ai', open: 'Mở', stop: 'Đã xin đừng nhắn tin', ring: 'Gọi', undo: 'Thật ra chưa gửi', sending: 'Đang gửi', sent: 'Đã gửi', delivered: 'Đã đến', read: 'Đã đọc', hand: 'Đã gửi', failed: 'Không đến được', was: 'Đã được báo', by: 'bởi', blank: 'Ô trống', gone: 'tin nhắn đã gửi' },
)
type WriteAct = Extract<Act, { do: 'write' }>
const writeOf = (rule: Rule | undefined) => rule?.then.find((one): one is WriteAct => one.do === 'write')

/** `#/tables/<table>/remind/<day>`, or one row and the rule that could not write about it. */
export default function Remind({ table, path: [at = '', ruleId] }: { table: Table; path: string[] }) {
  const box = useBox(), t = useT(), house = useHouse(), me = useMe(), { toast } = useToast(), lang = house.lang, now = Date.now(), list = useRef<HTMLOListElement>(null)
  const rows = useAll('row'), rules = useAll('rule'), turns = useAll('turn'), threads = useAll('thread'), sayings = useAll('saying').filter((one) => goesOut(one) && blanksOf(one.words).length <= 6)
  const single = box.one('row', at), day = single ? '' : /^\d{4}-\d{2}-\d{2}$/.test(at) ? at : dayKey(daysOn(now, 1))
  const rule = ruleId ? box.one('rule', ruleId) : reminderOf(box, table.id), act = writeOf(rule), field = dateOf(table, rule) ?? table.fields.find((one) => one.type === 'date'), days = rule?.when.is === 'day' ? rule.when.days : -1
  const [mine, setMine] = useState<string>(), [writing, setWriting] = useState(false), [held, setHeld] = useState<string>()
  const said = mine ?? act?.words ?? USUAL[lang], ready = act?.ready && box.one('saying', act.ready.id) ? act.ready : undefined, owner = isOwner(me)
  const all = useMemo((): Word[] => {
    if (!single) return field ? wordsOn(box, table, field, day, days) : []
    const value = field ? String(single.values[field.id] ?? '') : '', ran = Math.max(0, ...box.all('ran').filter((one) => one.rule === ruleId && one.on?.id === single.id).map((one) => one.at))
    return reachOf(box, single, waysTo(box, table)).map((who) => { const told = single.told?.[who.id]; return { key: who.id, who, rows: [single], values: [value], at: momentAt(value) || 0, stand: !told || told.at < ran ? 'no' : told.turn ? box.one('turn', told.turn)?.state ?? 'sent' : 'hand' } })
  }, [box, table, field, day, days, single, ruleId, rows, rules, turns, threads])
  const wayOf = (one: Word): Path => pathFor(box, one.who, ready?.id), open = all.filter((one) => one.who && wants(one.stand)), left = open.filter((one) => !['none', 'stop'].includes(wayOf(one))), direct = left.filter((one) => ['talk', 'ready'].includes(wayOf(one))), told = all.filter((one) => !wants(one.stand)).length
  const shows = all.find((one) => one.key === held) ?? left[0] ?? all.find((one) => one.who) ?? all[0]
  const textFor = (one: Word, text: string, tongue = lang, dated = false) => fill(box, text, { row: one.rows[0]!, facts: factsFor(box, tongue, one.who, one.values.filter(Boolean), Date.now(), dated) }), saying = ready && box.one('saying', ready.id)
  const out = (one: Word) => ({ words: textFor(one, said), ...(ready && saying ? { ready: { id: ready.id, blanks: blanksOut(saying, ready.blanks, (blank, tongue, dated) => textFor(one, blank, tongue, dated)) } } : {}) })
  const asReady = shows && ready && wayOf(shows) === 'ready' ? box.one('saying', ready.id) : undefined

  /** The words and the switch live in the rule of this table; only an owner writes rules, anybody else changes the words for now. */
  const keep = (part: Partial<Pick<WriteAct, 'words' | 'ready'>>, on = rule?.on ?? false) => {
    if (part.words !== undefined) setMine(owner ? undefined : part.words)
    if (!owner || (!rule && !on && part.words === USUAL[lang])) return
    if (rule && act) box.patch('rule', rule.id, { then: rule.then.map((one) => (one.id === act.id ? { ...act, ...part } : one)), on, at: Date.now(), ...(on && !rule.on ? { since: Date.now() } : {}) })
    else if (field) box.put('rule', { id: newId(), on, when: { is: 'day', table: table.id, field: field.id, days: -1 }, tests: [], then: [{ id: newId(), do: 'write', words: said, ...part }], by: box.me, at: Date.now(), since: Date.now() })
  }
  const send = (some: Word[]) => { let n = 0; box.together(() => { for (const one of some) if (['talk', 'ready'].includes(sendWord(box, one, out(one)))) n += 1 }); if (n) toast({ title: count(n, t.gone), type: 'success' }) }
  // The next one who has to be written to has the hand on them already.
  const byHand = (one: Word) => { const next = left[left.indexOf(one) + 1]; afterwards(() => { tellByHand(box, one); setHeld(next?.key); handOn(list.current, next?.key) }) }
  const date = single ? 0 : dayAt(day), off = Math.round((date - dayAt(dayKey(now))) / 86_400_000), long = (weekday: boolean) => new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { ...(weekday ? { weekday: 'long' } : {}), day: 'numeric', month: 'long' }).format(date)
  const title = single ? rowName(box, single.id) : off === 0 ? t.today : off === 1 ? t.tomorrow : new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { weekday: 'long' }).format(date), under = single ? table.name : long(off === 0 || off === 1)
  const coming = useMemo(() => (all.length || !field ? '' : rows.flatMap((one) => { const value = String(one.values[field.id] ?? '').slice(0, 10); return one.table === table.id && !one.bin && value > day ? [value] : [] }).sort()[0] ?? ''), [all.length, field, rows, table.id, day])
  const view = table.views.find((one) => one.kind === 'diary') ?? table.views[0], move = (n: number) => { setHeld(undefined); go('tables', table.id, 'remind', dayKey(daysOn(date, n))) }
  return (
    <div className="ws-nudge" data-over={all.length && !left.length && told ? '' : undefined}>
      <section className="ws-nudge-word">
        <a className="ws-nudge-back" href={single ? to('tables', table.id, 'row', single.id) : to('tables', table.id, view?.id)}><ArrowLeft aria-hidden="true" />{single ? title : table.name}</a>
        <header><h1>{title}</h1><p>{under}{single ? null : <span><button type="button" aria-label={t.before} title={t.before} disabled={off <= 0} onClick={() => move(-1)}><ChevronLeft aria-hidden="true" /></button><button type="button" aria-label={t.after} title={t.after} onClick={() => move(1)}><ChevronRight aria-hidden="true" /></button></span>}</p></header>
        <div className="ws-nudge-say">
          {writing ? <Edit t={t} said={said} table={table} onKeep={(next) => { setWriting(false); if (next.trim() && next !== said) keep({ words: next.trim() }) }} />
            : <button type="button" className="ws-nudge-bubble" aria-label={t.edit} disabled={!!asReady} onClick={() => setWriting(true)}>
              {shows?.who ? <small key={shows.key}>{t.hears} {shows.who.name}</small> : null}
              <span key={`${shows?.key}.words`}>{asReady ? fillBlanks(asReady.words, out(shows!).ready!.blanks) : <Marked text={said} one={shows} fillOne={(each, part) => textFor(each, part)} t={t} />}</span>
              {asReady ? null : <i><PencilLine aria-hidden="true" />{t.edit}</i>}
            </button>}
        </div>
      </section>
      <section className="ws-nudge-who">
        {all.length ? <header><p><b>{told}</b> {t.of} {all.length} {t.told}</p><span aria-hidden="true">{all.map((one) => <i key={one.key} data-told={wants(one.stand) ? undefined : ''} />)}</span>{left.length && direct.length ? <Do icon={<Send aria-hidden="true" />} label={`${t.all} ${direct.length}`} onClick={() => send(direct)} /> : null}</header> : null}
        {all.length ? <ol ref={list}>{all.map((one) => <Person key={one.key} one={one} way={wayOf(one)} held={shows?.key === one.key} single={!!single} t={t} table={table} text={() => out(one).words} onHold={() => setHeld(one.key)} onSend={() => send([one])} onHand={() => byHand(one)} onNot={() => { notTold(box, one); setHeld(one.key) }} />)}</ol>
          : <div className="ws-nudge-none"><h2>{t.empty}</h2>{coming ? <Button render={<a href={to('tables', table.id, 'remind', coming)} />} nativeButton={false}>{t.next}: {when(dayAt(coming))}</Button> : null}</div>}
      </section>
      {single || !field || (!owner && !rule?.on) ? null : <footer className="ws-nudge-rule">
        <Switch checked={!!rule?.on} disabled={!owner} onCheckedChange={(on: boolean) => keep({}, on)} label={(rule?.on ? t.self : t.selfOff).replace('{n}', days === -1 ? t.oneDay : `${-days} ${t.days}`)} />
        <p>{ready ? t.goesReady : t.goes}</p>
        {owner && sayings.length ? <label className="ws-nudge-ready">{t.pick}<Select value={ready?.id ?? ''} onChange={(event) => { const one = box.one('saying', event.target.value); keep({ ready: one ? { id: one.id, blanks: blanksFor(one, lang === 'vi') } : undefined }) }}><option value="">{t.none}</option>{sayings.map((one) => <option key={one.id} value={one.id}>{one.name}</option>)}</Select></label> : owner && box.source.wires ? <a href={to('inbox', 'settings')}>{t.settings}</a> : null}
        {owner && ready ? <div className="ws-nudge-blanks">{ready.blanks.map((blank, n) => <label key={n}><span>{`{{${blanksOf(box.one('saying', ready.id)!.words)[n] ?? n + 1}}}`}</span><Select aria-label={`${t.blank} ${n + 1}`} value={blank} onChange={(event) => keep({ ready: { ...ready, blanks: ready.blanks.map((one, at) => (at === n ? event.target.value : one)) } })}>{[['', '…'], ...tokens(t, table)].map(([value, name]) => <option key={value} value={value}>{name}</option>)}</Select></label>)}</div> : null}
      </footer>}
    </div>
  )
}

const tokens = (t: ReturnType<typeof useT>, table: Table): [string, string][] => [...([t.who, t.when, t.house].map((one) => [`{${one}}`, one] as [string, string])), ...table.fields.filter((one) => !['picture', 'file', 'long', 'person', 'live', 'check'].includes(one.type)).map((one) => [`{${one.name}}`, one.name] as [string, string])]
/** The words as this one will read them; what is different for each of them stands out. */
function Marked({ text, one, fillOne, t }: { text: string; one?: Word; fillOne: (one: Word, text: string) => string; t: ReturnType<typeof useT> }) {
  return <>{text.split(/(\{[^{}]+\})/).map((part, n) => (/^\{.+\}$/.test(part) ? <b key={n}>{(one && fillOne(one, part)) || (one ? '…' : part.slice(1, -1) || t.who)}</b> : part))}</>
}
function Edit({ t, said, table, onKeep }: { t: ReturnType<typeof useT>; said: string; table: Table; onKeep: (next: string) => void }) {
  const [text, setText] = useState(said), box = useRef<HTMLTextAreaElement>(null)
  return (
    <form className="ws-nudge-bubble" onSubmit={(event) => { event.preventDefault(); onKeep(text) }}>
      <textarea ref={box} autoFocus value={text} aria-label={t.edit} maxLength={1000} onFocus={(event) => event.target.setSelectionRange(text.length, text.length)} onChange={(event) => setText(event.target.value)} onKeyDown={(event) => { if (event.key === 'Escape') onKeep(said); else if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) onKeep(text) }} />
      <div role="group" aria-label={t.put}>{tokens(t, table).slice(0, 8).map(([token, name]) => <button key={token} type="button" onClick={() => putIn(box.current!, token, setText)}>{name}</button>)}</div>
      <button type="submit" data-done="">{t.done}</button>
    </form>
  )
}

function Person({ one, way, held, single, t, table, text, onHold, onSend, onHand, onNot }: { one: Word; way: Path; held: boolean; single: boolean; t: ReturnType<typeof useT>; table: Table; text: () => string; onHold: () => void; onSend: () => void; onHand: () => void; onNot: () => void }) {
  const box = useBox(), people = usePeople(), { who, stand } = one, row = one.rows[0]!, told = who && row.told?.[who.id], times = one.values.map(timeIn).filter(Boolean), what = one.rows.map((each) => rowName(box, each.id)).filter((name) => name && name !== (who?.name ?? rowName(box, row.id)))
  const name = who?.name || rowName(box, row.id), door = to('tables', table.id, 'row', row.id), needs = wants(stand), body = encodeURIComponent(needs && who ? text() : '')
  return (
    <li data-key={one.key} data-held={held ? '' : undefined} data-stand={needs ? undefined : stand} onMouseEnter={onHold} onFocus={onHold}>
      {single ? null : <time>{times.length ? clock(one.at) : ''}{times.length > 1 ? <small>+{times.length - 1}</small> : null}</time>}
      <a href={door}><b>{name}</b><small>{[...what, stand === 'moved' && told?.for ? `${t.was} ${timeIn(told.for) && told.for.slice(0, 10) === one.values[0]!.slice(0, 10) ? clock(momentAt(told.for)) : when(dayAt(told.for))}` : '', stand === 'failed' ? t.failed : ''].filter(Boolean).join(' · ')}</small></a>
      {!needs ? <p><Mark of={stand} /><span>{t[stand as Exclude<Stand, 'no' | 'moved'>]}<small>{told ? `${when(told.at)}${told.by === box.me || people.get(told.by)?.agent ? '' : ` ${t.by} ${nameOf(box)('person', told.by)}`}` : ''}</small></span>{stand === 'hand' ? <button type="button" aria-label={`${t.undo}: ${name}`} title={t.undo} onClick={onNot}><RotateCcw aria-hidden="true" /></button> : null}</p>
        : !who ? <p data-quiet="">{t.nobody}<a href={door}>{t.open}</a></p>
        : way === 'stop' ? <p data-quiet="">{t.stop}{who.phone ? <a href={`tel:${dialOf(who.phone)}`}>{t.ring}</a> : null}</p>
        : way === 'none' ? <p data-quiet="">{t.noNumber}<a href={to('tables', box.one('row', who.id)?.table, 'row', who.id)}>{t.add}</a></p>
        : way === 'talk' || way === 'ready' ? <span className="ws-nudge-go"><button type="button" data-go="" onClick={onSend}><Send aria-hidden="true" />{t.send}</button></span>
        : <span className="ws-nudge-go">
          {who.phone ? <a data-side="" href={`sms:${dialOf(who.phone)}?&body=${body}`} aria-label={`${t.sms}: ${name}`} title={t.sms} onClick={onHand}><MessageSquareText aria-hidden="true" /></a> : null}
          {who.number ? <a data-go="" href={`https://wa.me/${digits(who.number)}?text=${body}`} target="_blank" rel="noreferrer" title={shown(who.number)} onClick={onHand}><MessageCircle aria-hidden="true" />{t.whatsapp}</a>
            : who.phone ? <a data-go="" href={`tel:${dialOf(who.phone)}`} title={who.phone} onClick={onHand}><Phone aria-hidden="true" />{t.ring}</a>
            : <a data-go="" href={`mailto:${who.email}?subject=${encodeURIComponent(box.one('house', 'house')?.name ?? '')}&body=${body}`} title={who.email} onClick={onHand}><Mail aria-hidden="true" />{t.mail}</a>}
        </span>}
    </li>
  )
}
const Mark = ({ of }: { of: Stand }) => (of === 'read' || of === 'delivered' ? <CheckCheck aria-hidden="true" data-read={of === 'read' ? '' : undefined} /> : <Check aria-hidden="true" />)
