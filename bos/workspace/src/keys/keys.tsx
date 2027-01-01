// origin: a partner's page of keys, its rules taken over and drawn in our hand. Every outside service in a row: whether it is on, and opened,
// where its key is found and where it is pasted. A key goes to the server and never comes back; a field left empty changes nothing.
import { useId, useState, type FormEvent, type ReactNode } from 'react'
import { Calendar, Check, ChevronDown, ClipboardCopy, CreditCard, ExternalLink, FileSpreadsheet, KeyRound, Mail, MessageCircle, Radar, Send, Smartphone, Sparkles, Video } from 'lucide-react'
import { Button, useToast } from '@siso-blocks/bos/ui'
import { Moment } from '../base/art.tsx'
import { FirmLogo } from '../base/firm.tsx'
import { useBox, useHouse, usePeople } from '../base/box.ts'
import type { Wired } from '../base/model.ts'
import { to, when, words } from '../base/words.ts'
import { useWires } from '../inbox/use-wires.ts'
import { AI_SERVICE_IDS, SERVICES, typedOf, type Field, type Joined, type Service, type ServiceJobsInfo } from './services.ts'
import { useServices } from './use-services.ts'
export { useServices } from './use-services.ts'
export type { ServiceJobLine, ServiceJobsInfo } from './services.ts'
import './keys.css'

export interface ExtraServiceRow { id: string; name: string; line: string; icon: 'sheets' | 'video'; jobsInfo: ServiceJobsInfo; body?: ReactNode }

