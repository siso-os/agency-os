// origin: siso build. Which apps and keys work here as somebody, when each last did, and one press that ends it. An owner says above it
// whether there are any at all and which; whoever makes a key says first what it is for.
import { useState, type FormEvent } from 'react'
import { Sparkles, KeyRound, Laptop, Plus, X } from 'lucide-react'
import { Button, Switch, useToast } from '@siso-blocks/bos/ui'
import { TurnIcon, Waiting } from '../base/art.tsx'
import { FirmLogo } from '../base/firm.tsx'
import { useAll, useBox, useHouse, useMe, usePeople } from '../base/box.ts'
import { daysTo, to, when, words } from '../base/words.ts'
import { late } from '../base/late.ts'
import { isOwner } from '../base/line.ts'
import { ModelKeys } from '../keys/keys.tsx'
import { COMPUTER, KNOWN, MOST_KEYS, START_WITH, hostOf, mayConnect, type AppFor, type AppRules, type Linked } from './names.ts'
import { useApps } from './use-apps.ts'
import './apps.css'

const useT = words(
  {
    line: 'Ask Claude, ChatGPT or Muse about this business, and let it help. It works as you: it sees what you see, and does no more than you may.', off: 'An owner has not switched this on.', offRole: 'Your role does not let you connect an app. An owner can change that.', none: 'Nothing is connected yet.', connect: 'Connect in 3 steps', step: 'In your app, look for connectors, add your own, and paste this address. Your app then brings you back here to say yes.', copy: 'Copy', copied: 'Copied', noAt: 'This business has no safe address of its own yet. Whoever runs the server sets ADDRESS to one that begins with https.',
    step1: '1. Make a key', step1Line: 'For Muse or any app that asks for a key. Two at most, thirty days each. Choose "Whatever I do here" if your AI should match codes, edit content, or mark articles.', step2: '2. Copy the connection address', step2Line: 'Paste this address into your AI app as the server address.', step3: '3. Paste into Muse, ChatGPT or Claude', step3Muse: 'Muse: add a connector, paste the address above, and paste your key.', step3ChatGpt: 'ChatGPT: open Apps or Connectors, add this address, then sign in or paste your key.', step3Claude: 'Claude: open Connectors, add this address, then sign in or paste your key.', step3Header: 'Header line (if your app asks)', keySlot: '<YOUR_KEY>',
    mine: 'Yours', others: 'Of your people', used: 'last used: {when}', never: 'not used yet', reads: 'only reads', both: 'reads and changes', until: '{n} days left', last: 'Last day', end: 'End it', ended: 'Ended. It opens nothing any more.', endAll: 'End all of them', left: 'Of somebody who left',
    keys: 'Keys', keyLine: 'For a program that cannot sign in by itself. Two at most, thirty days each.', make: 'Make a key', what: 'What is it for?', name: 'What you call it', nameLike: 'The sheet in the shop', cancel: 'Not now', once: 'Copy it now. It is shown only this once, and nobody can read it again.', shut: 'I have it', where: 'It opens this address, and nothing else', two: 'You have two. End one to make another.',
    write_specs: 'Suggest product facts', write_specsLine: 'POST /goods/specs · Only blank fields. A person reviews every suggestion.',
    read: 'Only to read', readLine: 'It sees what you see and changes nothing.', lists: 'To fill lists', listsLine: 'It adds and changes rows in your tables. No pages, no messages, no money.', goods: 'Words and pictures of products', goodsLine: 'It writes what stands on your products. Never a price, a cost or how many there are.', pages: 'To write pages', pagesLine: 'It writes and changes pages. Nothing else.', all: 'Whatever I do here', allLine: 'It asks you before it writes to somebody, touches money or takes something away.',
    rules: 'For everybody here', on: 'People may work here from their own app', onLine: 'Switched off, all of them end at once.', which: 'Which ones', computer: 'Programs on a computer', add: 'Another website', addLine: 'Its name, like example.com', bad: 'That is not the name of a website', plain: 'People without a role may too', roles: 'Roles', rolesLine: '{n} of {all} may', see: 'Choose',
  },
  {
    line: 'Hỏi Claude, ChatGPT hoặc Muse về doanh nghiệp này, và để nó giúp bạn. Nó làm việc thay bạn: chỉ xem được những gì bạn xem được, và không làm quá quyền của bạn.', off: 'Chủ chưa bật tính năng này.', offRole: 'Vai trò của bạn không cho phép kết nối ứng dụng. Chủ có thể thay đổi.', none: 'Chưa có gì được kết nối.', connect: 'Kết nối trong 3 bước', step: 'Trong ứng dụng của bạn, tìm mục kết nối, thêm kết nối riêng rồi dán địa chỉ này. Sau đó ứng dụng đưa bạn về đây để đồng ý.', copy: 'Chép', copied: 'Đã chép', noAt: 'Doanh nghiệp này chưa có địa chỉ an toàn. Người vận hành cần đặt ADDRESS bắt đầu bằng https.',
    step1: '1. Tạo khoá', step1Line: 'Dùng cho Muse hoặc ứng dụng cần khoá. Tối đa hai khoá, mỗi khoá ba mươi ngày. Chọn «Mọi việc tôi làm ở đây» nếu muốn khớp mã, sửa nội dung hay đánh dấu bài viết (khoá vẫn bị chặn giá vốn, công nợ, khách hàng và hoá đơn).', step2: '2. Chép địa chỉ kết nối', step2Line: 'Dán địa chỉ này vào mục máy chủ trong ứng dụng AI của bạn.', step3: '3. Dán vào Muse, ChatGPT hoặc Claude', step3Muse: 'Muse: thêm kết nối mới, dán địa chỉ ở trên, rồi dán khoá của bạn.', step3ChatGpt: 'ChatGPT: mở mục Ứng dụng hoặc Kết nối, dán địa chỉ rồi đăng nhập hoặc dán khoá.', step3Claude: 'Claude: mở mục Kết nối, dán địa chỉ rồi đăng nhập hoặc dán khoá.', step3Header: 'Dòng tiêu đề (nếu ứng dụng hỏi)', keySlot: '<KHOÁ_CỦA_BẠN>',
    mine: 'Của bạn', others: 'Của nhân viên', used: 'dùng lần cuối: {when}', never: 'chưa dùng', reads: 'chỉ xem', both: 'xem và sửa', until: 'còn {n} ngày', last: 'Ngày cuối', end: 'Ngắt', ended: 'Đã ngắt. Không mở được gì nữa.', endAll: 'Ngắt tất cả', left: 'Của người đã nghỉ',
    keys: 'Khoá', keyLine: 'Cho chương trình không tự đăng nhập được. Tối đa hai khoá, mỗi khoá ba mươi ngày.', make: 'Tạo khoá', what: 'Khoá này dùng để làm gì?', name: 'Tên bạn đặt', nameLike: 'Bảng tính ở cửa hàng', cancel: 'Để sau', once: 'Hãy chép ngay. Khoá chỉ hiện một lần này, không ai đọc lại được.', shut: 'Tôi đã chép', where: 'Khoá chỉ mở địa chỉ này', two: 'Bạn đã có hai khoá. Hãy ngắt một khoá để tạo khoá mới.',
    write_specs: 'Đề xuất thông số', write_specsLine: 'POST /goods/specs · Chỉ ô trống. Mỗi đề xuất đều cần người duyệt.',
    read: 'Chỉ để xem', readLine: 'Xem những gì bạn xem được và không sửa gì.', lists: 'Để điền danh sách', listsLine: 'Thêm và sửa dòng trong bảng. Không trang, không tin nhắn, không tiền.', goods: 'Chữ và ảnh sản phẩm', goodsLine: 'Viết nội dung sản phẩm. Không bao giờ sửa giá bán, giá vốn hay số lượng.', pages: 'Để viết trang', pagesLine: 'Viết và sửa trang. Không gì khác.', all: 'Mọi việc tôi làm ở đây', allLine: 'Hỏi bạn trước khi viết cho ai, đụng đến tiền hay xoá thứ gì.',
    rules: 'Cho mọi người ở đây', on: 'Mọi người được làm việc từ ứng dụng của mình', onLine: 'Khi tắt, tất cả bị ngắt ngay.', which: 'Ứng dụng nào', computer: 'Chương trình trên máy tính', add: 'Trang web khác', addLine: 'Tên trang, ví dụ example.com', bad: 'Đó không phải tên một trang web', plain: 'Người chưa có vai trò cũng được', roles: 'Vai trò', rolesLine: '{n} trên {all} được phép', see: 'Chọn',
  },
)
type T = ReturnType<typeof useT>
const FOR: Exclude<AppFor, 'app'>[] = ['read', 'goods', 'write_specs', 'lists', 'pages', 'all']

