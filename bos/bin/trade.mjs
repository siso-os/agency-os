#!/usr/bin/env node
// What SISO already knows about a trade, brought into a new Agency OS by itself (`new-os.mjs --trade law-firms` calls this):
//   its records, stages and roles, from its trade file (agency/factory/os/specs), or the ready-made business that does its work;
//   what it pays for today, from the Software Hub as it answers now, and which of that this system does, worked out from the parts it has.
//   node bos/bin/trade.mjs                 every trade, and what it starts from
//   node bos/bin/trade.mjs page gyms-fitness   what that trade pays for today, as the page a new system gets
//   node bos/bin/trade.mjs files           lays every trade file and ready-made business down with its example rows, without the Hub; exits 1 when one does not hold
//   node bos/bin/trade.mjs check           lays every one down and asks the Hub about each; says what does not hold, and then exits 1
//   node bos/bin/trade.mjs try booking     a booking on a site of ours lands in a business's calendar; `try sign-in` asks Code Hub's lessons of the
//                                          kit's sign-in. Both run the committed code of both sides, from any checkout; exits 1 when one does not
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const KIT = resolve(dirname(fileURLToPath(import.meta.url)), '../..'), WORKSPACE = join(KIT, 'bos/workspace/src')
/** The monorepo: what surrounds the kit, or, when the kit was unpacked by itself, what `uihub os` says it came from. */
const REPO = process.env.KIT_REPO ?? resolve(KIT, '../..'), OS = 'agency/factory/os'
const slug = (words) => words.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const git = (...args) => { try { return execFileSync('git', ['-C', REPO, ...args], { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }) } catch { return null } }
/** A file of the monorepo. Most checkouts leave some of it out, and there git hands it over. */
const file = (path) => (existsSync(join(REPO, path)) ? readFileSync(join(REPO, path), 'utf8') : git('show', `HEAD:${path}`))
const json = (path) => { const text = file(path); return text && JSON.parse(text) }

/** What only the monorepo knows: its trades, where the Software Hub is, and what else to try. A copy of the kit by itself has none of it. */
const BOOK = json(`${OS}/trades.json`) ?? {}, HUB = BOOK.software_hub ?? ''
export const trades = () => BOOK.trades ?? {}
export const tradeFile = (trade) => json(`${OS}/specs/${trade}.os.json`)
const tradeFiles = () => (existsSync(join(REPO, OS, 'specs')) ? readdirSync(join(REPO, OS, 'specs')) : (git('ls-tree', '--name-only', `HEAD:${OS}/specs`) ?? '').split('\n')).filter((name) => name.endsWith('.os.json')).map((name) => name.slice(0, -8))

// ---- A trade file, as the kit's own way to say a business (`SaidShape` in workspace/src/hands/shape.ts) ----

