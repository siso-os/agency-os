// origin: siso build. Roles: who sees what, and who changes what. Each is a few sentences; opened, every marked word of it can be pressed.
import { Suspense, useState, type ReactNode } from 'react'
import { ArrowLeft, BadgePercent, Banknote, Bot, CalendarClock, CalendarDays, ChartNoAxesCombined, Clock, Coins, Eye, FileText, Files, Globe, GraduationCap, HandCoins, Inbox, KeyRound, ListTodo, Megaphone, Palette, PanelsTopLeft, Plus, PackageCheck, ShoppingBag, Sparkles, Table2, Trash2, UserPlus, X, type LucideIcon } from 'lucide-react'
import { Select, Switch } from '@siso-blocks/bos/ui'
import { Drawer } from '@siso-blocks/bos/desk'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { Do } from '../base/do.tsx'
import { late } from '../base/late.ts'
import { Fill } from '../base/fill.tsx'
import { Glyph, readGlyph } from '../base/glyph.tsx'
import { Marked, roleMark } from '../base/marked.tsx'
import type { Column, Lot, Person, Role, RolePart, Table, TableLot } from '../base/model.ts'
import { EditName, Faces, PickIcon } from '../base/parts.tsx'
import { Pop, PickList } from '../base/pop.tsx'
import { fill } from '../base/money-say.ts'
import { go, to, words } from '../base/words.ts'
import type { Module } from '../modules.tsx'
import { isOwner } from '../base/line.ts'
import { FIELD_ICON } from '../fields/field-icon.ts'
import { TurnRoles } from './may.tsx'
import { useSeeAs } from './use-as.ts'
import { addRole, beyond, chosen, costsHidden, readyRoles } from './ready.ts'
import { PART_NAMES } from './refused.ts'
import { columnIn } from './rights.ts'
import { DOING, doingOf, hiddenOf, joined, roleSays, withDoing, type Doing_ } from './say.ts'
import { ALWAYS, lotOf, NONE, OWN, PAGE, PARTS, READ, tableLot } from './things.ts'
import './roles.css'
import { called } from '../base/called.ts'

