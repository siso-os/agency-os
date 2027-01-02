// origin: siso build. Settings: whose workspace this is, how it looks, which places stand in the notch, who may do what, and the
// data itself, out and back in. Everything takes effect as it is changed; undo puts it back.
import { Suspense, useState, type ReactNode } from 'react'
import { minorDigits } from '@siso-blocks/bos'
import { MONEYS, daySays, fill, rateSays, readRate, useDollarRate, usePayT } from '../pay/index.ts'
import { Building2, ShieldCheck, Database, Download, FileText, KeyRound, Laptop, Layers, LayoutPanelTop, Lock, Palette, RotateCcw, Send, Smartphone, Sparkles, TimerReset, Unplug, Upload, UsersRound, Wallet } from 'lucide-react'
import { Button, Select, Switch, useToast } from '@siso-blocks/bos/ui'
import { Face } from '@siso-blocks/bos'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { KINDS, newId, type House, type Person } from '../base/model.ts'
import { Moment } from '../base/art.tsx'
import { Marked } from '../base/marked.tsx'
import { EditName, Head, PickIcon } from '../base/parts.tsx'
import { useStrip } from '../base/use-strip.ts'
import { late } from '../base/late.ts'
import { to, when, words } from '../base/words.ts'
import { cents, major, minor } from '../base/money-say.ts'
import { isLast, isOwner } from '../base/line.ts'
import { mayConnect } from '../apps/names.ts'
import type { Module } from '../modules.tsx'
import { InviteLink } from '../people/invite.tsx'
import { useSessions } from '../people/use-ways.ts'
import { allHere, bringBack, readFile } from './bring-back.ts'
import { Blocks } from './places.tsx'
import { Ways } from './ways.tsx'
import { StepPolicy } from './step-policy.tsx'
import { GroundLines } from './ground.tsx'
import { OffsiteRow } from '../watch/offsite-row.tsx'
import { useT as useLogin } from '../logins/say.ts'
import { Locked } from '../logins/index.ts'
import { VoiceForAll, VoiceForMe } from '../ask/voice.tsx'
import { useServiceConnections } from './service-jobs.tsx'
import './settings.css'