const useT = words(
  { line: 'Paste a key once. It is locked away on your server, and nobody can read it here again.', aiTitle: 'Models for your agents', aiLine: 'Connect a model service so agents can work here by themselves. Words go only to the service you choose, with personal details hidden first.', on: 'On', off: 'Not connected', checking: 'Checking…', jobOn: 'On', jobOff: 'Off', countOn: '{on}/{all} on', jobsTitle: 'Automatic jobs using this service', stopJobs: 'Disconnecting stops: {jobs}.', openLink: 'Open', lost: 'Paste it again', noSeal: 'This server has no key of its own to lock others away with, so it takes none in. Whoever runs it sets SEAL.', connect: 'Connect', change: 'Change', end: 'Disconnect', where: 'Open', find: 'Where to find it', same: 'Leave empty to keep it', ends: 'ends with', server: 'Set on the server itself', by: '{who}, {when}', shape: 'This does not look right. Copy all of it, and nothing more.', needs: 'This one is needed too.', trying: 'Trying it…', done: '{it} is on', gone: '{it} is not connected any more', sure: 'What uses it stops at once.', keep: 'Keep it', own: 'One of your own blocks needs this', wa: 'Customers write to you, and you answer from here', copy: 'Copy', copied: 'Copied' },
  { line: 'Dán khoá một lần. Khoá được cất kín trên máy chủ của bạn, không ai đọc lại được ở đây.', aiTitle: 'Mô hình cho trợ lý', aiLine: 'Kết nối dịch vụ mô hình để trợ lý tự làm việc tại đây. Nội dung chỉ gửi tới dịch vụ bạn chọn, sau khi đã che thông tin cá nhân.', on: 'Đang bật', off: 'Chưa kết nối', checking: 'Đang kiểm tra…', jobOn: 'Bật', jobOff: 'Tắt', countOn: '{on}/{all} bật', jobsTitle: 'Tác vụ tự động dùng dịch vụ này', stopJobs: 'Ngắt kết nối sẽ dừng: {jobs}.', openLink: 'Mở', lost: 'Cần dán lại', noSeal: 'Máy chủ này chưa có khoá riêng để cất khoá khác nên chưa nhận được. Người vận hành cần đặt SEAL.', connect: 'Kết nối', change: 'Đổi', end: 'Ngắt kết nối', where: 'Mở', find: 'Tìm ở đâu', same: 'Để trống nếu giữ nguyên', ends: 'kết thúc bằng', server: 'Đặt ngay trên máy chủ', by: '{who}, {when}', shape: 'Mục này chưa đúng. Hãy chép đầy đủ, không thừa gì.', needs: 'Mục này cũng cần có.', trying: 'Đang thử…', done: '{it} đã bật', gone: 'Đã ngắt kết nối {it}', sure: 'Những gì đang dùng khoá này sẽ dừng ngay.', keep: 'Giữ lại', own: 'Một khối của riêng bạn cần khoá này', wa: 'Khách nhắn cho bạn, bạn trả lời ngay tại đây', copy: 'Chép', copied: 'Đã chép' },
)
const ICON = { stripe: CreditCard, email: Mail, sms: Smartphone, telegram: Send, zalo: MessageCircle, watch: Radar, 'google-calendar': Calendar, 'ai-anthropic': Sparkles, 'ai-openai': Sparkles, 'ai-openrouter': Sparkles, 'ai-google': Sparkles, 'ai-custom': Sparkles } as const
const EXTRA_ICON = { sheets: FileSpreadsheet, video: Video } as const
const IS_AI = new Set<string>(AI_SERVICE_IDS)
export default function Keys({ jobsByService, extraRows }: { jobsByService?: Record<string, ServiceJobsInfo>; extraRows?: ExtraServiceRow[] } = {}) {
  const t = useT(), box = useBox(), { ready, all, load } = useServices(), { wires } = useWires(box), [open, setOpen] = useState(''), wa = wires?.find((one) => one.wire === 'whatsapp')
  if (!all && !extraRows?.length) return null
  const shown = (all ?? []).filter((kept) => !IS_AI.has(kept.id))
  return <div className="ws-outkeys"><p>{ready ? t.line : t.noSeal}</p><ul>
    {wa ? <WhatsApp wa={wa} /> : null}
    {(extraRows ?? []).map((row) => <ExtraOne key={row.id} row={row} open={open === row.id} onOpen={(on) => setOpen(on ? row.id : '')} />)}
    {shown.map((kept) => { const service = SERVICES.find((one) => one.id === kept.id) ?? kept.own; return service ? <One key={`${kept.id} ${kept.at}`} {...{ kept, service, ready, load }} jobsInfo={jobsByService?.[kept.id]} open={open === kept.id} onOpen={(on) => setOpen(on ? kept.id : '')} /> : null })}
  </ul></div>
}
/** Model service keys shown in Settings › Connected apps, kept in the same sealed safe on the server. */
export function ModelKeys() {
  const t = useT(), { ready, all, load } = useServices(), [open, setOpen] = useState('')
  if (!all) return null
  const shown = all.filter((kept) => IS_AI.has(kept.id))
  if (!shown.length) return null
  return <section className="ws-outkeys"><h3>{t.aiTitle}</h3><p>{ready ? t.aiLine : t.noSeal}</p><ul>
    {shown.map((kept) => { const service = SERVICES.find((one) => one.id === kept.id); return service ? <One key={`${kept.id} ${kept.at}`} {...{ kept, service, ready, load }} open={open === kept.id} onOpen={(on) => setOpen(on ? kept.id : '')} /> : null })}
  </ul></section>
}
function jobsCountLabel(t: ReturnType<typeof useT>, info: ServiceJobsInfo): { label: string; anyOn: boolean; loading?: boolean } {
  if (info.loading) return { label: t.checking, anyOn: false, loading: true }
  const on = info.jobs.filter((job) => job.on).length
  const total = info.jobs.length
  return {
    label: total >= 2 ? t.countOn.replace('{on}', String(on)).replace('{all}', String(total)) : on > 0 ? t.on : t.off,
    anyOn: on > 0,
  }
}
function JobsList({ info }: { info: ServiceJobsInfo }) {
  const t = useT()
  if (!info.jobs.length && !info.note) return null
  return <div className="ws-outkeys-jobs">
    {info.jobs.length ? <><b>{t.jobsTitle}</b><ul>{info.jobs.map((job) => <li key={job.id} data-job-on={job.on || undefined} data-job-bad={job.bad || undefined}><span>{job.name}{job.stateLabel ? <small>{job.stateLabel}</small> : null}</span><em data-on={job.on || undefined}>{job.on ? <Check aria-hidden="true" /> : null}{job.on ? t.jobOn : t.jobOff}</em></li>)}</ul></> : null}
    {info.note ? <p>{info.note}</p> : null}
    {info.href ? <a href={info.href}>{info.hrefLabel ?? t.openLink}</a> : null}
  </div>
}
function ExtraOne({ row, open, onOpen }: { row: ExtraServiceRow; open: boolean; onOpen: (open: boolean) => void }) {
  const id = useId(), Icon = EXTRA_ICON[row.icon], t = useT(), count = jobsCountLabel(t, row.jobsInfo)
  return <li data-open={open || undefined}>
    <button type="button" aria-expanded={open} aria-controls={id} onClick={() => onOpen(!open)}><i data-on={count.anyOn || undefined}><Icon aria-hidden="true" /></i><span><b>{row.name}</b><small>{row.line}</small></span><em data-on={count.anyOn || undefined} aria-busy={count.loading || undefined}>{count.anyOn ? <Check aria-hidden="true" /> : null}{count.label}</em><ChevronDown aria-hidden="true" /></button>
    {open ? <div id={id} className="ws-outkeys-extra">{row.body}<JobsList info={row.jobsInfo} /></div> : null}
  </li>
}
function State({ on, lost, label }: { on: boolean; lost?: boolean; label?: string }) { const t = useT(); return <em data-on={on || undefined} data-lost={lost || undefined}>{on ? <Check aria-hidden="true" /> : null}{lost ? t.lost : label ?? (on ? t.on : t.off)}</em> }
function WhatsApp({ wa }: { wa: Wired }) { const t = useT(); return <li><a href={to('inbox', 'settings')}><i data-on={wa.on || undefined}><MessageCircle aria-hidden="true" /></i><span><b>WhatsApp</b><small>{wa.line ?? t.wa}</small></span><State on={wa.on} /><ChevronDown aria-hidden="true" data-away /></a></li> }