const Did = late(() => import('./did.tsx'))
export default function Apps({ id }: { id?: string }) { return id ? <Did id={id} /> : <All /> }
function All() {
  const t = useT(), box = useBox(), house = useHouse(), me = useMe(), roles = useAll('role'), owner = isOwner(me), rules = house.apps, may = mayConnect(box, me), { all, at, ended, load, end, endAll } = useApps(rules)
  if (!box.source.apps) return null
  const mine = all?.filter((one) => one.person === me.id) ?? [], others = all?.filter((one) => one.person !== me.id) ?? [], gone = (person: boolean) => ended.filter((one) => (one.person === me.id) === person), keys = mine.filter((one) => one.kind === 'key').length
  return <div className="ws-apps ws-apps-all">
    <p>{t.line}</p>
    {may ? null : <p className="ws-none">{rules?.on ? t.offRole : owner ? null : t.off}</p>}
    {may && all === null ? <Waiting name="connecting" size={28} delay={400} /> : null}
    {may && all && !mine.length && !gone(true).length ? <p className="ws-none">{t.none}</p> : null}
    {mine.length || gone(true).length ? <ul aria-label={t.mine}>{mine.map((one) => <One key={one.id} one={one} t={t} onEnd={() => void end(one)} />)}{gone(true).map((one) => <One key={one.id} one={one} t={t} />)}</ul> : null}
    {may ? <Connect at={at} known={all !== null} many={keys} load={load} t={t} /> : null}
    {others.length || gone(false).length ? <section><h3>{t.others}{others.length > 1 ? <button type="button" className="ws-quiet" onClick={() => void endAll('others')}>{t.endAll}</button> : null}</h3><ul>{others.map((one) => <One key={one.id} one={one} t={t} whose onEnd={() => void end(one)} />)}{gone(false).map((one) => <One key={one.id} one={one} t={t} whose />)}</ul></section> : null}
    {owner ? <Rules rules={rules} t={t} may={`${roles.filter((one) => one.apps).length}`} all={roles.length} /> : null}
    {owner && box.source.services ? <ModelKeys /> : null}
  </div>
}
function One({ one, t, whose, onEnd }: { one: Linked; t: T; whose?: boolean; onEnd?: () => void }) {
  const people = usePeople(), who = people.get(one.person), Icon = one.kind === 'key' ? KeyRound : one.host && one.host in LOCAL ? Laptop : Sparkles, days = daysTo(one.until), name = one.name || t[one.for === 'app' ? 'keys' : one.for]
  return <li data-over={onEnd ? undefined : ''}><i>{one.kind === 'key' ? <Icon aria-hidden="true" /> : <FirmLogo name="" url={one.host} else={<Icon aria-hidden="true" />} />}</i><span><b><a href={to('settings', 'apps', one.id)}>{name}</a>{whose ? <em>{who?.name ?? t.left}</em> : null}</b><small>{onEnd ? [one.reads ? t.reads : one.kind === 'key' && one.for !== 'all' ? t[one.for as 'goods'] : t.both, one.used ? t.used.replace('{when}', when(one.used)) : t.never, ...(one.kind === 'key' ? [`…${one.end}`, days < 1 ? t.last : t.until.replace('{n}', String(days))] : [])].join(' · ') : t.ended}</small></span>{onEnd ? <Button variant="outline" size="sm" aria-label={`${t.end}: ${name}${whose && who ? `, ${who.name}` : ''}`} onClick={onEnd}>{t.end}</Button> : null}</li>
}
const LOCAL = { 'localhost': 1, '127.0.0.1': 1, '[::1]': 1 }
function Copy({ text, t, label }: { text: string; t: T; label: string }) {
  const [had, setHad] = useState(false)
  return <div className="ws-apps-copy"><code>{text}</code><Button size="sm" variant="outline" aria-label={`${t.copy}: ${label}`} onClick={() => void navigator.clipboard.writeText(text).then(() => setHad(true), () => {})}><TurnIcon from="copy" to="check" on={had} size={16} />{had ? t.copied : t.copy}</Button></div>
}
function Connect({ at, known, many, load, t }: { at: string | null; known: boolean; many: number; load: () => Promise<void>; t: T }) {
  const box = useBox(), { toast } = useToast(), [making, setMaking] = useState(false), [what, setWhat] = useState<(typeof FOR)[number]>('read'), [busy, setBusy] = useState(false), [made, setMade] = useState<string | null>(null)
  const make = async (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const name = String(new FormData(event.currentTarget).get('name') ?? ''); setBusy(true); try { setMade((await box.source.apps!.make(what, name)).key); setMaking(false); await load() } catch (error) { toast({ type: 'error', title: (error as Error).message }) } finally { setBusy(false) } }
  if (!known) return null
  return <section className="ws-apps-steps"><h3>{t.connect}</h3><ol>
    <li><h4>{t.step1}</h4>
      {made ? <div className="ws-apps-made"><p>{t.once}</p><Copy text={made} t={t} label={t.keys} />{at ? <small>{t.where}: {what === 'write_specs' ? at.replace(/\/mcp$/, '/goods/specs') : at}</small> : null}<Button size="sm" onClick={() => setMade(null)}>{t.shut}</Button></div>
        : making ? <form onSubmit={(event) => void make(event)}><fieldset><legend>{t.what}</legend>{FOR.map((one) => <label key={one}><input type="radio" name="what" checked={what === one} onChange={() => setWhat(one)} /><span>{t[one]}<small>{t[`${one}Line`]}</small></span></label>)}</fieldset><label><span>{t.name}</span><input name="name" className="ws-box" maxLength={60} placeholder={t.nameLike} autoComplete="off" /></label><nav><Button type="submit" disabled={busy}>{t.make}</Button><button type="button" className="ws-quiet" onClick={() => setMaking(false)}>{t.cancel}</button></nav></form>
          : <><p>{many >= MOST_KEYS ? t.two : t.step1Line}</p><Button variant="outline" size="sm" disabled={many >= MOST_KEYS} onClick={() => setMaking(true)}><Plus aria-hidden="true" />{t.make}</Button></>}
    </li>
    <li><h4><span>{t.step2}</span></h4>
      {at ? <><p>{t.step2Line}</p><Copy text={at} t={t} label={t.step2} /></> : <p>{t.noAt}</p>}
    </li>
    <li><h4><span>{t.step3}</span></h4>
      <div className="ws-apps-guides"><p>{t.step3Muse}</p><p>{t.step3ChatGpt}</p><p>{t.step3Claude}</p></div>
      <small>{t.step3Header}</small>
      <Copy text={`Authorization: Bearer ${made ?? t.keySlot}`} t={t} label={t.step3Header} />
    </li>
  </ol></section>
}
function Row({ label, line, on, does }: { label: string; line?: string; on: boolean; does: () => void }) { return <label><span>{label}{line ? <small>{line}</small> : null}</span><Switch checked={on} hideLabel label={label} onCheckedChange={does} /></label> }
/** What an owner says for everybody. */
function Rules({ rules, t, may, all }: { rules?: AppRules; t: T; may: string; all: number }) {
  const box = useBox(), now: AppRules = rules ?? { from: [...START_WITH] }, set = (part: Partial<AppRules>) => box.patch('house', 'house', { apps: { ...now, ...part } }), [wrong, setWrong] = useState(false), own = now.from.filter((one) => one !== COMPUTER && !(one in KNOWN))
  const turn = (id: string) => set({ from: now.from.includes(id) ? now.from.filter((one) => one !== id) : [...now.from, id] })
  const add = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); const form = event.currentTarget, host = hostOf(String(new FormData(form).get('host') ?? '')); setWrong(!host); if (!host) return; if (!now.from.includes(host)) turn(host); form.reset() }
  return <section><h3>{t.rules}</h3><div className="ws-apps-rules">
    <Row label={t.on} line={t.onLine} on={!!now.on} does={() => set({ on: !now.on })} />
    {now.on ? <>
      {START_WITH.map((id) => <Row key={id} label={KNOWN[id]!.name} line={KNOWN[id]!.hosts[0]} on={now.from.includes(id)} does={() => turn(id)} />)}
      <Row label={t.computer} line="Claude Code, Codex" on={now.from.includes(COMPUTER)} does={() => turn(COMPUTER)} />
      {own.map((host) => <div key={host}><span>{host}</span><button type="button" className="ws-tool" aria-label={`${t.end}: ${host}`} onClick={() => turn(host)}><X aria-hidden="true" /></button></div>)}
      <form onSubmit={add} noValidate><input name="host" className="ws-box" inputMode="url" autoCapitalize="none" spellCheck={false} autoComplete="off" aria-label={t.add} placeholder={t.addLine} aria-invalid={wrong || undefined} onInput={() => setWrong(false)} /><Button type="submit" size="sm" variant="outline">{t.add}</Button>{wrong ? <small role="alert">{t.bad}</small> : null}</form>
      <Row label={t.plain} on={!!now.plain} does={() => set({ plain: !now.plain })} />
      {all ? <div><span>{t.roles}<small>{t.rolesLine.replace('{n}', may).replace('{all}', String(all))}</small></span><a className="ws-do" data-quiet="" href={to('settings', 'roles')}>{t.see}</a></div> : null}
    </> : null}
  </div></section>
}