const useT = words(
  { roles: 'Roles', line: 'A role says what somebody sees here and what they may change. Somebody without a role sees the daily work: the customers, and the orders with their invoices. Of other bills, hours and wages they see only what is theirs, and not what things cost. An owner sees all of it.', none: 'There are no roles yet. Everybody who works here sees the daily work: the customers, and the orders with their invoices. Of other bills, hours and wages they see only what is theirs, and not what things cost. An owner sees all of it.', look: 'It sees more than a new role of its kind would. Have a look.', beyond: 'It sees more than a new role of its kind would: {what}. Nothing was taken away. Change it below, or keep it.', keep: 'Keep it', costs: 'Everybody sees what things cost', costsLine: 'Cost, profit and what suppliers ask, for those without a role too. A role says it for itself.', own: 'Make your own', ready: 'Start from one of these', more: 'Or add one of these', add: 'Add', fresh: 'New role', name: 'What the role is called', icon: 'Icon', back: 'All roles', see: 'See it as', who: 'Who has it', give: 'Give it to somebody', nobody: 'Nobody has this role yet.', take: 'Take the role from', close: 'Close', tables: 'Tables', rest: 'Every other table', restLine: 'Those made later too', things: 'Everything else', pages: 'More pages', also: 'What else it may do', cuts: 'Change a price or take something off at the till', gives: 'Give roles to the people under it', givesLine: 'Never more than it holds itself', course: 'A course to finish first', courseLine: 'It stands in the first days, before the first shift', noCourse: 'None', apps: 'Work here from their own app', appsLine: 'Claude, ChatGPT or a key. Switched off, those they have end at once.', builds: 'Make tables and change their columns', passes: 'Let an order through before the part ahead is paid', drop: 'Take this role away', held: 'Somebody still has it. Give them another role first.',
    sees: 'Sees', all: 'everything', mine: 'only its own', no: 'nothing', and: 'and', read: 'only reads it', adds: 'adds to it', change: 'adds and changes', drops: 'also takes things away', columns: 'Columns', every: 'All columns', not: 'Not', free: 'sees and changes it', only: 'only sees it', hidden: 'does not see it', amounts: 'Every amount', amountsLine: 'Columns with money in them, those made later too', which: 'Whose', what: 'What it may do', mineRows: 'Rows with their name on them, or that they put in. Whoever leads a team also has those of the people in it', owner: 'Only an owner makes roles.', mineLine: 'What has their name on it', headLine: 'What has their name on it. Whoever leads a team also has what is on the people in it', shared: 'only what is shared with it', sharedLine: 'Pages somebody shared with them by name or by this role, those everybody is asked to read, and their own', under: 'Those of the people under them', daily: 'Daily menu', dailyLine: 'Pages shown first for this job (up to 7). Every other open page stays under More. Leave none picked to keep the default menu.', dailyReset: 'Use default menu' },
  { roles: 'Vai trò', line: 'Vai trò cho biết một người xem được gì và được sửa gì. Ai không có vai trò thì xem được việc hằng ngày: khách hàng, và đơn hàng kèm hoá đơn của đơn. Các hoá đơn khác, giờ làm và lương thì chỉ xem được phần của mình, và không xem được giá vốn. Chủ luôn xem được mọi thứ.', none: 'Chưa có vai trò nào. Mọi người làm ở đây xem được việc hằng ngày: khách hàng, và đơn hàng kèm hoá đơn của đơn. Các hoá đơn khác, giờ làm và lương thì chỉ xem được phần của mình, và không xem được giá vốn. Chủ luôn xem được mọi thứ.', look: 'Xem được nhiều hơn một vai trò mới cùng loại. Hãy xem lại.', beyond: 'Xem được nhiều hơn một vai trò mới cùng loại: {what}. Chưa quyền nào bị bỏ. Hãy sửa ở dưới, hoặc giữ nguyên.', keep: 'Giữ nguyên', costs: 'Mọi người xem được giá vốn', costsLine: 'Giá vốn, lợi nhuận và giá nhà cung cấp, cả với người không có vai trò. Ai có vai trò thì theo vai trò đó.', own: 'Tự tạo', ready: 'Bắt đầu từ một mẫu', more: 'Hoặc thêm một mẫu', add: 'Thêm', fresh: 'Vai trò mới', name: 'Tên vai trò', icon: 'Biểu tượng', back: 'Tất cả vai trò', see: 'Xem như', who: 'Ai giữ vai trò này', give: 'Giao cho ai đó', nobody: 'Chưa ai giữ vai trò này.', take: 'Bỏ vai trò của', close: 'Đóng', tables: 'Bảng', rest: 'Mọi bảng khác', restLine: 'Cả những bảng tạo sau này', things: 'Những mục khác', pages: 'Các trang khác', also: 'Còn được làm gì', cuts: 'Đổi giá hoặc giảm giá tại quầy', gives: 'Giao vai trò cho cấp dưới', givesLine: 'Không vượt quá quyền của chính mình', course: 'Khoá học phải xong trước', courseLine: 'Nằm trong những ngày đầu, trước ca đầu tiên', noCourse: 'Không có', apps: 'Làm việc từ ứng dụng của mình', appsLine: 'Claude, ChatGPT hoặc một khoá. Khi tắt, tất cả bị ngắt ngay.', builds: 'Tạo bảng và sửa các cột', passes: 'Cho đơn đi khi chưa nhận phần trả trước', drop: 'Xoá vai trò này', held: 'Vẫn còn người giữ. Hãy giao cho họ vai trò khác trước.',
    sees: 'Xem', all: 'tất cả', mine: 'phần của mình', no: 'không gì cả', and: 'và', read: 'chỉ đọc', adds: 'được thêm', change: 'được thêm và sửa', drops: 'được cả xoá', columns: 'Các cột', every: 'Mọi cột', not: 'Trừ', free: 'xem và sửa', only: 'chỉ xem', hidden: 'không xem', amounts: 'Mọi khoản tiền', amountsLine: 'Các cột có số tiền, cả cột tạo sau này', which: 'Của ai', what: 'Được làm gì', mineRows: 'Dòng có tên họ, hoặc do họ thêm vào. Trưởng nhóm có thêm dòng của người trong nhóm', owner: 'Chỉ chủ mới tạo được vai trò.', mineLine: 'Những gì có tên họ', headLine: 'Những gì có tên họ. Trưởng nhóm có thêm phần của người trong nhóm', shared: 'những gì được chia sẻ', sharedLine: 'Trang được chia sẻ đích danh hoặc theo vai trò này, trang mọi người cần đọc, và trang của chính họ', under: 'Của những người dưới quyền họ', daily: 'Menu hàng ngày', dailyLine: 'Các trang hiện trước cho công việc này (tối đa 7). Mọi trang khác vẫn mở được trong mục Thêm. Bỏ trống để giữ menu mặc định.', dailyReset: 'Dùng menu mặc định' },
)
const Second = late(() => import('./second.tsx'))
const ICONS: Record<RolePart, LucideIcon> = { customers: Inbox, orders: ShoppingBag, days: CalendarDays, plan: CalendarClock, hours: Clock, wages: Coins, owed: HandCoins, bills: Banknote, docs: FileText, files: Files, checks: ListTodo, numbers: ChartNoAxesCombined, screens: PanelsTopLeft, boards: Palette, jobs: Bot, outside: Globe, marketing: Megaphone }
const big = (word: string) => word[0]!.toUpperCase() + word.slice(1)