function One({ kept, service, ready, open, onOpen, load, jobsInfo }: { kept: Joined; service: Pick<Service, 'name' | 'fields'> & Partial<Service>; ready: boolean; open: boolean; onOpen: (open: boolean) => void; load: () => Promise<void>; jobsInfo?: ServiceJobsInfo }) {
  const t = useT(), id = useId(), box = useBox(), n = useHouse().lang === 'vi' ? 1 : 0, people = usePeople(), { toast } = useToast(), Icon = ICON[kept.id as keyof typeof ICON] ?? KeyRound, by = kept.by && people.get(kept.by)?.name
  const [typed, setTyped] = useState<Record<string, string>>({}), [wrong, setWrong] = useState<{ field?: string; says: string } | null>(null), [busy, setBusy] = useState(false), [ends, setEnds] = useState(false), [copied, setCopied] = useState(false), has = (field: string) => kept.fields.some((one) => one.id === field && one.set), some = kept.fields.some((one) => one.set && !one.from)
  const webhookUrl = service.webhook ? `${typeof location === 'undefined' ? '' : location.origin}${service.webhook.path}` : ''
  const count = jobsInfo && (jobsInfo.loading || jobsInfo.jobs.length >= 2) ? jobsCountLabel(t, jobsInfo) : null
  const stateOn = count ? count.anyOn : kept.on
  const stopNames = jobsInfo ? (jobsInfo.jobs.filter((job) => job.on).length ? jobsInfo.jobs.filter((job) => job.on) : jobsInfo.jobs).map((job) => job.name).join(', ') : ''
  const run = async (does: () => Promise<unknown>, says: string) => { setBusy(true); setWrong(null); try { await does(); toast({ type: 'success', icon: says === t.done ? <Moment name="approved" size={28} /> : undefined, title: says.replace('{it}', service.name) }); onOpen(false); await load() } catch (error) { setWrong({ says: (error as Error).message }) } finally { setBusy(false) } }
  const save = (event: FormEvent) => {
    event.preventDefault()
    const looked = typedOf(service.fields, typed, has)
    if ('typed' in looked) void run(() => box.source.services!.put(kept.id, looked.typed), t.done); else { setWrong({ field: looked.field, says: looked.why === 'needs' ? t.needs : t.shape }); document.getElementById(`${id}${looked.field}`)?.focus() }
  }
  const field = (one: Field) => {
    const had = kept.fields.find((each) => each.id === one.id), said = wrong?.field === one.id
    return <div key={one.id}><label htmlFor={`${id}${one.id}`}>{one.label[n]}</label>
      {had?.from ? <p>{t.server}</p> : <input id={`${id}${one.id}`} className="ws-box" type={one.secret ? 'password' : 'text'} autoComplete="off" autoCapitalize="none" spellCheck={false} data-1p-ignore="" aria-invalid={said || undefined} aria-describedby={`${id}${one.id}h`} placeholder={had?.set && one.secret ? '••••••••••••' : one.like} value={typed[one.id] ?? had?.says ?? ''} onChange={(event) => { setTyped({ ...typed, [one.id]: event.target.value }); if (said) setWrong(null) }} />}
      <small id={`${id}${one.id}h`} role={said ? 'alert' : undefined}>{said ? wrong.says : had?.set && one.secret && !had.from ? `${t.same}${had.end ? `, ${t.ends} ${had.end}` : ''}` : ''}</small></div>
  }
  return <li data-open={open || undefined}>
    <button type="button" aria-expanded={open} aria-controls={id} disabled={!ready} onClick={() => onOpen(!open)}><i data-on={stateOn || undefined}><FirmLogo name={service.name} else={<Icon aria-hidden="true" />} /></i><span><b>{service.kind?.[n] ?? service.name}</b><small>{kept.on && kept.line ? `${kept.line}${by && kept.at ? ` · ${t.by.replace('{who}', by).replace('{when}', when(kept.at))}` : ''}` : service.line?.[n] ?? t.own}</small></span><State on={stateOn} lost={!!kept.why} label={count?.label} /><ChevronDown aria-hidden="true" /></button>
    {open ? <form id={id} onSubmit={save} noValidate>
      {service.steps || jobsInfo ? <section>{service.steps ? <><b>{t.find}</b><ol>{service.steps.map(([en, vi]) => <li key={en}>{n ? vi : en}</li>)}</ol>{service.webhook ? <div className="ws-outkeys-hook"><small>{service.webhook.label[n]}</small><span><code>{webhookUrl}</code><button type="button" className="ws-quiet" aria-label={`${t.copy}: ${service.webhook.label[n]}`} title={copied ? t.copied : t.copy} onClick={() => void navigator.clipboard.writeText(webhookUrl).then(() => setCopied(true), () => {})}>{copied ? <Check aria-hidden="true" /> : <ClipboardCopy aria-hidden="true" />}</button></span></div> : null}{service.where ? <a href={service.where} target="_blank" rel="noopener noreferrer">{t.where} {service.name}<ExternalLink aria-hidden="true" /></a> : null}</> : null}{jobsInfo ? <JobsList info={jobsInfo} /> : null}</section> : null}
      <section>{service.fields.map(field)}{wrong && !wrong.field ? <p role="alert">{wrong.says}</p> : null}
        <nav>{ends ? <><Button type="button" variant="destructive" disabled={busy} onClick={() => void run(() => box.source.services!.end(kept.id), t.gone)}>{t.end}</Button><button type="button" className="ws-quiet" onClick={() => setEnds(false)}>{t.keep}</button><small>{stopNames ? t.stopJobs.replace('{jobs}', stopNames) : t.sure}</small></> : <><Button type="submit" disabled={busy}>{busy ? t.trying : some ? t.change : t.connect}</Button>{some ? <button type="button" className="ws-quiet" onClick={() => setEnds(true)}>{t.end}</button> : null}</>}</nav></section>
    </form> : null}
  </li>
}
