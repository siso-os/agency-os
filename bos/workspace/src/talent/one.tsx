// origin: siso build. One of the roster: the days ahead, what their work brought and whose part is whose, papers with their end, pieces with their rights,
// and the notes only staff read.
import { useState, type ReactNode } from 'react'
import { ArrowUpRight, CalendarPlus, Check, FileText, Plus } from 'lucide-react'
import { Switch, useToast } from '@siso-blocks/bos/ui'
import { MoreMenu } from '@siso-blocks/bos/desk'
import { useNow } from '@siso-blocks/bos'
import { Award } from '../base/art.tsx'
import { useAll, useBox, useHouse, useOne } from '../base/box.ts'
import { Faces } from '../base/parts.tsx'
import { Do, DoFiles } from '../base/do.tsx'
import { newId, type Talent, type TalentPaper, type TalentWork } from '../base/model.ts'
import { NotHere } from '../base/nothing.tsx'
import { Opened } from '../base/opened.tsx'
import { go, to } from '../base/words.ts'
import { useKept } from '../files/use-kept.ts'
import { InviteLink } from '../people/invite.tsx'
import { dayAfter } from '../base/clock.ts'
import { seeAs } from '../roles/as.ts'
import { giveLogin, mayGiveLogin, money, notFree, putUp, splitAs, todayIn } from './acts.ts'
import { Book } from './book.tsx'
import { keeps, matterOf, standOf, weekdayOf } from './dates.ts'
import { Holding } from './holding.tsx'
import { Act, Day, Line, parted, Pick, Portrait, Split, STAND, Tag, useMatter, Words } from './parts.tsx'
import { dayWords, isWords, monthWords, put, spanWords, stateWords, sum, useT } from './say.ts'
import { earnedIn, isMade, isOf, isSent, readBps, sayBps, splitFrom, splitOn, sumsOf } from './shares.ts'
import { Strip } from './strip.tsx'
import { loginOf } from './who.ts'

type Doing = 'hold' | 'about' | 'split' | 'paper' | 'work' | 'note' | 'login' | null
const Sec = ({ title, line, act, children }: { title: string; line?: string; act?: ReactNode; children: ReactNode }) => <section className="tal-sec"><header><h2>{title}{line ? <small>{line}</small> : null}</h2>{act}</header>{children}</section>
const Add = ({ label, onClick }: { label: string; onClick: () => void }) => <button type="button" className="ws-quiet" onClick={onClick}><Plus aria-hidden="true" /><span>{label}</span></button>
export function OpenFile({ id, children }: { id: string; children: ReactNode }) { const file = useOne('file', id), url = useKept(file) ?? file?.url; return url ? <a className="ws-quiet" href={url} target="_blank" rel="noreferrer">{children}</a> : null }