const TYPE = { text: 'text', longtext: 'long', int: 'number', number: 'number', money: 'money', bool: 'check', date: 'date', datetime: 'date', enum: 'choice', ref: 'link', user: 'person', url: 'url', email: 'email', phone: 'phone' }
/** Green is finished, so only a stage that ends well is green. */
const TONE = { start: () => 'neutral', open: (n) => (n % 2 ? 'info' : 'action'), done: () => 'ok', dropped: () => 'crit' }
const STAGE = { en: 'Stage', vi: 'Giai đoạn' }
/** A sum the kit can work out as well: figures of this row and of the one it points at, with + - * / and brackets. */
const PLAIN = /^[\w\s.+\-*/()]+$/, WORDS = /\b(?:else|now|today)\b|\w\s*\(/

// Private imports go straight to the settings printer. The legacy --trade
// preview below is public source code, so it can never contain private seeds.
function factorySettings(spec) {
  const reject = (path, why) => { throw new Error(path + ' ' + why) }
  const only = (part, path, keys) => {
    if (!part || typeof part !== 'object' || Array.isArray(part)) reject(path, 'needs an object.')
    for (const key of Object.keys(part)) if (!keys.includes(key)) reject(path ? path + '.' + key : key, 'cannot be carried into business settings.')
  }
  const array = (value, path) => Array.isArray(value) ? value : reject(path, 'needs a list.')
  only(spec, '', ['os', 'id', 'industry', 'name', 'locale', 'roles', 'objects', 'seed', 'packs', 'rules', 'uploads', 'own'])
  only(spec.locale, 'locale', ['language', 'currency', 'timezone'])
  const archetype = { 'retail-shop': 'retail-shop', shop: 'retail-shop', printing: 'retail-shop', agency: 'agency', 'creator-agency': 'agency' }[String(spec.industry ?? '').trim().toLowerCase()]
  if (!archetype) reject('industry', 'must be one of the supported archetypes (retail-shop or agency); other trades are parked.')
  const vi = spec.locale.currency === 'VND'
  if (archetype === 'agency' && vi) reject('locale.currency', 'cannot use VND for an agency because the Vietnam pack is disabled for agencies.')
  if (spec.locale.language !== (vi ? 'vi' : 'en')) reject('locale.language', 'does not match the country pack.')
  if (spec.locale.timezone) {
    try { new Intl.DateTimeFormat('en', { timeZone: spec.locale.timezone }) }
    catch { reject('locale.timezone', 'needs a valid IANA time zone.') }
  }
  const digits = new Intl.NumberFormat('en', { style: 'currency', currency: spec.locale.currency }).resolvedOptions().maximumFractionDigits
  const roles = array(spec.roles, 'roles').map((role, i) => {
    only(role, 'roles[' + i + ']', ['id', 'name', 'describe', 'capabilities'])
    if (role.capabilities?.length && !(role.id === 'owner' && role.capabilities.length === 1 && role.capabilities[0] === '*')) reject('roles[' + i + '].capabilities', 'needs an explicit permissions mapping.')
    return { id: role.id, name: role.name, opens: ['tables', 'yes'], tables: Object.fromEntries(array(spec.objects, 'objects').map(o => [o.id, { sees: 'all', add: true, change: true }])) }
  })
  const objects = array(spec.objects, 'objects')
  if (spec.seed) only(spec.seed, 'seed', objects.map(o => o.id))
  const tables = objects.map((obj, i) => {
    const path = 'objects[' + i + ']'
    only(obj, path, ['id','name','plural','title','fields','stages'])
    const fields = array(obj.fields, path + '.fields').map((f, j) => {
      const at = path + '.fields[' + j + ']'
      only(f, at, ['id','name','type','ref','options','sensitive','calc'])
      if (!Object.hasOwn(TYPE, f.type)) reject(at + '.type', 'is not supported.')
      const field = { id: f.id, name: f.name, type: TYPE[f.type] }
      if (f.sensitive !== undefined) field.seenBy = array(f.sensitive, at + '.sensitive')
      if (f.ref !== undefined) field.to = f.ref
      if (f.type === 'datetime') field.time = true
      if (f.options !== undefined) field.options = f.options
      if (f.calc !== undefined) {
        if (typeof f.calc !== 'string' || !PLAIN.test(f.calc) || WORDS.test(f.calc) || !['money','int','number'].includes(f.type)) reject(at + '.calc', 'needs a supported arithmetic sum.')
        field.type = 'sum'
        field.sum = f.calc.replace(/[a-z_][\w]*(?:\.[a-z_]\w*)?/gi, key => {
          const [head, tail] = key.split('.'), near = obj.fields.find(a => a.id === head)
          const end = tail ? objects.find(o => o.id === near?.ref)?.fields?.find(a => a.id === tail) : near
          if (!end || !['money','int','number'].includes(end.type)) reject(at + '.calc', 'cannot read ' + key + ' as a number.')
          return '{' + key + '}'
        })
      }
      return field
    })
    const title = fields.findIndex(f => f.id === obj.title)
    if (title < 0) reject(path + '.title', 'must name the title field.')
    fields.unshift(...fields.splice(title, 1))
    const table = { id: obj.id, name: obj.plural ?? obj.name, fields }
    if (obj.stages) {
      only(obj.stages, path + '.stages', ['states', 'transitions'])
      table.stages = array(obj.stages.states, path + '.stages.states').map(({ id, name }) => ({ id, name }))
      for (const [k, move] of array(obj.stages.transitions, path + '.stages.transitions').entries()) {
        const at = path + '.stages.transitions[' + k + ']'
        only(move, at, ['from', 'to', 'name', 'approval'])
        const stage = table.stages.find(s => s.id === move.to)
        if (!stage) reject(at + '.to', 'must name a stage.')
        if (!table.stages.some(s => s.id === move.from)) reject(at + '.from', 'must name a stage.')
        if (!move.approval) reject(at, 'has a transition rule that cannot be expressed as a stage approval.')
        only(move.approval, at + '.approval', ['roles','reason','self'])
        if (move.approval.self) reject(at + '.approval.self', 'cannot permit self approval.')
        if (stage.approveBy) reject(at, 'has multiple ways into one approval stage.')
        stage.approveBy = array(move.approval.roles, at + '.approval.roles')
        if (!stage.approveBy.length) reject(at + '.approval.roles', 'needs an approving role.')
        if (move.approval.self === false) stage.self = false // Nobody approves their own, an owner neither.
      }
    }
    if (spec.seed?.[obj.id]) table.rows = array(spec.seed[obj.id], 'seed.' + obj.id).map(row => ({
      id: row.ref, values: Object.fromEntries(Object.entries(row).filter(([key]) => key !== 'ref').map(([key, value]) => {
        const field = fields.find(f => f.id === key)
        return [key, field?.type === 'link' ? [String(value).replace(/^@/, '')] : field?.type === 'money' && typeof value === 'number' ? value / 10 ** digits : value]
      })),
    }))
    return table
  })
  const defaultPacks = archetype === 'retail-shop' ? { vietnam: vi, shop: true } : { vietnam: false, shop: false }
  const packs = spec.packs ?? defaultPacks
  if (archetype === 'agency' && (packs.shop === true || packs.vietnam === true)) reject('packs', 'cannot enable shop or vietnam packs for an agency.')
  return {
    version: 1,
    business: { name: spec.name, kind: spec.industry, currency: spec.locale.currency },
    packs,
    ...(spec.locale.timezone ? { locale: { lang: spec.locale.language, zone: spec.locale.timezone } } : {}),
    ...(spec.uploads !== undefined ? { uploads: spec.uploads } : {}),
    ...(spec.own !== undefined ? { own: spec.own } : {}),
    ...(spec.rules !== undefined ? { rules: spec.rules } : {}),
    roles,
    tables,
  }
}

/** `kept` is laid down as any ready-made business is. `left` is what it cannot hold yet, for the page that says so. */
export function fromFile(spec, { now = Date.now(), settings = false } = {}) {
  if (settings) return factorySettings(spec)
  const lang = spec.locale.language === 'vi' ? 'vi' : 'en', left = { sums: [], secret: [] }, digits = new Intl.NumberFormat('en', { style: 'currency', currency: spec.locale.currency }).resolvedOptions().maximumFractionDigits
  const of = new Map(spec.objects.map((one) => [one.id, one])), role = new Map(spec.roles.map((one) => [one.id, one.name])), called = new Map(), used = new Set()
  /** What each field is called here: no two alike in one table. */
  const naming = (object) => { const had = new Set([STAGE[lang].toLowerCase()]), names = new Map(); for (const field of object.fields) { let said = field.name.trim(), n = 2; while (had.has(slug(said) || said.toLowerCase())) said = `${field.name.trim()} ${n++}`; had.add(slug(said) || said.toLowerCase()); names.set(field.id, said) } return names }
  for (const object of spec.objects) { let said = object.plural || object.name; if (used.has(slug(said))) said = object.name; used.add(slug(said)); called.set(object.id, { table: said, fields: naming(object) }) }
  // Public previews report every omitted private field and unsupported sum.
  const secret = (field) => (field.sensitive?.length ? true : false), here = (object, id) => { const field = object?.fields.find((one) => one.id === id); return field && !secret(field) ? field : undefined }
  function sum(object, field, seen = []) {
    if (typeof field.calc !== 'string' || !PLAIN.test(field.calc) || WORDS.test(field.calc) || !['int', 'number', 'money'].includes(field.type) || seen.includes(field.id)) return null
    let whole = true
    const words = field.calc.replace(/[a-z_][\w]*(?:\.[a-z_]\w*)?/gi, (path) => {
      const [first, then] = path.split('.'), near = here(object, first), far = then && near?.type === 'ref' ? here(of.get(near.ref), then) : undefined, end = then ? far : near
      if (!end || !['int', 'number', 'money'].includes(end.type) || (end.calc && !sum(then ? of.get(near.ref) : object, end, [...seen, field.id]))) whole = false
      return then && near ? `{${called.get(object.id).fields.get(first)}.${called.get(near.ref)?.fields.get(then)}}` : `{${called.get(object.id).fields.get(first)}}`
    })
    return whole ? words : null
  }
  const tables = spec.objects.map((object) => {
    const names = called.get(object.id).fields, due = spec.today?.due?.find((one) => one.object === object.id)?.field, title = object.fields.find((one) => one.id === object.title), kept = []
    for (const field of [title, ...object.fields.filter((one) => one !== title)]) {
      const label = names.get(field.id), worked = field.calc ? sum(object, field) : undefined
      if (secret(field)) left.secret.push({ table: called.get(object.id).table, field: label, who: field.sensitive.map((one) => role.get(one) ?? one) })
      else if (field.calc && !worked) left.sums.push({ table: called.get(object.id).table, field: label })
      else kept.push({ field, said: { name: label, type: worked ? 'sum' : TYPE[field.type] ?? 'text', ...(worked ? { sum: worked } : {}), ...(field.type === 'enum' ? { choices: field.options.map((one) => one.name) } : {}), ...(field.type === 'ref' ? { to: called.get(field.ref).table } : {}), ...(field.type === 'datetime' ? { time: true } : {}), ...(field.id === due ? { deadline: true } : {}) } })
    }
    const states = object.stages?.states ?? [], fields = kept.map((one) => one.said), day = kept.find(({ field }) => field.id === due) ?? kept.find(({ field }) => ['date', 'datetime'].includes(field.type) && !field.calc)
    if (states.length) fields.splice(1, 0, { name: STAGE[lang], type: 'choice', choices: states.map((one, n) => `${one.name}:${(TONE[one.kind] ?? TONE.open)(n)}`) })
    const views = states.length ? [{ name: lang === 'vi' ? 'Tất cả' : 'Everything', as: 'grid' }, { name: lang === 'vi' ? 'Theo giai đoạn' : 'By stage', as: 'board', group: STAGE[lang] }, ...(day ? [{ name: lang === 'vi' ? 'Lịch' : 'Calendar', as: 'calendar', date: day.said.name }] : [])] : undefined
    return { name: called.get(object.id).table, one: object.name, icon: object.icon?.replaceAll('-', ''), fields, ...(views ? { views } : {}), rows: rowsOf(object, kept, states) }
  })
  function rowsOf(object, kept, states) {
    const DAY = 86_400_000, titles = new Map(spec.objects.flatMap((one) => (spec.seed?.[one.id] ?? []).map((row) => [row.ref, row[one.title]])))
    const when = (said, hour) => { const at = /^([+-]\d+)([dh])$/.exec(said), on = at ? new Date(now + Number(at[1]) * (at[2] === 'd' ? DAY : DAY / 24)) : new Date(said); return Number.isNaN(on.getTime()) ? undefined : on.toISOString().slice(0, hour ? 16 : 10) }
    /** An example that does not fit its own field is a mistake in the trade file, and is said, not dropped. */
    const sure = (row, name, was, now) => { if (now === undefined) throw new Error(`${object.name}, example ${row.ref}: ${name} is “${was}”, and that does not fit`); return now }
    return (spec.seed?.[object.id] ?? []).map((row) => Object.fromEntries([
      ...(states.length && row.stage ? [[STAGE[lang], sure(row, STAGE[lang], row.stage, states.find((one) => one.id === row.stage)?.name)]] : []),
      ...kept.filter(({ field, said }) => said.type !== 'sum' && row[field.id] !== undefined && row[field.id] !== null && row[field.id] !== '').map(({ field, said }) => {
        const value = row[field.id]
        return [said.name, sure(row, said.name, value, field.type === 'money' ? value / 10 ** digits : field.type === 'enum' ? field.options.find((one) => one.id === value)?.name : field.type === 'ref' ? titles.get(String(value).slice(1)) : field.type === 'user' ? 'me' : ['date', 'datetime'].includes(field.type) ? when(value, field.type === 'datetime') : value)]
      }),
    ]))
  }
  return { kept: { made: new Date(now).toISOString().slice(0, 10), business: { name: spec.name, look: spec.look }, tables }, left, lang }
}

/** Who does what, who has to say yes and what stays with a person: all of it written down, none of it held to by the system yet. */
export function rulesPage(spec, left, lang) {
  const t = (en, vi) => (lang === 'vi' ? vi : en), role = new Map(spec.roles.map((one) => [one.id, one.name])), list = (all) => all.map((one) => `- ${one}`)
  const asks = spec.objects.flatMap((object) => (object.stages?.transitions ?? []).filter((one) => one.approval).map((one) => `**${object.name}, ${one.name}**: ${one.approval.roles.map((id) => role.get(id) ?? id).join(', ')}. ${one.approval.self === false ? t('Never whoever asks for it. ', 'Không phải người đề nghị. ') : ''}${one.approval.reason ?? ''}`.trim()))
  const byTable = (all, say) => [...Map.groupBy(all, (one) => one.table)].map(([table, some]) => `**${table}**: ${some.map(say).join(', ')}`)
  const part = (title, about, lines) => (lines.length ? [`## ${title}`, ...(about ? [about] : []), ...list(lines)] : [])
  return { id: 'trade-rules', icon: 'UsersRound:info', title: t('Who does what here', 'Ai làm việc gì ở đây'), words: [
    `! warn TriangleAlert | ${t('These are the rules of the trade as we know them. This system does not hold anybody to them yet: people keep to them, or you make an automation.', 'Đây là quy tắc của ngành theo hiểu biết của chúng tôi. Hệ thống chưa tự giữ các quy tắc này: mọi người tự làm theo, hoặc bạn tạo tự động hoá.')}`,
    ...part(t('Roles', 'Vai trò'), t('Write the role on each person’s page under People. An owner may change everything; everybody else who works here is a member.', 'Ghi vai trò ở trang của từng người trong mục Mọi người. Chủ được sửa mọi thứ; những người khác là thành viên.'), spec.roles.map((one) => `**${one.name}**: ${one.describe}`)),
    ...part(t('Somebody has to say yes', 'Cần có người đồng ý'), '', asks),
    ...part(t('Left out, because only some may see it', 'Đã bỏ ra, vì chỉ một số người được xem'), t('Everybody who works here reads a table, so these are not in one. Add them if that is all right with you.', 'Ai làm ở đây cũng đọc được bảng, nên các mục này không có trong bảng. Hãy thêm vào nếu bạn thấy ổn.'), byTable(left.secret, (one) => `${one.field} (${one.who.join(', ')})`)),
    ...part(t('Not worked out by itself yet', 'Chưa tự tính'), t('Add each as a field that is worked out, or leave it.', 'Thêm từng mục thành trường tự tính, hoặc bỏ qua.'), byTable(left.sums, (one) => one.field)),
    ...part(t('The system never decides', 'Hệ thống không bao giờ tự quyết'), '', spec.authorities ?? []),
  ].join('\n') }
}

// ---- What it pays for today, and which of that this system does ----

/** The Hub's kinds of software this kit does, whole or in part, by the Hub's own names. A line counts only while its files are in the app and its
 *  places stand in the menu, so a part that goes away stops counting by itself. What is not here is not done. */
export const DOES = {
  'calendar-booking': { places: ['calendar', 'outside'], files: ['booking/book.ts', 'calendar/calendar.tsx'], en: 'customers pick a free time on your own page, and it stands in Calendar', vi: 'khách chọn giờ trống trên trang của bạn, và lịch hẹn vào thẳng Lịch' },
  invoicing: { places: ['money'], files: ['money/money.tsx', 'money/paper.tsx'], en: 'invoices you send and bills to pay, under Money. It does not take the payment', vi: 'hoá đơn gửi đi và hoá đơn phải trả, ở mục Tiền. Chưa nhận thanh toán' },
  'project-management': { places: ['tables', 'calendar'], files: ['tables/tables.tsx', 'mine/work.ts'], en: 'tasks and jobs as a table, a board or a calendar, and each person’s own day', vi: 'công việc dạng bảng, thẻ hoặc lịch, và ngày của từng người' },
  inventory: { places: ['tables'], files: ['stock/stock.ts', 'stock/shelf.ts'], en: 'a table can count its own stock and say when to order', vi: 'một bảng có thể tự đếm tồn kho và báo khi cần đặt hàng' },
  'shift-scheduling': { places: ['rota', 'time'], files: ['rota/rota.tsx', 'time/time.tsx'], en: 'who works when, hours worked and days off', vi: 'ai làm khi nào, giờ làm và ngày nghỉ' },
  'team-chat': { places: ['talk'], files: ['talk/talk.tsx'], en: 'rooms, threads and files, under Chat', vi: 'phòng, luồng trả lời và tệp, ở mục Trò chuyện' },
  crm: { part: true, places: ['tables', 'inbox'], files: ['tables/tables.tsx', 'inbox/inbox.tsx'], en: 'customers in a table and what they write in Inbox. It does not read your email', vi: 'khách trong bảng và tin nhắn của họ ở Hộp thư. Chưa đọc email của bạn' },
  'document-management': { part: true, places: ['docs', 'files'], files: ['docs/docs.tsx', 'files/files.tsx'], en: 'pages and files you can search. It does not read scans', vi: 'trang và tệp tìm được. Chưa đọc bản quét' },
  'website-builder': { part: true, places: ['outside'], files: ['outside/front.tsx'], en: 'one front page with what you offer, and forms. Not a whole website', vi: 'một trang chính với dịch vụ của bạn, và biểu mẫu. Chưa phải cả website' },
  'surveys-forms': { part: true, places: ['outside'], files: ['outside/form.tsx'], en: 'a form anybody can fill in, straight into a table', vi: 'biểu mẫu ai cũng điền được, vào thẳng bảng' },
  'video-meetings': { part: true, places: ['talk'], files: ['server/air.ts'], en: 'calls inside Chat, for the people who work here', vi: 'gọi ngay trong Trò chuyện, cho người làm ở đây' },
}
/** `places`: what stands in the menu, when not everything does. */
export function does(job, { has = (path) => existsSync(join(WORKSPACE, path)), places } = {}) {
  const one = DOES[job]
  return one && one.files.every(has) && (!places || one.places.every((place) => places.includes(place))) ? one : undefined
}
const askHub = async (path) => { const got = await fetch(`${HUB}/api/${path}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(8_000) }); if (got.status === 404) return null; if (!got.ok) throw new Error(`${HUB}/api/${path} said ${got.status}`); return got.json() }

/** The Hub's stack for a trade as a page: what this does, what it does in part, and what to keep paying for. */
export function paysPage(stack, { lang, now = Date.now(), sold, ...app } = {}) {
  const t = (en, vi) => (lang === 'vi' ? vi : en), day = new Intl.DateTimeFormat(lang === 'vi' ? 'vi-VN' : 'en-GB', { dateStyle: 'long', timeZone: 'UTC' }).format(now), names = (all) => all.slice(0, 4).map((one) => one.n).join(', ')
  const rows = stack.every_business_like_it.map((job) => ({ job, does: does(job.id, app) })), whole = rows.filter((one) => one.does && !one.does.part), some = rows.filter((one) => one.does?.part), none = rows.filter((one) => !one.does)
  const open = (job) => (job.best && job.status !== 'none' ? ` ${t('Free and open', 'Miễn phí, mã nguồn mở')}: ${job.best.n} (${HUB.slice(8)}/software/${job.best.id}).` : ''), line = (job, more) => `- **${job.n}**${job.top?.length ? ` (${names(job.top)})` : ''}${more}`
  const part = (title, about, lines) => (lines.length ? [`## ${title}`, ...(about ? [about] : []), ...lines] : [])
  return { id: 'trade-pays', icon: 'Receipt:action', title: t('What this trade pays for today', 'Ngành này đang trả tiền cho những gì'), does: whole.length, of: rows.length, words: [
    `! info Info | ${t(`${stack.name}, from our Software Hub on ${day}: ${stack.page.slice(8)}. Of the ${rows.length} kinds of software every business like it pays for, this system does ${whole.length} and a part of ${some.length} more. That was worked out from the parts it was made with.`, `${stack.name}, theo Software Hub của chúng tôi ngày ${day}: ${stack.page.slice(8)}. Trong ${rows.length} loại phần mềm mà doanh nghiệp như vậy trả tiền, hệ thống này làm được ${whole.length} và một phần của ${some.length} loại nữa. Tính từ những phần có trong hệ thống lúc tạo.`)}`,
    ...part(t('This system does it', 'Hệ thống này làm được'), '', whole.map(({ job, does }) => line(job, `: ${does[lang === 'vi' ? 'vi' : 'en']}.`))),
    ...part(t('It does a part of it', 'Làm được một phần'), '', some.map(({ job, does }) => line(job, `: ${does[lang === 'vi' ? 'vi' : 'en']}.`))),
    ...part(t('It does not do it yet: keep what you have', 'Chưa làm được: hãy giữ phần mềm đang dùng'), '', none.map(({ job }) => line(job, `.${open(job)}`))),
    ...part(t('Made for this trade alone', 'Làm riêng cho ngành này'), t('Nobody has checked these against this system, so none is counted. Keep yours until you have tried it.', 'Chưa ai so sánh các phần mềm này với hệ thống, nên không tính. Hãy giữ phần mềm của bạn đến khi đã thử.'), [...stack.only_this_trade.map((job) => line(job, `.${open(job)}`)), ...(sold && stack.sold_for_it?.length ? [`- ${t('Also sold to this trade', 'Cũng được bán cho ngành này')}: ${stack.sold_for_it.slice(0, 6).map((one) => one.n).join(', ')}.`] : [])]),
  ].join('\n') }
}

// ---- What `new-os.mjs` asks ----

/** The trade somebody means: by our name for it, by a ready-made business, or by any name the Hub has a stack for. */
export function meant(said, all = trades()) {
  const want = slug(said), same = (one) => one && (one === want || one.replace(/s$/, '') === want.replace(/s$/, ''))
  const id = Object.keys(all).find(same) ?? Object.keys(all).find((one) => same(all[one].as) || same(all[one].hub))
  return id ? { id, ...all[id] } : { id: want, hub: want, guess: true }
}
/** What a new business starts with for its trade: `as` and `kept` for its tables, `pages` for Docs, and `told`, a line for whoever asked. */
export async function start(said, { lang = 'en', places, own = true, ask = askHub } = {}) {
  const trade = meant(said), told = [], pages = [], spec = own && !trade.guess ? tradeFile(trade.id) : null
  if (trade.not) throw new Error(`--trade ${trade.id}: ${trade.not}`)
  let brings = trade.as && own ? { as: trade.as } : {}, stack = null, down = false
  if (spec && (spec.locale.language === lang || !trade.as)) {
    const { kept, left } = fromFile(spec), rules = rulesPage(spec, left, lang)
    for (const field of [...left.secret, ...left.sums]) told.push('Public preview omits ' + field.table + '.' + field.field + '. Use --settings for a checked private import.')
    brings = { as: trade.id, kept, lang: spec.locale.language }; pages.push(rules)
    told.push(`${kept.tables.length} tables, their stages and ${spec.roles.length} roles from our file for ${trade.id}${spec.locale.language === lang ? '' : ` (it is in ${new Intl.DisplayNames('en', { type: 'language' }).of(spec.locale.language)})`}`)
  } else if (brings.as) told.push(`the ready-made ${brings.as}${spec ? ` (our own file for ${trade.id} is in ${new Intl.DisplayNames('en', { type: 'language' }).of(spec.locale.language)}: --lang ${spec.locale.language} takes it)` : ''}`)
  if (trade.hub) try { stack = await ask(`industries/${trade.hub}`) } catch { down = true }
  if (stack) { const page = paysPage(stack, { lang, places, sold: trade.sold }); pages.push(page); told.push(`the page of what is paid for today in “${stack.name}”: this system does ${page.does} of those ${page.of} by itself`) }
  else if (down) told.push(`NOT what it pays for: the Software Hub did not answer. Later: ${process.env.KIT_CALLED ? `${process.env.KIT_CALLED} trade` : 'node bos/bin/trade.mjs'} page ${trade.id}`)
  else if (trade.guess) throw new Error(`--trade ${said}: we have nothing for it. Ours: ${Object.entries(trades()).filter(([, one]) => !one.not).map(([id]) => id).join(', ')}. Any of the Software Hub's 3,600 trades by its id also works: ${HUB}/api/search?q=${encodeURIComponent(said)}`)
  return { ...brings, pages, told, trade: trade.id }
}

// ---- By itself, and the check ----

/** Every industry with a pack, as committed: a checkout may leave some of them off the disk. */
const packs = () => (git('ls-tree', '-r', '-d', '--name-only', 'HEAD', 'agency/industries/') ?? '').split('\n').map((one) => /^agency\/industries\/([^/]+)\/pack$/.exec(one)?.[1]).filter(Boolean)
const startsFrom = (id, one) => (one.not ? 'not' : tradeFile(id) ? 'file' : one.as ? 'ready' : one.hub ? 'page' : 'nothing')

/** Every trade file, and every ready-made business a trade starts from, laid down in the kit's own code with its example rows: what is out of place. Needs no network. */
export async function files(ids = tradeFiles(), all = trades()) {
  const wrong = ids.filter((id) => !all[id]).map((id) => `${id}: it has a trade file and no line in ${OS}/trades.json`), { lay } = await import('./lay.mjs')
  if (!ids.length) wrong.push(`${OS}/specs: no trade files found`)
  for (const id of ids) {
    try { const { kept } = fromFile(tradeFile(id)), { held, faults } = await lay(kept, { rows: true }); if (held.table.length <= kept.tables.length) wrong.push(`${id}: ${kept.tables.length} tables in its file, ${held.table.length - 1} in the app`); if (!held.row?.length) wrong.push(`${id}: its example rows did not arrive`); wrong.push(...faults.slice(0, 3).map((one) => `${id}: ${one}`)) } catch (error) { wrong.push(`${id}: ${error.message}`) }
  }
  const ready = [...new Set(Object.values(all).map((one) => one.as).filter(Boolean))].filter((as) => existsSync(join(WORKSPACE, `ready/all/${as}.json`)))
  for (const as of ready) { const { faults } = await lay(JSON.parse(readFileSync(join(WORKSPACE, `ready/all/${as}.json`), 'utf8')), { rows: true }); wrong.push(...faults.slice(0, 3).map((one) => `the ready-made ${as}: ${one}`)) }
  return { wrong, told: `${ids.length} trade files and ${ready.length} ready-made businesses start the Agency OS kit.` }
}
export async function check({ ask = askHub, all = trades(), have = packs() } = {}) {
  const wrong = [], count = Object.groupBy(have, (id) => (all[id] ? startsFrom(id, all[id]) : 'missing'))
  if (!have.length) wrong.push('agency/industries: no packs found')
  for (const id of count.missing ?? []) wrong.push(`${id}: it has a pack and no line in ${OS}/trades.json`)
  const jobs = await ask('jobs').then((got) => new Set(got.map((one) => one.id)), () => null)
  if (!jobs) wrong.push('the Software Hub does not answer')
  for (const [job, one] of Object.entries(DOES)) { if (jobs && !jobs.has(job)) wrong.push(`${job}: the Hub has no such kind of software any more (DOES in trade.mjs)`); if (!does(job)) wrong.push(`${job}: this kit has lost ${one.files.filter((path) => !existsSync(join(WORKSPACE, path))).join(', ')}`) }
  let covered = 0
  await Promise.all(Object.entries(all).filter(([, one]) => !one.not).map(async ([id, one]) => {
    if (one.as && !existsSync(join(WORKSPACE, `ready/all/${one.as}.json`))) wrong.push(`${id}: the kit has no ready-made ${one.as}`)
    if (one.hub && jobs) { const stack = await ask(`industries/${one.hub}`).catch(() => null); if (!stack?.every_business_like_it?.length) wrong.push(`${id}: the Hub says nothing for ${one.hub}`); else { covered++; if (!paysPage(stack, { lang: 'en' }).words.includes(stack.every_business_like_it[0].n)) wrong.push(`${id}: its page leaves out what the Hub says`) } }
  }))
  wrong.push(...(await files(tradeFiles(), all)).wrong)
  const n = (key) => count[key]?.length ?? 0
  return { wrong, told: `${have.length} industry packs: ${n('file')} start a working app from their own file, ${n('ready')} from a ready-made business near it, ${n('page')} an empty one with the page of what they pay for, ${n('nothing') + n('not')} nothing. The Hub answered for ${covered} trades.` }
}

/** What else comes to a system from outside the kit, tried on the committed code of both sides: most checkouts hold only some of it. */
export function tryOut(name) {
  const { about, ...tries } = BOOK.tries ?? {}, one = tries[name]
  if (!one) throw new Error(`try one of: ${Object.keys(tries).join(', ')}`)
  const at = mkdtempSync(join(tmpdir(), 'bos-try-'))
  try {
    const both = execFileSync('git', ['-C', REPO, 'archive', 'HEAD', ...one.on], { maxBuffer: 1 << 28 })
    execFileSync('tar', ['-x', '-C', at], { input: both })
    const { status, stdout } = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', '--test', '--test-reporter=tap', join(at, one.test)], { encoding: 'utf8' }), many = Number(/^# pass (\d+)/m.exec(stdout)?.[1] ?? 0)
    return { wrong: status === 0 && many ? [] : [...stdout.matchAll(/^\s*not ok \d+ - (.*)$/gm)].map(([, said]) => said).concat(many ? [] : 'nothing ran'), told: `${name}: ${many} of its tries work.` }
  } finally { rmSync(at, { recursive: true, force: true }) }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const [what, ...rest] = process.argv.slice(2)
  try {
    if (what === 'check' || what === 'files' || what === 'try') { const { wrong, told } = await { check, files, try: () => tryOut(rest[0] ?? '') }[what](); console.log(told); for (const one of wrong) console.error(`WRONG  ${one}`); process.exitCode = wrong.length ? 1 : 0 }
    else if (what === 'page' && rest[0]) { const { pages } = await start(rest.join(' ')); console.log(pages.map((one) => `# ${one.title}\n${one.words}`).join('\n\n')) }
    else { const say = { file: 'its own file', ready: 'the ready-made ', page: 'an empty system', nothing: 'an empty system, and the Hub has no page for it', not: 'not started here: ' }; for (const [id, one] of Object.entries(trades())) { const from = startsFrom(id, one); console.log(`  ${id.padEnd(34)}${say[from]}${from === 'ready' ? one.as : from === 'not' ? one.not : ''}`) } console.log(`\nStart one: ${process.env.KIT_CALLED ? `${process.env.KIT_CALLED} new` : 'node bos/bin/new-os.mjs'} ../quay --trade law-firms`) }
  } catch (error) { console.error(`trade: ${error.message}`); process.exitCode = 1 }
}