function RoleMark({ icon, size = 28 }: { icon: string; size?: number }) {
  const { name } = readGlyph(icon, 'IdCard'), id = roleMark(name)
  return id ? <Marked id={id} icon={<Glyph icon={icon} size={20} />} size={size} /> : <Glyph icon={icon} size={20} />
}
export function Roles({ id, modules }: { id?: string; modules: Module[] }) { const role = useAll('role').find((one) => one.id === id); return role ? <One key={role.id} role={role} modules={modules} /> : <Every /> }
function Every() {
  const box = useBox(), t = useT(), house = useHouse(), { lang } = house, owner = isOwner(useMe()), roles = [...useAll('role')].sort((a, z) => a.order - z.order), people = useAll('person'), ready = owner ? readyRoles(box, lang === 'vi') : []
  const open = (role: Role) => go('settings', 'roles', role.id)
  return <div className="ws-roles">
    <div className="ws-roles-top"><p>{roles.length ? t.line : t.none}</p>{owner ? <Do icon={<Plus aria-hidden="true" />} label={t.own} onClick={() => open(addRole(box, { name: t.fresh, icon: 'IdCard', opens: ['talk'], parts: {}, tables: costsHidden(box) }))} /> : null}</div>
    {owner ? <div className="ws-role-pages" data-wide=""><label><Coins aria-hidden="true" /><span>{t.costs}<small>{t.costsLine}</small></span><Switch checked={!!house.costsSeen} hideLabel label={t.costs} onCheckedChange={(on: boolean) => box.patch('house', 'house', { costsSeen: on ? true : undefined })} /></label></div> : null}
    {roles.length ? <ul className="ws-role-list">{roles.map((one) => <li key={one.id}><a href={to('settings', 'roles', one.id)}><RoleMark icon={one.icon} /><span><b>{one.name}</b><small>{roleSays(box, one, lang).join(' ')}</small>{owner && beyond(box, one).length ? <small className="text-warn">{t.look}</small> : null}</span><Faces ids={people.filter((each) => !each.left && each.roles?.includes(one.id)).map((each) => each.id)} size={28} /></a></li>)}</ul> : null}
    {owner ? <Suspense fallback={null}><Second /></Suspense> : null}
    {ready.length ? <section><h3>{roles.length ? t.more : t.ready}</h3><ul className="ws-role-list" data-ready="">{ready.map((one) => <li key={one.name}><button type="button" onClick={() => open(addRole(box, one))}><RoleMark icon={one.icon} /><span><b>{one.name}</b><small>{roleSays(box, { ...one, id: '', order: 0, by: '', at: 0 }, lang).join(' ')}</small></span><em><Plus aria-hidden="true" />{t.add}</em></button></li>)}</ul></section> : null}
  </div>
}