export function One({ id }: { id: string }) {
  const t = useT(), box = useBox(), { lang } = useHouse(), { toast } = useToast(), one = useOne('talent', id), all = useAll('booking'), people = useAll('person'), said = useAll('tstatement'), now = useNow(60_000), today = todayIn(box, now), [doing, setDoing] = useState<Doing>(null), [just, setJust] = useState(false), matter = useMatter(lang)
  useAll('bill')
  if (!one) return <Opened open title={t.title} onClose={() => go('talent')}><NotHere bare title={t.gone} onBack={() => go('talent')} backLabel={t.title} /></Opened>
  const own = all.filter((each) => each.talent === id), ahead = own.filter((each) => keeps(each, now) && each.until >= today).sort((a, z) => (a.from < z.from ? -1 : 1)), rich = money(box, one), login = loginOf(box, id), keeper = people.find((each) => each.id === one.keeper), now1 = splitOn(one.splits, today), close = () => setDoing(null), is = matter(matterOf(one, all, now, today)), monday = dayAfter(today, 1 - weekdayOf(today))
  const state = (next: Talent['state']) => { box.patch('talent', id, { state: next }); if (next === 'working' && one.state !== 'resting') setJust(true); toast({ type: 'success', title: next === 'working' ? put(t.signedNow, one.stage) : `${one.stage}: ${stateWords(next, lang)}`, action: { label: t.undo, onClick: () => { box.undo(); setJust(false) } } }) }
  const picture = (files: FileList | null) => { if (files?.[0]) void putUp(box, [files[0]], (_n, wrong) => { if (wrong) toast({ type: 'error', title: wrong }) }).then(([kept]) => { if (kept) box.patch('talent', id, { photo: `kept:${kept.id}` }) }) }
  const more = [{ id: 'about', label: t.edit, onSelect: () => setDoing('about') }, ...(one.state !== 'working' ? [{ id: 'working', label: t.works1, onSelect: () => state('working') }] : [{ id: 'resting', label: t.rests, onSelect: () => state('resting') }]), ...(login ? [{ id: 'as', label: t.seeAs, onSelect: () => void seeAs(box, { person: login.id }) }] : mayGiveLogin(box) ? [{ id: 'login', label: t.login, onSelect: () => setDoing('login') }] : []), ...(one.state !== 'left' ? [{ id: 'left', label: t.leaves, onSelect: () => state('left') }] : [])]
  const papers = [...one.papers].sort((a, z) => Number(!!a.signed) - Number(!!z.signed) || (a.until ?? '9') .localeCompare(z.until ?? '9')), sent = said.filter((each) => each.talent === id && isSent(each)).sort((a, z) => (a.month > z.month ? -1 : 1))
  return (
    <Opened open wide title={one.stage} description={one.craft.join(', ') || undefined} onClose={() => go('talent')} aside={<><MoreMenu label={t.more} items={more} /><Do icon={one.state === 'asked' ? <Check aria-hidden="true" /> : <CalendarPlus aria-hidden="true" />} label={one.state === 'asked' ? stateWords('starting', lang) : t.holdDays} onClick={() => (one.state === 'asked' ? state('starting') : setDoing('hold'))} /></>}>
      <article className="tal-one">
        <header className="tal-one-head"><label className="tal-one-pic" title={t.changePhoto}><Portrait one={one} soon /><input type="file" accept="image/*" className="sr-only" aria-label={t.changePhoto} onChange={(event) => { picture(event.target.files); event.target.value = '' }} /></label>
          <div><b data-tone={is.tone}>{is.words}</b><p><span>{stateWords(one.state, lang)}</span>{keeper ? <span className="tal-keeper"><Faces ids={[keeper.id]} size={20} names /></span> : null}{one.home ? <span>{one.home}</span> : null}</p></div>
          {just ? <Award name="talent-signed" size={84} /> : null}</header>
        <div className="tal-cols"><div>
          <Sec title={t.ahead}><Strip one={one} bookings={all} from={monday} days={28} today={today} now={now} onDay={(day, dayNow, booking) => (booking ? go('talent', 'dates', booking.id) : notFree(box, one, day, dayNow !== 'off'))} />
            {ahead.length ? <ul className="tal-rows">{ahead.map((each) => { const stand = standOf(each, all, now, today); return <li key={each.id}><a href={to('talent', 'dates', each.id)}><time>{spanWords(each, lang)}</time><span><b>{each.title || each.client}</b><small>{[each.title ? each.client : '', each.place].filter(Boolean).join(' · ')}</small></span><Tag tone={STAND[stand]}>{stand === 'later' ? put(t.later, 2) : t[stand]}</Tag></a></li> })}</ul> : <p className="tal-help">{t.noAhead}</p>}</Sec>
          {rich ? <Money one={one} today={today} sent={sent} onSplit={() => setDoing('split')} now={now1?.bps} /> : null}
          <Book one={one} />
          <Sec title={t.papers} act={<Add label={t.paper} onClick={() => setDoing('paper')} />}>{papers.length ? <ul className="tal-rows">{papers.map((paper) => <Paper key={paper.id} paper={paper} today={today} />)}</ul> : <p className="tal-help">{t.noPapers}</p>}</Sec>
          <Sec title={t.works} act={<Add label={t.work} onClick={() => setDoing('work')} />}>{one.works?.length ? <ul className="tal-rows">{one.works.map((work) => <li key={work.id}><div><span><b>{work.title}</b><small>{work.rights}</small></span><small data-wrong={work.until && work.until < today ? '' : undefined}>{work.until ? (work.until < today ? t.rightsOver : put(t.keepsTo, dayWords(work.until, lang, { day: 'numeric', month: 'short', year: 'numeric' }))) : t.always}</small>{work.file ? <OpenFile id={work.file}>{t.openFile}</OpenFile> : null}</div></li>)}</ul> : <p className="tal-help">{t.noWorks}</p>}</Sec>
        </div><aside>
          <Sec title={t.about}><dl className="tal-facts">{([[t.real, one.real], [t.languages, one.languages.join(', ')], [t.skills, one.skills.join(', ')], ...(one.fields ?? []).map((each) => [each.name, each.value]), [t.wont, one.wont?.join(', ')]] as [string, string | undefined][]).filter(([, value]) => value).map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}{one.links?.length ? <div><dt>{t.links}</dt><dd>{one.links.map((link) => <a key={link.url} href={/^https?:/.test(link.url) ? link.url : undefined} target="_blank" rel="noreferrer">{link.label}</a>)}</dd></div> : null}{login ? <div><dt>{t.hasLogin}</dt><dd className="tal-login"><span>{login.email}</span><InviteLink person={login} /></dd></div> : null}</dl></Sec>
          <Sec title={t.notes} line={t.notesHelp} act={<Add label={t.addNote} onClick={() => setDoing('note')} />}>{one.notes?.length ? <ul className="tal-notes">{[...one.notes].reverse().map((note) => { const by = people.find((each) => each.id === note.by); return <li key={note.id}><p>{note.words}</p><small>{by?.name}, {dayWords(new Date(note.at).toISOString().slice(0, 10), lang, { day: 'numeric', month: 'short' })}</small></li> })}</ul> : <p className="tal-help">{t.noNotes}</p>}</Sec>
        </aside></div>
      </article>
      {doing === 'hold' ? <Holding talent={id} onDone={(made) => { close(); if (made) go('talent', 'dates', made.id) }} /> : doing === 'about' ? <About one={one} onDone={close} /> : doing === 'split' ? <NewSplit one={one} today={today} onDone={close} /> : doing === 'paper' ? <NewPaper one={one} onDone={close} /> : doing === 'work' ? <NewWork one={one} onDone={close} /> : doing === 'note' ? <NewNote one={one} onDone={close} /> : doing === 'login' ? <Login one={one} onDone={close} /> : null}
    </Opened>
  )
}
function Paper({ paper, today }: { paper: TalentPaper; today: string }) {
  const t = useT(), { lang } = useHouse(), soon = paper.until && paper.until <= dayAfter(today, 30), over = paper.until && paper.until < today, short = { day: 'numeric', month: 'short', year: 'numeric' } as const
  return <li><div><span className="tal-mark"><FileText aria-hidden="true" /></span><span><b>{paper.title}</b><small>{paper.signed ? put(t.signedBy, paper.signed.name, { day: dayWords(new Date(paper.signed.at).toISOString().slice(0, 10), lang, short) }) : paper.until ? put(over ? t.ran : t.keepsTo, over ? paper.title : dayWords(paper.until, lang, short)) : t.always}</small></span>{paper.signs && !paper.signed ? <Tag tone="warn">{t.waitsSign}</Tag> : soon ? <Tag tone={over ? 'crit' : 'warn'}>{t.runsOut} {dayWords(paper.until!, lang, { day: 'numeric', month: 'short' })}</Tag> : null}{paper.file ? <OpenFile id={paper.file}>{t.openFile}</OpenFile> : null}</div></li>
}
function Money({ one, today, sent, onSplit, now }: { one: Talent; today: string; sent: ReturnType<typeof useAll<'tstatement'>>; onSplit: () => void; now?: number }) {
  const t = useT(), box = useBox(), { lang } = useHouse(), all = useAll('booking'), sums = earnedIn(one, all, `${Number(today.slice(0, 4)) - 1}${today.slice(4)}`, dayAfter(today, -1)), bill = (id?: string) => box.one('bill', id), own = all.filter((each) => each.talent === one.id && isMade(each, bill)), owes = (currency: string, paid: boolean) => own.filter((each) => each.currency === currency && (bill(each.toTalent)?.state === 'paid') === paid && each.pays !== 'talent').reduce((n, each) => n + (bill(each.toTalent)?.lines.reduce((of, line) => of + line.price * line.count, 0) ?? 0), 0)
  return (
    <Sec title={t.moneyTab} line={now === undefined ? undefined : put(t.splitNow, sayBps(now, lang))} act={<Add label={t.newSplit} onClick={onSplit} />}>
      {sums.length ? sums.map((each) => <div key={each.currency} className="tal-money"><dl><div><dt>{t.cameIn}</dt><dd>{sum(each.fee, each.currency)}</dd></div><div><dt>{t.costs}</dt><dd>{sum(each.costs, each.currency)}</dd></div><div><dt>{t.paid}</dt><dd>{sum(owes(each.currency, true), each.currency)}</dd></div><div><dt>{t.openSum}</dt><dd>{sum(owes(each.currency, false), each.currency)}</dd></div></dl><Split parts={each} currency={each.currency} theirs={t.theirs} ours={t.ours} /></div>) : <p className="tal-help">{t.noMoney}</p>}
      {sent.length ? <ul className="tal-rows">{sent.slice(0, 4).map((each) => <li key={each.id}><a href={to('talent', 'statements', each.id)}><span><b>{monthWords(each.month, lang)}</b><small>{isWords(isOf(each), lang)}</small></span><strong>{sum(Math.abs(sumsOf(each.lines).net), each.currency)}</strong><ArrowUpRight aria-hidden="true" /></a></li>)}</ul> : null}
      {one.splits.length > 1 ? <details className="tal-more"><summary>{t.history}</summary><ul>{[...one.splits].sort((a, z) => (a.from > z.from ? -1 : 1)).map((each) => <li key={each.id}><b>{sayBps(each.bps, lang)}</b> {put(t.splitFrom, dayWords(each.from, lang, { day: 'numeric', month: 'long', year: 'numeric' }))}</li>)}</ul></details> : null}
    </Sec>
  )
}
type Form = { one: Talent; onDone: () => void }
const shut = (onDone: () => void) => (open: boolean) => { if (!open) onDone() }
function About({ one, onDone }: Form) {
  const t = useT(), box = useBox(), { lang } = useHouse(), staff = useAll('person').filter((each) => !each.left && !each.agent && !each.talent && each.access !== 'guest'), first = { stage: one.stage, real: one.real ?? '', craft: one.craft.join(', '), languages: one.languages.join(', '), skills: one.skills.join(', '), home: one.home ?? '', keeper: one.keeper ?? '', wont: one.wont?.join(', ') ?? '', fields: (one.fields ?? []).map((each) => `${each.name}: ${each.value}`).join('\n'), links: (one.links ?? []).map((each) => each.url).join('\n'), state: one.state }, [it, setIt] = useState(first), set = (key: keyof typeof first) => (value: string) => setIt((was) => ({ ...was, [key]: value }))
  // Whoever may not see the own name is told nothing of it, and cannot wipe it by saving.
  const mayReal = 'real' in one || money(box, one), save = () => { const fields = it.fields.split('\n').flatMap((line) => { const [name, ...rest] = line.split(':'); return name?.trim() && rest.join(':').trim() ? [{ name: name.trim(), value: rest.join(':').trim() }] : [] }), links = it.links.split('\n').map((url) => url.trim()).filter(Boolean).flatMap((url) => { const whole = /^https?:\/\//.test(url) ? url : `https://${url}`; return URL.canParse(whole) ? [{ label: new URL(whole).host.replace(/^www\./, ''), url: whole }] : [] })
    box.patch('talent', one.id, { stage: it.stage.trim(), craft: parted(it.craft), languages: parted(it.languages), skills: parted(it.skills), home: it.home.trim() || undefined, keeper: it.keeper || undefined, wont: parted(it.wont), fields, links, state: it.state, ...(it.real !== first.real ? { real: it.real.trim() || undefined } : {}) }); onDone() }
  return <Act open onOpen={shut(onDone)} title={one.stage} does={t.save} off={!it.stage.trim()} onDo={save}><Line label={t.stage} value={it.stage} onChange={set('stage')} />{mayReal ? <Line label={t.real} value={it.real} onChange={set('real')} /> : null}<Line label={t.craft} hint={t.commas} value={it.craft} onChange={set('craft')} /><Line label={t.languages} hint={t.commas} value={it.languages} onChange={set('languages')} /><Line wide label={t.skills} hint={t.commas} value={it.skills} onChange={set('skills')} /><Line label={t.home} value={it.home} onChange={set('home')} /><Line label={t.wont} value={it.wont} onChange={set('wont')} /><Pick label={t.keeper} value={it.keeper} onChange={set('keeper')} options={[{ value: '', label: t.nobody }, ...staff.map((each) => ({ value: each.id, label: each.name }))]} /><Pick label={t.state} value={it.state} onChange={(state) => setIt((was) => ({ ...was, state: state as Talent['state'] }))} options={(['asked', 'starting', 'working', 'resting', 'left'] as const).map((each) => ({ value: each, label: stateWords(each, lang) }))} /><Words label={t.fields} rows={3} value={it.fields} onChange={set('fields')} /><Words label={t.links} rows={2} value={it.links} onChange={set('links')} /></Act>
}
function NewSplit({ one, today, onDone }: Form & { today: string }) {
  const t = useT(), box = useBox(), { lang } = useHouse(), first = splitFrom(one.id, useAll('tstatement')), [bps, setBps] = useState(''), [from, setFrom] = useState(first && first > today ? first : today), good = readBps(bps), early = !!first && from < first
  return <Act open onOpen={shut(onDone)} title={t.newSplit} line={t.splitHelp} does={t.save} off={good === undefined || early || !from} onDo={() => { if (good !== undefined && splitAs(box, one, good, from) === null) onDone() }}><Line autoFocus label={`${t.share} (%)`} inputMode="decimal" placeholder="70" value={bps} onChange={setBps} /><Day label={t.from} value={from} onChange={setFrom} />{early ? <p className="tal-clash" data-wide="" data-wrong="" role="status">{put(t.splitEarly, dayWords(first, lang, { day: 'numeric', month: 'long' }))}</p> : good === undefined ? null : <div data-wide=""><Split parts={{ theirs: good, ours: 10_000 - good, costs: 0 }} currency={box.one('house', 'house')!.currency} theirs={t.theirs} ours={t.ours} /></div>}</Act>
}
const FileIn = ({ file, onFile, label }: { file?: File; onFile: (file: File) => void; label: string }) => <div className="tal-file" data-wide=""><DoFiles icon={<FileText aria-hidden="true" />} label={file?.name ?? label} onFiles={(files) => { if (files?.[0]) onFile(files[0]) }} /></div>
function NewPaper({ one, onDone }: Form) {
  const t = useT(), box = useBox(), { toast } = useToast(), [title, setTitle] = useState(''), [words, setWords] = useState(''), [until, setUntil] = useState(''), [signs, setSigns] = useState(true), [file, setFile] = useState<File>()
  const save = async () => { let kept: string | undefined; if (file) { let wrong = ''; [{ id: kept } = { id: undefined }] = await putUp(box, [file], (_n, why) => { wrong = why ?? '' }) as { id?: string }[]; if (!kept) { toast({ type: 'error', title: wrong || file.name }); return } } const paper: TalentPaper = { id: newId(), title: title.trim(), ...(words.trim() ? { words: words.trim() } : {}), ...(until ? { until } : {}), ...(signs ? { signs: true } : {}), ...(kept ? { file: kept } : {}), at: Date.now() }; box.patch('talent', one.id, { papers: [...one.papers, paper] }); onDone() }
  return <Act open onOpen={shut(onDone)} title={t.paper} does={t.save} off={!title.trim() || (signs && !words.trim() && !file)} onDo={() => void save()}><Line wide autoFocus label={t.paperName} value={title} onChange={setTitle} /><div className="tal-switch"><Switch label={t.toSign} checked={signs} onCheckedChange={setSigns} /></div>{signs ? <Words label={t.paperWords} rows={4} value={words} onChange={setWords} /> : null}<Day label={t.runsOut} value={until} onChange={setUntil} /><FileIn file={file} onFile={setFile} label={t.paperFile} /></Act>
}
function NewWork({ one, onDone }: Form) {
  const t = useT(), box = useBox(), { toast } = useToast(), [title, setTitle] = useState(''), [rights, setRights] = useState(''), [until, setUntil] = useState(''), [file, setFile] = useState<File>()
  const save = async () => { let wrong = ''; const [kept] = file ? await putUp(box, [file], (_n, why) => { wrong = why ?? '' }) : []; if (file && !kept) { toast({ type: 'error', title: wrong || file.name }); return } const work: TalentWork = { id: newId(), title: title.trim(), ...(rights.trim() ? { rights: rights.trim() } : {}), ...(until ? { until } : {}), ...(kept ? { file: kept.id } : {}), at: Date.now() }; box.patch('talent', one.id, { works: [...(one.works ?? []), work] }); onDone() }
  return <Act open onOpen={shut(onDone)} title={t.work} does={t.save} off={!title.trim()} onDo={() => void save()}><Line wide autoFocus label={t.what} value={title} onChange={setTitle} /><Line wide label={t.rights} value={rights} onChange={setRights} /><Day label={t.rightsUntil} value={until} onChange={setUntil} /><FileIn file={file} onFile={setFile} label={t.paperFile} /></Act>
}
function NewNote({ one, onDone }: Form) { const t = useT(), box = useBox(), [words, setWords] = useState(''); return <Act open onOpen={shut(onDone)} title={t.addNote} line={t.notesHelp} does={t.save} off={!words.trim()} onDo={() => { box.patch('talent', one.id, { notes: [...(one.notes ?? []), { id: newId(), words: words.trim(), by: box.me, at: Date.now() }] }); onDone() }}><Words label={t.notes} value={words} onChange={setWords} /></Act> }
function Login({ one, onDone }: Form) { const t = useT(), box = useBox(), [email, setEmail] = useState(''); return <Act open onOpen={shut(onDone)} title={t.login} line={t.loginLine} does={t.login} off={!/^\S+@\S+\.\S+$/.test(email.trim())} onDo={() => { giveLogin(box, one, email); onDone() }}><Line wide autoFocus type="email" label={t.email} value={email} onChange={setEmail} /></Act> }
