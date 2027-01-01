// origin: siso build. One name we answer for: who leads it, who knows it, when somebody must be there, how it speaks and what it never says. Whoever does not
// lead it reads the same page.
import { useState } from 'react'
import { ChevronDown, Plus, X } from 'lucide-react'
import { Button, Field, Input, Textarea, TimeBox } from '@siso-blocks/bos/ui'
import { Face } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { rowName } from '../base/links.ts'
import type { Desk, Person, Wire } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { PickList, Pop } from '../base/pop.tsx'
import { go } from '../base/words.ts'
import { digits, shown } from '../base/phones.ts'
import { peopleTables } from '../inbox/who.tsx'
import { works } from '../base/line.ts'
import { sayDay } from '../rota/say.ts'
import { leads } from './may.ts'
import { LINK, linkIn } from './whose.ts'
import { put, useT, type T } from './words.ts'
import { called } from '../base/called.ts'

const WIRES: Wire[] = ['whatsapp', 'messenger', 'instagram', 'email', 'web'], NAMES: Record<Wire, string> = { whatsapp: 'WhatsApp', messenger: 'Messenger', instagram: 'Instagram', email: 'Email', web: 'Web', pretend: 'Web' }
/** The fifth of January 2026 is a Monday. */
const dayName = (n: number, lang: 'en' | 'vi') => sayDay(`2026-01-${String(4 + n).padStart(2, '0')}`, { weekday: 'short' }, lang)
export function AccountPage({ id }: { id?: string }) {
  const box = useBox(), t = useT(), desk = useAll('desk').find((one) => one.id === id)
  return <Opened open={!!id} onClose={() => go('cover')} title={desk ? desk.name : t.a_gone} aside={desk && leads(box, box.me, desk) ? <Button size="sm" variant="secondary" onClick={() => box.patch('desk', desk.id, { off: desk.off ? undefined : true })}>{desk.off ? t.a_on : t.a_off}</Button> : null}>{desk ? <One key={desk.id} desk={desk} may={leads(box, box.me, desk)} /> : id ? <NotHere bare title={t.a_gone} onBack={() => go('cover')} backLabel={t.title} /> : null}</Opened>
}
function One({ desk, may }: { desk: Desk; may: boolean }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), people = usePeople(), tables = useAll('table'), [name, setName] = useState(desk.name), [voice, setVoice] = useState(desk.voice), [never, setNever] = useState(desk.never.join('\n')), [soon, setSoon] = useState(String(desk.hours.soon)), set = (part: Partial<Desk>) => box.patch('desk', desk.id, part), hours = (part: Partial<Desk['hours']>) => set({ hours: { ...desk.hours, ...part } }), lead = people.get(desk.lead), knows = desk.knows.map((id) => people.get(id)).filter((one) => !!one)
  const pick = (one: Person) => ({ id: one.id, label: one.name, line: one.role, mark: <Who person={one} size={28} /> }), picks = [...people.values()].filter((one) => works(one) && !one.agent).map(pick), helpers = [...people.values()].filter((one) => one.agent && !one.left && !one.off).map(pick), known = new Set(peopleTables(tables).map((one) => one.id)), about = desk.of ? (desk.of.of === 'person' ? people.get(desk.of.id)?.name : rowName(box, desk.of.id)) ?? '…' : t.a_ofNone
  return <fieldset className="cv-one" disabled={!may}>
    <Field label={t.a_name}>{(props) => <Input {...props} value={name} maxLength={60} autoFocus={desk.name === t.newAccount} onFocus={(event) => { if (desk.name === t.newAccount) event.target.select() }} onChange={(event) => setName(event.target.value)} onBlur={() => { if (name.trim() && name.trim() !== desk.name) set({ name: name.trim() }) }} />}</Field>
    <div className="cv-line"><b>{t.a_lead}</b><Pop label={t.a_lead} trigger={<button type="button" className="cv-who">{lead ? <Face name={lead.name} src={lead.photo} size={24} /> : null}<span>{lead?.name ?? t.pick}</span><ChevronDown aria-hidden="true" /></button>}>{(close) => <PickList label={t.a_lead} items={picks} chosen={[desk.lead]} onPick={(id) => { set({ lead: id }); close() }} />}</Pop></div>
    <div className="cv-line"><b>{t.a_knows}<small>{t.a_knowsLine}</small></b><span className="cv-chips">{knows.map((one) => <span key={one!.id}><Who person={one} size={24} />{called(one, box.one('house', 'house')?.lang)}{may ? <button type="button" aria-label={put(t.takeOff, { name: one!.name })} onClick={() => set({ knows: desk.knows.filter((id) => id !== one!.id) })}><X aria-hidden="true" /></button> : null}</span>)}{may ? <Pop label={t.a_add} trigger={<button type="button" className="ws-quiet"><Plus aria-hidden="true" />{t.a_add}</button>}><PickList label={t.a_add} items={[...picks, ...helpers]} chosen={desk.knows} onPick={(id) => set({ knows: desk.knows.includes(id) ? desk.knows.filter((one) => one !== id) : [...desk.knows, id] })} /></Pop> : null}</span></div>
    <div className="cv-line"><b>{t.a_days}</b><span className="cv-days">{[1, 2, 3, 4, 5, 6, 7].map((n) => <button key={n} type="button" aria-pressed={desk.hours.days.includes(n)} onClick={() => hours({ days: desk.hours.days.includes(n) ? desk.hours.days.filter((one) => one !== n) : [...desk.hours.days, n].sort() })}>{dayName(n, lang)}</button>)}</span></div>
    <div className="cv-line"><b>{t.a_hours}</b><span className="cv-times"><TimeBox aria-label={t.from} value={desk.hours.from} onChange={(event) => { if (event.target.value) hours({ from: event.target.value }) }} /><span aria-hidden="true">–</span><TimeBox aria-label={t.until} value={desk.hours.until} onChange={(event) => { if (event.target.value) hours({ until: event.target.value }) }} /></span></div>
    <div className="cv-line"><b>{t.a_soon}</b><span className="cv-times"><Input type="number" inputMode="numeric" min={1} max={1440} aria-label={t.a_soon} value={soon} onChange={(event) => { setSoon(event.target.value); const n = Number(event.target.value); if (Number.isInteger(n) && n > 0) hours({ soon: n }) }} /><span>{t.a_min}</span></span></div>
    <Field label={t.a_voice}>{(props) => <Textarea {...props} rows={3} value={voice} placeholder={t.a_voiceHint} onChange={(event) => setVoice(event.target.value)} onBlur={() => { if (voice.trim() !== desk.voice) set({ voice: voice.trim() }) }} />}</Field>
    <Field label={t.a_never}>{(props) => <Textarea {...props} rows={3} value={never} placeholder={t.a_neverHint} onChange={(event) => setNever(event.target.value)} onBlur={() => set({ never: [...new Set(never.split('\n').map((one) => one.trim()).filter(Boolean))] })} />}</Field>
    <div className="cv-line"><b>{t.a_wires}</b><span className="cv-days">{WIRES.map((one) => <button key={one} type="button" aria-pressed={desk.channels.includes(one)} onClick={() => set({ channels: desk.channels.includes(one) ? desk.channels.filter((each) => each !== one) : [...desk.channels, one] })}>{NAMES[one]}</button>)}</span></div>
    <Ways desk={desk} t={t} set={set} />
    <div className="cv-line"><b>{t.a_of}</b><Pop label={t.a_of} trigger={<button type="button" className="cv-who"><span>{about}</span><ChevronDown aria-hidden="true" /></button>}>{(close) => <PickList label={t.a_of} items={[{ id: '', label: t.a_ofNone }, ...box.all('row').filter((one) => known.has(one.table) && !one.bin).map((one) => ({ id: `row/${one.id}`, label: rowName(box, one.id), line: tables.find((each) => each.id === one.table)?.name })), ...picks.map((one) => ({ ...one, id: `person/${one.id}` }))]} onPick={(id) => { const [of, ...rest] = id.split('/'); set({ of: id ? { of: of as 'row' | 'person', id: rest.join('/') } : undefined }); close() }} />}</Pop></div>
  </fieldset>
}
/** What brings somebody here without a lead sorting them: a link, a number, a word. Nothing wrong is kept, and it says why. */
function Ways({ desk, t, set }: { desk: Desk; t: T; set: (part: Partial<Desk>) => void }) {
  const box = useBox(), [link, setLink] = useState(desk.link ?? ''), [number, setNumber] = useState(shown(desk.number)), [words, setWords] = useState((desk.words ?? []).join('\n')), plain = link.trim().toLowerCase(), line = digits(number)
  const badLink = !!plain && (!LINK.test(plain) || box.all('desk').some((one) => one.id !== desk.id && (one.link === plain || one.id.toLowerCase() === plain))), badNumber = !!number.trim() && (line.length < 8 || line.length > 15)
  return <section className="cv-ways"><h3>{t.a_way}</h3>
    {desk.channels.includes('web') ? <Field label={t.a_link} {...(badLink ? { error: t.a_linkBad } : {})} help={put(t.a_linkHint, { link: plain || linkIn(desk.name) || '…', name: desk.name })}>{(props) => <Input {...props} value={link} maxLength={40} placeholder={linkIn(desk.name)} autoCapitalize="none" spellCheck={false} onChange={(event) => setLink(event.target.value)} onBlur={() => { if (!badLink && plain !== (desk.link ?? '')) set({ link: plain || undefined }) }} />}</Field> : null}
    {desk.channels.includes('whatsapp') ? <Field label={t.a_number} {...(badNumber ? { error: t.a_numberBad } : {})}>{(props) => <Input {...props} type="tel" inputMode="tel" value={number} maxLength={24} placeholder="+1-555-0123" onChange={(event) => setNumber(event.target.value)} onBlur={() => { if (!badNumber && line !== (desk.number ?? '')) set({ number: line || undefined }) }} />}</Field> : null}
    <Field label={t.a_words}>{(props) => <Textarea {...props} rows={2} value={words} placeholder={t.a_wordsHint} onChange={(event) => setWords(event.target.value)} onBlur={() => { const some = [...new Set(words.split('\n').map((one) => one.trim().slice(0, 40)).filter(Boolean))].slice(0, 20); set({ words: some.length ? some : undefined }) }} />}</Field>
  </section>
}