function One({ role, modules }: { role: Role; modules: Module[] }) {
  const look = useSeeAs()
  const box = useBox(), t = useT(), { lang } = useHouse(), owner = isOwner(useMe()), tables = [...useAll('table')].sort((a, z) => a.order - z.order), held = useAll('person').some((one) => !one.left && one.roles?.includes(role.id)), n = lang === 'vi' ? 1 : 0, courses = useAll('doc').filter((one) => one.course && !one.bin && !one.shelf && !one.only)
  const set = (part: Partial<Role>) => box.patch('role', role.id, { ...chosen(box, role, part), at: Date.now() }), opened = new Set(role.opens)
  const pagesOf = (part: RolePart) => [...Object.entries(PAGE).filter(([, of]) => of === part).map(([id]) => id), ...(part === 'customers' ? ['calls'] : part === 'owed' ? ['debts'] : [])]
  // What is on a page and the page itself are one thing to whoever sets it.
  const part = (id: RolePart, lot: Lot) => { const kept_ = id === 'bills' ? 'owed' : id === 'owed' ? 'bills' : undefined, pages = pagesOf(id), left = role.opens.filter((one) => !pages.includes(one) || (one === 'debts' && !!kept_ && lotOf(role, kept_).sees !== 'none')); set({ parts: { ...role.parts, [id]: lot }, opens: lot.sees === 'none' ? left : [...left, ...pages] }) }
  const table = (id: string, lot: TableLot) => { const next = { ...role.tables, [id]: lot }, any = Object.values(next).some((one) => one.sees !== 'none') || (role.rest?.sees ?? 'none') !== 'none', left = role.opens.filter((one) => one !== 'tables'); set({ tables: next, opens: any ? [...left, 'tables'] : left }) }
  const rest = (lot: TableLot) => set({ rest: lot, opens: lot.sees === 'none' && !Object.values(role.tables).some((one) => one.sees !== 'none') ? role.opens.filter((one) => one !== 'tables') : [...new Set([...role.opens, 'tables'])] })
  const more = modules.filter((one) => !ALWAYS.has(one.id) && one.id !== 'tables' && one.id !== 'calls' && !PAGE[one.id])
  const more_ = owner ? beyond(box, role) : []
  const dailyOpen = modules.filter((one) => !one.aside && (one.id === 'home' || opened.has(one.id)))
  const dailyPicked = (role.daily ?? []).filter((id) => dailyOpen.some((one) => one.id === id))
  const toggleDaily = (id: string, on: boolean) => {
    const next = on ? (dailyPicked.includes(id) || dailyPicked.length >= 7 ? dailyPicked : [...dailyPicked, id]) : dailyPicked.filter((each) => each !== id)
    set({ daily: next.length ? next : undefined })
  }
  return <div className="ws-role">
    <a className="ws-quiet" href={to('settings', 'roles')}><ArrowLeft aria-hidden="true" />{t.back}</a>
    <header><fieldset disabled={!owner}><PickIcon icon={role.icon} or="IdCard" label={t.icon} size={24} onPick={(icon) => set({ icon })} /><EditName value={role.name} label={t.name} placeholder={t.name} readOnly={!owner} onChange={(name) => set({ name: name || role.name })} /></fieldset>{owner ? <Do icon={<Eye aria-hidden="true" />} label={`${t.see} ${role.name}`} onClick={() => look({ role: role.id })} /> : null}</header>
    <p className="ws-role-says" aria-live="polite">{roleSays(box, role, lang).join(' ')}</p>
    {more_.length ? <p className="ws-role-beyond" role="status"><span>{fill(t.beyond, { what: joined(more_.map(({ table, fields }) => (fields ? `${table.name} (${joined(fields.map((one) => one.name), lang === 'vi')})` : table.name)), lang === 'vi') })}</span> <button type="button" className="ws-do" data-quiet="" onClick={() => set({ kept: true })}><span>{t.keep}</span></button></p> : null}
    <People role={role} owner={owner} />
    <fieldset disabled={!owner} className="ws-role-sets">
      <section><h3>{t.tables}</h3><ul className="ws-role-lots">{tables.map((one) => <li key={one.id}><Glyph icon={one.icon} size={18} /><b>{one.name}</b><Says name={one.name} lot={tableLot(role, one.id)} own={t.mineRows} onChange={(lot) => table(one.id, lot)}>{tableLot(role, one.id).sees === 'none' ? null : <Columns role={role} table={one} onChange={(lot) => table(one.id, lot)} />}</Says></li>)}
        <li><Table2 aria-hidden="true" /><b>{t.rest}<small>{t.restLine}</small></b><Says name={t.rest} lot={role.rest ?? NONE} own={t.mineRows} onChange={rest} /></li></ul></section>
      <section><h3>{t.things}</h3><ul className="ws-role-lots">{PARTS.map((id) => { const Icon = ICONS[id], lot = lotOf(role, id); return <li key={id}><Icon aria-hidden="true" /><b>{big(PART_NAMES[id]![n])}</b><Says name={PART_NAMES[id]![n]} lot={id === 'hours' && lot.sees === 'none' ? { sees: 'own' } : lot} own={id === 'wages' ? t.under : id === 'docs' ? t.sharedLine : id === 'customers' || id === 'orders' ? t.headLine : OWN.has(id) ? t.mineLine : undefined} {...(id === 'docs' ? { some: t.shared } : {})} always={id === 'hours'} onChange={(next) => part(id, next)} /></li> })}</ul></section>
      <section><h3>{t.pages}</h3><div className="ws-role-pages">{more.map((one) => <label key={one.id}>{one.icon}<span>{one.label}</span><Switch checked={opened.has(one.id)} hideLabel label={one.label} onCheckedChange={(on: boolean) => { const nextOpens = on ? [...role.opens, one.id] : role.opens.filter((id) => id !== one.id), nextDaily = on ? role.daily : role.daily?.filter((id) => id !== one.id); set({ opens: nextOpens, daily: nextDaily?.length ? nextDaily : undefined }) }} /></label>)}</div></section>
      <section className="ws-role-daily">
        <div className="ws-role-daily-head"><h3>{t.daily}{dailyPicked.length ? <small> {dailyPicked.length}/7</small> : null}</h3>{owner && dailyPicked.length ? <button type="button" className="ws-quiet" onClick={() => set({ daily: undefined })}>{t.dailyReset}</button> : null}</div>
        <p>{t.dailyLine}</p>
        <div className="ws-role-pages">{dailyOpen.map((one) => { const checked = dailyPicked.includes(one.id); return <label key={one.id}>{one.icon}<span>{one.label}</span><Switch checked={checked} disabled={!checked && dailyPicked.length >= 7} hideLabel label={`${t.daily}: ${one.label}`} onCheckedChange={(on: boolean) => toggleDaily(one.id, on)} /></label> })}</div>
      </section>
      <section><h3>{t.also}</h3><div className="ws-role-pages" data-wide=""><label><Table2 aria-hidden="true" /><span>{t.builds}</span><Switch checked={!!role.builds} hideLabel label={t.builds} onCheckedChange={(on: boolean) => set({ builds: on || undefined })} /></label><label><BadgePercent aria-hidden="true" /><span>{t.cuts}</span><Switch checked={!!role.cuts} hideLabel label={t.cuts} onCheckedChange={(on: boolean) => set({ cuts: on || undefined })} /></label><label><KeyRound aria-hidden="true" /><span>{t.gives}<small>{t.givesLine}</small></span><Switch checked={!!role.gives} hideLabel label={t.gives} onCheckedChange={(on: boolean) => set({ gives: on || undefined })} /></label><label><PackageCheck aria-hidden="true" /><span>{t.passes}</span><Switch checked={!!role.passes} hideLabel label={t.passes} onCheckedChange={(on: boolean) => set({ passes: on || undefined })} /></label>{box.source.apps ? <label><Sparkles aria-hidden="true" /><span>{t.apps}<small>{t.appsLine}</small></span><Switch checked={!!role.apps} hideLabel label={t.apps} onCheckedChange={(on: boolean) => set({ apps: on || undefined })} /></label> : null}{courses.length || role.course ? <label><GraduationCap aria-hidden="true" /><span>{t.course}<small>{t.courseLine}</small></span><Select className="ws-box" aria-label={t.course} value={role.course ?? ''} onChange={(event) => set({ course: event.target.value || undefined })}><option value="">{t.noCourse}</option>{courses.map((one) => <option key={one.id} value={one.id}>{one.title}</option>)}</Select></label> : null}</div></section>
    </fieldset>
    {owner ? <footer><button type="button" className="ws-quiet" disabled={held} onClick={() => { box.drop('role', role.id); go('settings', 'roles') }}><Trash2 aria-hidden="true" />{t.drop}</button>{held ? <small>{t.held}</small> : null}</footer> : null}
  </div>
}