const MovingIn = late(() => import('../moving/index.ts').then((all) => ({ default: all.MovingIn })))
const Foundation = late(() => import('./foundation.tsx')), AiMoney = late(() => import('./ai-money.tsx'))
const Apps = late(() => import('../apps/apps.tsx')), Outlet = late(() => import('../send/send.tsx')), Watch = late(() => import('../watch/watch.tsx')), Services = late(() => import('../keys/keys.tsx')), Look = late(() => import('./look.tsx')), OnPhone = late(() => import('./phone.tsx')), Letterhead = late(() => import('../print/letterhead.tsx')), RolesPage = late(() => import('../roles/roles.tsx').then((all) => ({ default: all.Roles }))), DeptsSettings = late(() => import('../departments/settings.tsx'))
const useT = words(
  { settings: 'Settings', aiSpeech: 'Read voice notes with AI key', aiSpeechLine: 'Off by default. When turned on and local reading is unavailable, recordings are sent to the shop’s configured AI service to transcribe.', foundation: 'What this runs on', services: 'Outside services', billing: 'Paying for AI', apps: 'Connected apps', sending: 'Sending outside', runs: 'What runs by itself', phone: 'Your phone', house: 'Workspace', look: 'Look', papers: 'Letterhead', places: 'Blocks', departments: 'Departments', people: 'Who may do what', data: 'Data', roles: 'Roles', rolesLine: 'What each of them sees, and may change', name: 'Name', icon: 'Mark', line: 'What you do, in a line', currency: 'Currency', zone: 'Time zone', lang: 'Language', owner: 'Owner', member: 'Member', guest: 'Guest', yes: 'What needs a yes', yesLine: 'Before an invoice goes out, a price changes, or a row is taken away', see: 'Choose', upTo: 'A manager may agree to bills up to', last: 'There has to be an owner', out: 'Take everything out', outLine: 'One file with every page, table, message and person.', back: 'Bring a file back in', backLine: 'Adds what is missing here. What is here already stays as it is. Undo takes it out again.', bad: 'That is not a file from here.', emptyFile: 'Nothing in that file is missing here.', done: '{n} brought in', stayed: '{n} were here already and stay as they are.', refused: 'That could not be brought in. Nothing was changed.', again: 'Start over', againLine: 'Empties this browser and opens the workspace as new.', here: 'Where you are signed in', devices: 'Signing in', this: 'This browser', seen: 'Last here', since: 'since', end: 'Sign out', browser: 'A browser', owners: 'Only an owner can change this.' },
  { settings: 'Cài đặt', aiSpeech: 'Đọc ghi âm bằng khoá AI', aiSpeechLine: 'Mặc định tắt. Khi bật và máy chủ chưa có bộ đọc cục bộ, bản ghi âm được gửi tới dịch vụ AI đã cấu hình của cửa hàng để chuyển thành chữ.', foundation: 'Bảo mật và hệ thống', services: 'Dịch vụ bên ngoài', billing: 'Chi phí AI', apps: 'Ứng dụng đã kết nối', sending: 'Gửi ra ngoài', runs: 'Tác vụ tự động', phone: 'Điện thoại', house: 'Cài đặt chung', look: 'Giao diện', papers: 'Tiêu đề thư', places: 'Các khối', departments: 'Phòng ban', people: 'Ai được làm gì', data: 'Dữ liệu', roles: 'Vai trò', rolesLine: 'Mỗi người xem được gì và được sửa gì', name: 'Tên', icon: 'Biểu tượng', line: 'Công việc của bạn (một câu)', currency: 'Tiền tệ', zone: 'Múi giờ', lang: 'Ngôn ngữ', owner: 'Chủ', member: 'Thành viên', guest: 'Khách', yes: 'Việc cần duyệt', yesLine: 'Trước khi gửi hoá đơn, sửa giá hay bỏ một dòng', see: 'Chọn', upTo: 'Quản lý được duyệt chi đến', last: 'Phải luôn có một chủ', out: 'Xuất tất cả', outLine: 'Một tệp chứa mọi trang, bảng, tin nhắn và người.', back: 'Nhập lại từ tệp', backLine: 'Thêm những gì ở đây còn thiếu. Những gì đã có được giữ nguyên. Có thể hoàn tác.', bad: 'Tệp này không phải từ đây.', emptyFile: 'Mọi thứ trong tệp này đã có ở đây.', done: 'Đã nhập {n} mục', stayed: '{n} mục đã có ở đây và được giữ nguyên.', refused: 'Không nhập được. Chưa có gì thay đổi.', again: 'Làm lại từ đầu', againLine: 'Xoá dữ liệu trong trình duyệt này và mở lại như mới.', here: 'Nơi bạn đang đăng nhập', devices: 'Đăng nhập', this: 'Trình duyệt này', seen: 'Lần cuối', since: 'từ', end: 'Đăng xuất', browser: 'Một trình duyệt', owners: 'Chỉ chủ mới được đổi phần này.' },
)
const ZONES = ['UTC', 'Europe/London', 'Europe/Paris', 'America/New_York', 'America/Los_Angeles', 'Asia/Ho_Chi_Minh', 'Asia/Singapore', 'Asia/Tokyo', 'Australia/Sydney']
const SECTIONS = [
  ['house', 'home', Building2],
  ['look', 'lookPalette', Palette],
  ['papers', 'letterhead', FileText],
  ['places', 'blocksLayout', LayoutPanelTop],
  ['departments', '', Layers],
  ['people', 'roleOwner', UsersRound],
  ['roles', '', KeyRound],
  ['apps', 'connectApps', Sparkles],
  ['services', 'outside', Unplug],
  ['billing', '', Wallet],
  ['sending', '', Send],
  ['runs', 'rules', TimerReset],
  ['phone', 'phoneDevice', Smartphone],
  ['here', 'doorKey', Laptop],
  ['data', 'importSheet', Database],
  ['foundation', '', ShieldCheck],
] as const
function Choice({ label, value, disabled, title, onChange, children }: { label: string; value: string; disabled?: boolean; title?: string; onChange: (value: string) => void; children: ReactNode }) {
  return <span className="ws-set-select"><Select className="ws-box ws-set-select-in" aria-label={label} value={value} disabled={disabled} title={title} onChange={(event) => onChange(event.target.value)}>{children}</Select></span>
}
export function SettingsPage({ path: [at = 'house', id], modules }: { path: string[]; modules: Module[] }) {
  const box = useBox(), t = useT(), lock = useLogin(), { toast } = useToast(), house = useHouse(), boss = isOwner(useMe()) || !box.source.keys, me = useMe(), owner = isOwner(me), people = useAll('person'), roles = useAll('role'), [busy, setBusy] = useState(false), [backedUp, setBackedUp] = useState(0)
  const set = (part: Partial<House>) => box.patch('house', 'house', part)
  const out = async () => { await allHere(box); const held = Object.fromEntries(KINDS.map((kind) => [kind, box.all(kind)])), link = document.createElement('a'); link.href = URL.createObjectURL(new Blob([JSON.stringify({ workspace: 1, held })], { type: 'application/json' })); link.download = `${house.name}.json`; link.click(); URL.revokeObjectURL(link.href); setBackedUp((k) => k + 1) }
  const back = async (file?: File) => {
    if (!file) return
    const held = readFile(await file.text().catch(() => ''))
    if (!held) { toast({ type: 'error', title: t.bad }); return }
    await allHere(box)
    const { added, stayed } = bringBack(box, held), description = stayed ? fill(t.stayed, { n: stayed }) : undefined
    // The server may say no. Then nothing came in, and nobody is told that it did.
    if (added && (await box.settled()).state === 'refused') { toast({ type: 'error', title: t.refused }); return }
    toast({ type: added ? 'success' : 'info', title: added ? fill(t.done, { n: added }) : t.emptyFile, description })
  }
  const rows: Record<(typeof SECTIONS)[number][0], ReactNode> = {
    house: <><Owners boss={boss}><Line label={t.name}><div className="ws-set-name-ctl"><PickIcon icon={house.mark} or="Layers" label={t.icon} size={20} onPick={(mark) => set({ mark })} /><EditName value={house.name} label={t.name} placeholder={t.name} onChange={(name) => set({ name: name || house.name })} /></div></Line><Line wrap label={t.line}><EditName value={house.line ?? ''} label={t.line} placeholder="…" onChange={(line) => set({ line })} /></Line>
      <Line label={t.lang}><div className="ws-two"><button type="button" aria-pressed={house.lang === 'en'} onClick={() => set({ lang: 'en' })}>English</button><button type="button" aria-pressed={house.lang === 'vi'} onClick={() => set({ lang: 'vi' })}>Tiếng Việt</button></div></Line>
      <Line label={t.currency}><Choice label={t.currency} value={house.currency} onChange={(currency) => set({ currency })}>{[...new Set([house.currency, ...MONEYS])].map((one) => <option key={one}>{one}</option>)}</Choice></Line>
      {house.currency !== 'USD' ? <UsdRate /> : null}
      <Line label={t.zone}><Choice label={t.zone} value={house.zone} onChange={(zone) => set({ zone })}>{[...new Set([house.zone, ...ZONES])].map((one) => <option key={one}>{one}</option>)}</Choice></Line><VoiceForAll /><Line label={<span>{t.aiSpeech}<small>{t.aiSpeechLine}</small></span>}><Switch hideLabel label={t.aiSpeech} checked={house.knowledgeAiSpeech === true} onCheckedChange={(on) => set({ knowledgeAiSpeech: on ? true : undefined })} /></Line></Owners><VoiceForMe /></>,
    look: <Look boss={boss} />,
    papers: <Owners boss={boss}><Letterhead /></Owners>,
    phone: <OnPhone />,
    places: <Owners boss={boss}><Blocks modules={modules} /></Owners>,
    departments: <Owners boss={boss}><DeptsSettings modules={modules} /></Owners>,
    runs: <Owners boss={boss}><Watch /></Owners>,
    sending: <Owners boss={boss}>{boss ? <ConnectedOutlet /> : null}</Owners>,
    apps: <Apps id={id} />,
    services: <Owners boss={boss}>{boss ? <ConnectedServices /> : null}</Owners>,
    billing: boss ? <AiMoney /> : <Owners boss={false}>{null}</Owners>,
    here: <Ways source={box.source}><Here /></Ways>,
    roles: <RolesPage id={id} modules={modules} />,
    people: <Owners boss={boss}>{owner || house.upTo !== undefined ? <Line label={t.upTo}>{!owner ? minor(house.upTo ?? 0, house.currency) : <span className="ws-up-to"><input key={`${house.upTo}${house.currency}`} className="ws-box" inputMode="decimal" defaultValue={house.upTo === undefined ? '' : major(house.upTo, house.currency)} placeholder="0" aria-label={`${t.upTo}, ${house.currency}`} onBlur={(event) => { const typed = event.target.value.trim(), upTo = typed ? cents(typed, house.currency) : undefined; if (upTo !== house.upTo) set({ upTo }) }} /><b>{house.currency}</b></span>}</Line> : null}<Line label={<span>{t.yes}<small>{t.yesLine}</small></span>}><a className="ws-do" data-quiet="" href={to('yes', 'rules')}>{t.see}</a></Line><Line label={<span>{t.roles}<small>{t.rolesLine}</small></span>}><a className="ws-do" data-quiet="" href={to('settings', 'roles')}>{t.see}</a></Line><StepPolicy />{people.filter((one) => !one.agent && !one.left).map((one) => <Line key={one.id} label={<a href={to('people', one.id)}><Face name={one.name} src={one.photo} size={34} /><span>{one.name}<small>{[one.role, ...roles.filter((each) => !isOwner(one) && one.roles?.includes(each.id)).map((each) => each.name)].filter(Boolean).join(' · ')}</small></span></a>}>{owner ? <Choice label={`${one.name}, ${t.people}`} value={one.access} disabled={!owner || isLast(box, one.id)} title={owner && isLast(box, one.id) ? t.last : undefined} onChange={(access) => box.patch('person', one.id, { access: access as Person['access'] })}><option value="owner">{t.owner}</option><option value="member">{t.member}</option><option value="guest">{t.guest}</option></Choice> : <span>{t[one.access]}</span>}</Line>)}</Owners>,
    foundation: boss ? <Foundation /> : <Owners boss={false}>{null}</Owners>,
    data: <><Line label={<span>{t.out}<small>{t.outLine}</small></span>}>{backedUp ? <Moment name="backed-up" size={28} playKey={backedUp} onRest={() => setBackedUp(0)} /> : null}<Locked title={lock.held} small={lock.show}><Button variant="outline" size="sm" onClick={out}><Download aria-hidden="true" />{t.out}</Button></Locked></Line>{boss ? <Line label={<span>{t.back}<small>{t.backLine}</small></span>}><label className="ws-set-btn"><Upload aria-hidden="true" />{t.back}<input type="file" accept="application/json" className="sr-only" onChange={(event) => { void back(event.target.files?.[0]); event.target.value = '' }} /></label></Line> : null}
      {box.source.clear ? <Line label={<span>{t.again}<small>{t.againLine}</small></span>}><Button variant="outline" size="sm" disabled={busy} onClick={() => { setBusy(true); void box.source.clear!().then(() => { location.hash = to('home'); location.reload() }) }}><RotateCcw aria-hidden="true" />{t.again}</Button></Line> : null}{owner && box.source.ground ? <GroundLines /> : null}{owner && box.source.watch ? <OffsiteRow /> : null}{owner && box.source.moving ? <Suspense fallback={null}><MovingIn /></Suspense> : null}</>,
  }
  const section = at in rows ? (at as keyof typeof rows) : 'house', active = SECTIONS.find(([id]) => id === section)!, ActiveIcon = active[2], navStrip = useStrip<HTMLElement>(section)
  return <div className="ws-sheet ws-settings"><Head title={t.settings} /><div><nav ref={navStrip} className="ws-set-nav" data-strip="">{SECTIONS.filter(([id]) => ((id !== 'foundation' && id !== 'billing') || boss) && (id !== 'here' || box.source.sessions) && (id !== 'apps' || (box.source.apps && (owner || mayConnect(box, me)))) && (id !== 'services' || (box.source.services && owner)) && (id !== 'runs' || (box.source.runs && owner)) && (id !== 'sending' || (box.source.sending && owner))).map(([id, mark, Icon]) => <a key={id} href={to('settings', id)} aria-current={id === section ? 'page' : undefined}>{mark ? <Marked id={mark} icon={<Icon aria-hidden="true" />} size={20} quiet={id !== section} /> : <Icon aria-hidden="true" />}<span>{t[id === 'here' ? 'devices' : id]}</span></a>)}</nav><section aria-label={t[section]}><h2 className="ws-set-head">{active[1] ? <Marked id={active[1]} icon={<ActiveIcon aria-hidden="true" />} size={28} /> : <ActiveIcon aria-hidden="true" />}<span>{t[section === 'here' ? 'devices' : section]}</span></h2>{rows[section]}</section></div></div>
}
function Line({ label, wrap, children }: { label: ReactNode; wrap?: boolean; children: ReactNode }) { return <div className={wrap ? 'ws-setting ws-set-row ws-set-line' : 'ws-setting ws-set-row'}><span>{label}</span><div>{children}</div></div> }
/** USD rate for businesses not in USD (models and other USD costs). Uses the exact same words and rate log as pay/abroad. */
function UsdRate() {
  const box = useBox(), p = usePayT(), house = useHouse(), { toast } = useToast(), { today, now } = useDollarRate()
  const [typed, setTyped] = useState(''), [wrong, setWrong] = useState(false)
  const per = now?.per ?? (minorDigits(house.currency) === 0 ? 'theirs' : 'ours'), [a, b] = per === 'ours' ? [house.currency, 'USD'] : ['USD', house.currency]
  const keep = () => {
    const rate = readRate(typed, house.lang)
    if (!rate) { setWrong(true); return }
    box.put('rate', { id: newId(), currency: 'USD', rate, per, from: today, by: box.me, at: Date.now() })
    setTyped(''); setWrong(false); toast({ type: 'success', title: p.rateKept })
  }
  return (
    <Line label={<span>{fill(p.rateOf, { a, b })}<small>{wrong ? p.rateWrong : now ? fill(p.rateNow, { r: rateSays(house.currency, now), d: daySays(now.from) }) : fill(p.rateNone, { c: 'USD' })}</small></span>}>
      <span className="ws-up-to">
        <input className="ws-box" inputMode="decimal" value={typed} placeholder={now?.rate ?? ''} aria-label={fill(p.rateOf, { a, b })} aria-invalid={wrong || undefined} onChange={(event) => { setTyped(event.target.value); if (wrong) setWrong(false) }} />
        <Button type="button" variant="outline" size="sm" disabled={!typed.trim()} onClick={keep}>{p.rateSave}</Button>
      </span>
    </Line>
  )
}
function ConnectedOutlet() { const connections = useServiceConnections(); return <Outlet jobsByWay={connections.jobsByService} /> }
function ConnectedServices() { const connections = useServiceConnections(); return <Services jobsByService={connections.jobsByService} extraRows={connections.extraRows} /> }
/** What only an owner may change stands there for everybody, and moves for an owner. The server judges it again. */
function Owners({ boss, quiet, children }: { boss: boolean; quiet?: boolean; children: ReactNode }) { const t = useT(); return <>{boss || quiet ? null : <p className="ws-set-lock"><Marked id="noticeLock" icon={<Lock aria-hidden="true" />} size={20} /><span>{t.owners}</span></p>}<fieldset className="ws-owners" disabled={!boss}>{children}</fieldset></> }
/** The browsers you are signed in on. One that is not yours any more is signed out from here. */
function Here() {
  const t = useT(), me = useMe(), { list, end } = useSessions(), { source } = useBox()
  return <>{(list ?? []).map((one) => <Line key={one.id} label={<span>{one.where || t.browser}<small>{one.here ? t.this : `${t.seen} ${when(one.seen)}`}, {t.since} {when(one.at)}</small></span>}>{one.here ? null : <Button variant="outline" size="sm" aria-label={`${t.end}: ${one.where}`} onClick={() => end(one.id)}>{t.end}</Button>}</Line>)}{source.invite ? <p className="ws-another"><InviteLink person={me} mine /></p> : null}</>
}