/** "Sees everything and only reads it", two words of which can be pressed. */
function Says<T extends Lot>({ name, lot, own, some, always, onChange, children }: { name: string; lot: T; own?: string; /** What "its own" is called here. */ some?: string; always?: boolean; onChange: (lot: T) => void; children?: ReactNode }) {
  const t = useT(), sees = { all: t.all, own: some ?? t.mine, none: t.no }, does: Record<Doing_, string> = { read: t.read, add: t.adds, change: t.change, drop: t.drops }, doing = doingOf(lot)
  return <p data-none={lot.sees === 'none' || undefined}>{t.sees} <Fill label={`${name}: ${t.which}`} said={sees[lot.sees]} chosen={[lot.sees]} items={(['all', 'own', 'none'] as const).filter((one) => (one !== 'own' || !!own) && (one !== 'none' || !always)).map((one) => ({ id: one, label: big(sees[one]), line: one === 'own' ? own : undefined }))} onPick={(id) => onChange(id === 'none' ? { ...withDoing(lot, 'read'), sees: 'none' } : { ...(lot.sees === 'none' ? { ...lot, ...READ } : lot), sees: id as Lot['sees'] })} />
    {lot.sees === 'none' || always ? null : <> {t.and} <Fill label={`${name}: ${t.what}`} said={does[doing]} chosen={[doing]} items={DOING.map((one) => ({ id: one, label: big(does[one]) }))} onPick={(id) => onChange(withDoing(lot, id as Doing_))} /></>}{children}</p>
}
/** Which columns of a table are left out, or only looked at. */
function Columns({ role, table, onChange }: { role: Role; table: Table; onChange: (lot: TableLot) => void }) {
  const t = useT(), { lang } = useHouse(), lot = tableLot(role, table.id), hidden = hiddenOf(role, table), says: Record<Column, string> = { free: t.free, read: t.only, hidden: t.hidden }, pick = (value: Column, label: string, set: (next: Column) => void) => <Select className="ws-box" aria-label={label} value={value} onChange={(event) => set(event.target.value as Column)}>{(['free', 'read', 'hidden'] as const).map((one) => <option key={one} value={one}>{says[one]}</option>)}</Select>
  return <> <Pop label={`${table.name}: ${t.columns}`} align="end" className="ws-role-columns" trigger={<button type="button" className="ws-role-not" data-some={hidden.length > 0 || undefined}>{hidden.length ? `${t.not} ${joined(hidden.map((one) => one.name), lang === 'vi')}` : t.every}</button>}>
    <div><span><b>{t.amounts}</b><small>{t.amountsLine}</small></span>{pick(lot.money ?? 'free', t.amounts, (money) => onChange({ ...lot, money: money === 'free' ? undefined : money }))}</div>
    <ul>{table.fields.map((field) => { const Icon = FIELD_ICON[field.type]; return <li key={field.id}><Icon aria-hidden="true" /><span>{field.name}</span>{pick(columnIn(lot, field), `${table.name}, ${field.name}`, (next) => onChange({ ...lot, columns: { ...lot.columns, [field.id]: next } }))}</li> })}</ul>
  </Pop></>
}
function People({ role, owner }: { role: Role; owner: boolean }) {
  const look = useSeeAs()
  const box = useBox(), t = useT(), [turns, setTurns] = useState<{ who: string; roles: string[] }>(), all = useAll('person').filter((one) => !one.left && !one.agent), have = all.filter((one) => one.roles?.includes(role.id)), [open, setOpen] = useState(false)
  const turn = (one: Person) => { setOpen(false); setTurns({ who: one.id, roles: one.roles?.includes(role.id) ? one.roles.filter((id) => id !== role.id) : [...(one.roles ?? []), role.id] }) }
  return <section className="ws-role-people"><h3>{t.who}</h3>{have.length ? <ul>{have.map((one) => <li key={one.id}><Who person={one} size={34} /><a href={to('people', one.id)}><b>{one.name}</b><small>{one.role}</small></a>{owner ? <><button type="button" className="ws-quiet" onClick={() => look({ person: one.id })}><Eye aria-hidden="true" /><span>{t.see} {called(one, box.one('house', 'house')?.lang)}</span></button><button type="button" className="ws-tool" aria-label={`${t.take} ${one.name}`} onClick={() => turn(one)}><X aria-hidden="true" /></button></> : null}</li>)}</ul> : <p className="ws-none">{t.nobody}</p>}
    {owner ? <Pop label={t.give} open={open} onOpen={setOpen} trigger={<button type="button" className="ws-do" data-quiet=""><UserPlus aria-hidden="true" /><span>{t.give}</span></button>}>{() => <PickList label={t.give} chosen={have.map((one) => one.id)} items={all.filter((one) => !isOwner(one)).map((one) => ({ id: one.id, label: one.name, line: one.role, mark: <Who person={one} size={26} /> }))} onPick={(id) => turn(box.one('person', id)!)} />}</Pop> : null}
    <Drawer open={!!turns} onClose={() => setTurns(undefined)} title={box.one('person', turns?.who)?.name ?? ''} closeLabel={t.close}>{turns ? <TurnRoles key={turns.who} person={box.one('person', turns.who)!} start={turns.roles} onClose={() => setTurns(undefined)} /> : null}</Drawer>
  </section>
}
