#!/usr/bin/env node
// Turns Baserow's table templates (MIT, backend/templates/*.json) into the workspace's own: src/templates/kept/<id>.json, and the list
// the gallery reads. Links between tables, formulas, views and a few example rows come along; pictures, passwords and helper
// columns do not. Dates are kept as days from a Monday, so the examples always stand around today.
//   node bos/bin/templates.mjs <folder of json> <commit they were read at>
import { mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PICKED } from './templates-picked.mjs'

const MOST = 14, LINES = 42, LONG = 280, DAY = 86_400_000
const bared = (text) => text.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}\u{20E3}]/gu, '')
const SPELL = { Vechicle: 'Vehicle', vechicle: 'vehicle', Treshold: 'Threshold', treshold: 'threshold', suggesion: 'suggestion', occurence: 'occurrence' }
/** Nobody's real address or site. */
const scrub = (text) => text.replace(/[\w.+-]+@[\w-]+\.[\w.]*\w/g, 'hello@example.com').replace(/https?:\/\/[\w.-]+/g, 'https://example.com')
/** Rows nobody would show a customer. */
const SKIP = /^(test|asdf|foo|todo)\b|weapon|defen[cs]e|warfare|missile|military|naval|surveillance|border control/i
const clean = (text) => scrub(bared(String(text ?? ''))).replace(/[Vv]echicle|[Tt]reshold|suggesion|occurence/g, (word) => SPELL[word]).replace(/\s+/g, ' ').replace(/^[\s:|·-]+|\s+$/g, '').trim()
const STATUS = /status|stage|state|progress|phase|result|outcome|approv|condition|decision/i, DONE = /^(done|complete|completed|closed won|won|approved|paid|delivered|finished|resolved|passed|pass|hired|published|signed|achieved|goal reached|fulfilled|closed|yes|active|received|ok|on track|accepted|confirmed|success|successful)\b/i, BAD = /^(blocked|lost|closed lost|rejected|overdue|failed|fail|cancelled|canceled|declined|off track|critical|high|urgent|late|expired|denied|no show|stuck)\b/i
const tone = (color, label, status) => (status && DONE.test(label) ? 'ok' : BAD.test(label) ? 'crit' : /gray/.test(color) ? 'neutral' : /green/.test(color) ? (status ? 'info' : 'ok') : /cyan/.test(color) ? 'info' : /blue|purple/.test(color) ? 'action' : /red|pink/.test(color) ? (status ? 'crit' : 'warn') : 'warn')
const ICONS = [[/employee|staff|people|contact|team|member|customer|client|patient|student|guest|candidate|applicant|interviewee|user|owner|nurse|volunteer|speaker|attendee|donor|creator|author|partner|writer|person|manager|driver|agent|tenant|passenger|recruit|freelancer|talent/i, 'Users'], [/doctor|provider|interviewer|teacher|instructor|inspector/i, 'BadgeCheck'], [/compan|organi[sz]ation|supplier|vendor|department|building|account|dealership|establishment|unit|brand|hospital|agenc/i, 'Building2'], [/task|to-?do|checklist|action|step/i, 'ListTodo'], [/project|program|initiative|sprint|release|epic/i, 'Rocket'], [/goal|objective|key result|target|okr/i, 'Target'], [/order|purchase|cart/i, 'ShoppingBag'], [/invoice|bill|receipt|expense|payment|payroll|cost|transaction|salar|reimburs/i, 'Receipt'], [/budget|fund|grant|finance|financial|revenue|donation|investment/i, 'Banknote'], [/deal|opportunit|pipeline|contract|agreement|partie/i, 'Handshake'], [/product|item|inventory|stock|part|material|equipment|asset|hardware|textbook|sample|shipment|package/i, 'Package'], [/meeting|event|booking|reservation|appointment|schedule|shift|calendar|visit|showing|period|leave|day off|holiday|session/i, 'CalendarDays'], [/vehicle|car|truck|deliver|move|moving|route/i, 'Truck'], [/propert|house|room|apartment|venue|home/i, 'Home'], [/location|office|station|place|area|region|cit(y|ies)|destination|site|market/i, 'Map'], [/polic|document|report|note|minute|procedure|record|submission|form|application/i, 'FileText'], [/risk|incident|violation|complian|audit|inspection|control/i, 'ShieldCheck'], [/bug|issue|defect|repair|maintenance|service|replacement|call-?out/i, 'Wrench'], [/campaign|advert|promotion|marketing/i, 'Megaphone'], [/email|newsletter/i, 'Mail'], [/call|phone/i, 'Phone'], [/feedback|review|response|answer|survey|comment|question|interview/i, 'MessageCircle'], [/idea|feature|insight|experiment|hypothes/i, 'Lightbulb'], [/test|lab|exam|result/i, 'FlaskConical'], [/dish|menu|meal|recipe|ingredient|food|table/i, 'Utensils'], [/drink|beverage|cup|coffee/i, 'Coffee'], [/course|class|lesson|training|workshop|skill|subject|curricul|program/i, 'GraduationCap'], [/book|article|post|episode|chapter|blog/i, 'BookOpen'], [/medicine|medication|vaccine|allerg|prescription|diagnos|symptom|treatment|vital/i, 'Heart'], [/categor|tag|type|status|level|theme|topic|platform|channel|source|speciali/i, 'Tag'], [/metric|kpi|score|number|statistic|performance|rating/i, 'BarChart3'], [/file|image|photo|media|video/i, 'Image'], [/award|badge|achievement/i, 'Trophy']]
const TINT = ['action', 'ok', 'info', 'warn', 'crit']
const one = (name) => { const last = /(\w+)$/.exec(name)?.[1] ?? name, single = /ies$/i.test(last) ? last.replace(/ies$/i, 'y') : /(ss|sh|ch|x)es$/i.test(last) ? last.replace(/es$/i, '') : /ss$|us$|is$|news$/i.test(last) ? last : last.replace(/s$/i, ''); return name.slice(0, name.length - last.length) + ({ People: 'Person', Staff: 'Staff member', Statu: 'Status' }[single] ?? single) }

/** Baserow's formulas, read and said again in ours. Null: ours has no words for it. */
function said(text, paths) {
  const tokens = text.match(/'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|\d+(?:\.\d+)?|[A-Za-z_]\w*|<=|>=|!=|&&|\|\||[-+*/=<>(),]|\S/g) ?? []
  let at = 0
  const quote = (token) => token.slice(1, -1).replace(/\\(.)/g, '$1'), stop = () => { throw new Error('no words for it') }
  const NAME = { sum: 'SUM', avg: 'AVG', min: 'MIN', max: 'MAX', count: 'COUNT', abs: 'ABS', ceil: 'UP', floor: 'DOWN', upper: 'UPPER', lower: 'LOWER', length: 'LENGTH', left: 'LEFT', right: 'RIGHT', and: 'AND', or: 'OR', not: 'NOT', isblank: 'EMPTY', is_null: 'EMPTY', year: 'YEAR', month: 'MONTH', mod: 'REST', today: 'TODAY', contains: 'HAS', round: 'ROUND', join: 'JOIN', if: 'IF', int: 'DOWN', trunc: 'DOWN', day: 'DAY', least: 'MIN', greatest: 'MAX' }
  const SAME = { equal: '=', not_equal: '!=', greater_than: '>', less_than: '<', greater_than_or_equal: '>=', less_than_or_equal: '<=', add: '+', minus: '-', multiply: '*', divide: '/' }, HOLD = { '||': 0, '&&': 0, '=': 1, '!=': 1, '<': 1, '>': 1, '<=': 1, '>=': 1, '&': 2, '+': 3, '-': 3, '*': 4, '/': 4 }
  const wrap = (node, least) => (node.hold < least ? `(${node.text})` : node.text), pair = (sign, a, z) => (z.days !== undefined && a.text !== undefined && '+-'.includes(sign) ? move(a, sign === '-' ? -1 : 1, z) : a.text === undefined || z.text === undefined ? stop() : { text: `${wrap(a, HOLD[sign])} ${sign} ${wrap(z, HOLD[sign] + 1)}`, hold: HOLD[sign] })
  const whole = (least = -1) => {
    let left = piece()
    for (;;) { const sign = tokens[at]; if (!(sign in HOLD) || sign === '&' || HOLD[sign] <= least) return left; at++; const right = whole(HOLD[sign]); left = sign === '&&' || sign === '||' ? { text: `${sign === '&&' ? 'AND' : 'OR'}(${left.text}, ${right.text})`, hold: 9 } : pair(sign, left, right) }
  }
  const move = (from, way, by) => (by.months ? { text: `MONTHS(${from.text}, ${way * by.months})`, hold: 9 } : { text: `${wrap(from, 3)} ${way * by.days < 0 ? '-' : '+'} ${Math.abs(by.days)}`, hold: 3 })
  const piece = () => {
    const token = tokens[at++]
    if (token === undefined) stop()
    if (/^['"]/.test(token)) { const words = scrub(quote(token)), bare = bared(words); return { text: `"${(bare === words ? words : bare.trim() ? clean(words) : stop()).replace(/"/g, '”')}"`, hold: 9 } }
    if (/^\d/.test(token)) return { text: token, hold: 9 }
    if (token === '(') { const inside = whole(); if (tokens[at++] !== ')') stop(); return { ...inside, text: `(${inside.text})`, hold: 9 } }
    if (token === '-') { const inside = piece(); return { text: `-${wrap(inside, 5)}`, hold: 3 } }
    if (!/^[A-Za-z_]/.test(token)) stop()
    const name = token.toLowerCase()
    if (name === 'true' || name === 'false') return { text: name.toUpperCase(), hold: 9 }
    if (tokens[at++] !== '(') stop()
    if (name === 'field' || name === 'lookup') { const names = []; while (tokens[at] !== ')') { if (tokens[at] !== ',') names.push(quote(tokens[at])); at++ } at++; const path = paths(names); return typeof path === 'string' ? { text: `{${path}}`, hold: 9 } : (path ?? stop()) }
    const args = []
    while (tokens[at] !== ')') { if (at >= tokens.length) stop(); args.push(whole()); if (tokens[at] === ',') at++; else if (tokens[at] !== ')') stop() }
    at++
    if (name === 'filter') return { text: args[0].text, test: args[1].text, hold: 9 }
    if (name !== 'date_interval' && name !== 'add' && name !== 'minus' && args.some((one) => one.text === undefined)) stop()
    if (name === 'concat') return args.length > 1 ? args.reduce((a, z) => pair('&', a, z)) : args[0]
    if (['totext', 'tonumber', 'trim', 'array_unique', 'todate'].includes(name)) return args[0]
    if (name === 'now') return { text: 'TODAY()', hold: 9 }
    if (name === 'date_interval') { const found = /^"(-?\d+)\s*(d|day|days|w|week|weeks|month|months|mon|y|year|years)"$/i.exec(args[0].text); if (!found) stop(); const n = Number(found[1]), unit = found[2].toLowerCase(); return unit[0] === 'd' ? { days: n } : unit[0] === 'w' ? { days: n * 7 } : { days: 0, months: unit[0] === 'y' ? n * 12 : n } }
    if (name === 'date_diff' && /"(day|dd|d)"/i.test(args[0].text)) return { text: `DAYS(${args[1].text}, ${args[2].text})`, hold: 9 }
    if (/^datetime_format/.test(name)) { const shape = args[1]?.text ?? ''; return shape === '"YYYY"' ? { text: `YEAR(${args[0].text})`, hold: 9 } : shape === '"MM"' ? { text: `MONTH(${args[0].text})`, hold: 9 } : args[0] }
    if (name === 'every' || name === 'any') return { text: `${name === 'every' ? 'AND' : 'OR'}(COUNT(${/^\{[^}]+\}/.exec(args[0].text)?.[0] ?? stop()}${name === 'any' ? `, ${args[0].text}` : ''}) > 0${name === 'every' ? `, COUNT(${/^\{[^}]+\}/.exec(args[0].text)[0]}, NOT(${args[0].text})) = 0` : ''})`, hold: 9 }
    if (name === 'when_empty') return { text: `IF(EMPTY(${args[0].text}), ${args[1].text}, ${args[0].text})`, hold: 9 }
    if (name === 'has_option') return pair('=', args[0], args[1])
    if (name in SAME && args.length === 2) return pair(SAME[name], args[0], args[1])
    if (!(name in NAME)) stop()
    if ((name === 'min' || name === 'max') && args.length === 1 && args[0].hold === HOLD['&'] && args[0].text.includes(' & ')) return args[0]
    if ((name === 'least' || name === 'greatest') && args.length === 2) return { text: `IF(${args[0].text} ${name === 'least' ? '<' : '>'} ${args[1].text}, ${args[0].text}, ${args[1].text})`, hold: 9 }
    const test = args.find((one) => one.test)
    if (test && !['sum', 'avg', 'min', 'max', 'count', 'join'].includes(name)) stop()
    if (test && name === 'join') stop()
    return { text: `${NAME[name]}(${args.flatMap((one) => [one.text, ...(one.test ? [one.test] : [])]).join(', ')})`, hold: 9 }
  }
  try { const made = whole(); return at === tokens.length && made.text !== undefined ? made.text : null } catch { return null }
}

/** One template in our shape. Its tables are named by their place in the list, choices too. */
export function convert(source, [id, group, icon, vi]) {
  const all = source.export.flatMap((app) => app.tables ?? []).filter((table) => table.rows.length || table.fields.length > 1), place = new Map(all.map((table, n) => [table.id, n])), owner = new Map(all.flatMap((table) => table.fields.map((field) => [field.id, { table, field }])))
  const weight = (table, field) => { const some = table.rows.map((row) => row[`field_${field.id}`]?.length ?? 0).filter(Boolean); return some.length ? some.reduce((a, z) => a + z) / some.length : 99 }
  // What a row is called: its own name where it has one. A numbered one (PO-0012) is written out; the rest are worked out.
  const titles = new Map(all.map((table) => {
    const primary = table.fields.find((one) => one.primary), words = table.fields.filter((one) => one.type === 'text' && !one.primary && table.rows.some((row) => row[`field_${one.id}`])), formula = primary.type === 'formula' ? primary.formula : ''
    const own = words.find((one) => /^(name|title|full name|subject|label)$/i.test(clean(one.name))) ?? words.find((one) => /\b(name|title)$/i.test(clean(one.name)) && !/employer|company|contact|supplier/i.test(one.name)), told = words.find((one) => formula.includes(`field('${one.name}')`))
    const numbered = ['autonumber', 'uuid'].includes(primary.type) || /row_id\(|field\('(Autonumber|Number|Nr\.?|#)'\)/i.test(formula)
    if (primary.type === 'text' && words.length && table.rows.length && !table.rows.some((row) => clean(row[`field_${primary.id}`]))) return [table.id, { field: words[0], was: primary }]
    if (['text', 'long_text'].includes(primary.type) && !(own && /^(id|code|nr|no|number|ref(erence)?|sku)\.?$|\bid$/i.test(clean(primary.name)))) return [table.id, { field: primary }]
    if (told ?? own) return [table.id, { field: told ?? own, was: primary }]
    if (numbered) return [table.id, { field: primary, head: (/'([A-Za-z]{1,5})[-\s:0]*'/.exec(formula)?.[1] ?? clean(table.name).split(/\s+/).map((word) => word[0]).join('').slice(0, 3)).toUpperCase() }]
    return [table.id, { field: primary }]
  }))
  // A table that is only a list of names is a list of choices.
  const thin = new Set(all.filter((table) => table.rows.length <= 16 && table.fields.every((one) => one.primary || ['link_row', 'count'].includes(one.type)) && titles.get(table.id).field.type === 'text' && table.fields.filter((one) => one.type === 'link_row').length === 1).map((table) => table.id))
  const rows = all.map((table) => { const { field, head } = titles.get(table.id); return table.rows.filter((row) => !SKIP.test(clean(row[`field_${field.id}`]))).filter((row) => head || !['text', 'long_text'].includes(field.type) || clean(row[`field_${field.id}`])).slice(0, table.fields.filter((one) => one.type === 'link_row').length > 1 ? LINES : MOST) })
  // An order line whose order was left out goes too.
  for (const [n, table] of all.entries()) for (const field of table.fields) if (field.type === 'link_row' && weight(table, field) === 1) { const there = new Set(rows[place.get(field.link_row_table_id)]?.map((row) => row.id)), left = rows[n].filter((row) => !row[`field_${field.id}`]?.length || row[`field_${field.id}`].some((id) => there.has(id))); if (left.length > 2) rows[n] = left }
  const kept = rows.map((some) => new Map(some.map((row, n) => [row.id, n])))
  // A link is written once, on the side that points at fewer: an order line knows its order. The other side reads it back.
  const away = new Set()
  for (const table of all) for (const field of table.fields) if (field.type === 'link_row') {
    const other = owner.get(field.link_row_related_field_id)
    if (!place.has(field.link_row_table_id)) away.add(field.id)
    else if (other && other.field.id !== field.id && !away.has(field.id) && !away.has(other.field.id)) { const mine = thin.has(table.id) ? 99 : thin.has(other.table.id) ? 0 : weight(table, field), theirs = weight(other.table, other.field); away.add(mine < theirs || (mine === theirs && place.get(table.id) >= place.get(other.table.id)) ? other.field.id : field.id) }
  }
  const names = all.map((table) => clean(table.name)), taken = new Set()
  const tables = all.map((table, n) => {
    const title = titles.get(table.id), used = new Set(), fields = [...table.fields].filter((one) => one !== title.was).sort((a, z) => Number(z === title.field) - Number(a === title.field) || a.order - z.order).flatMap((field) => {
      const name = clean(field.name), type = field.type
      if (!name || used.has(name.toLowerCase()) || away.has(field.id)) return []
      if (field === title.field && title.head) { used.add(name.toLowerCase()); return [{ from: field, name, type: 'text', head: title.head }] }
      if (['password', 'uuid', 'created_on', 'last_modified', 'last_modified_by', 'created_by', 'multiple_collaborators', 'autonumber'].includes(type) || /\bid\b.*(helper|hidden)|^helper/i.test(name)) return []
      const make = (kind, part = {}) => { used.add(name.toLowerCase()); return [{ from: field, name, type: kind, ...part }] }
      if (type === 'number' || type === 'duration') { const prefix = clean(field.number_prefix), suffix = clean(field.number_suffix), cash = { $: 'USD', '€': 'EUR', '£': 'GBP' }[prefix || suffix]; return make(suffix === '%' ? 'percent' : cash || field.number_decimal_places > 0 && /price|cost|salary|budget|revenue|amount|\bfee|expense|spend|\bpay\b|contract value|deal value|total value/i.test(name) && !/number of|percent|%|hours/i.test(name) ? 'money' : 'number') }
      if (type === 'single_select' || type === 'multiple_select') { const status = STATUS.test(name); return field.select_options?.length ? make(type === 'single_select' ? 'choice' : 'choices', { options: field.select_options.map((one) => { const label = clean(one.value) || one.value; return [label, tone(one.color, label, status)] }) }) : [] }
      if (type === 'link_row' && thin.has(field.link_row_table_id)) { const list = all[place.get(field.link_row_table_id)], label = titles.get(list.id).field, status = STATUS.test(name); return make(weight(table, field) > 1 ? 'choices' : 'choice', { list, options: list.rows.map((row, at) => [clean(row[`field_${label.id}`]) || String(at + 1), tone(['blue', 'green', 'orange', 'cyan', 'pink'][at % 5], clean(row[`field_${label.id}`]), status)]) }) }
      if (type === 'link_row') return make('link', { to: place.get(field.link_row_table_id) })
      if (['formula', 'rollup', 'count', 'lookup'].includes(type)) return make('sum', { pending: true })
      if (type === 'file') return make(/file|document|contract|resume|cv|attachment|receipt|invoice|agreement/i.test(name) ? 'file' : 'picture')
      const kind = { text: 'text', long_text: 'long', date: 'date', boolean: 'check', email: 'email', url: 'url', phone_number: 'phone', rating: 'rating' }[type]
      return kind ? make(kind, kind === 'date' && /\bdue|deadline|expir|expected (completion|close)|renewal|end date/i.test(name) ? { due: true } : {}) : []
    })
    return { table, n, name: names[n], fields }
  })
  // Formulas last: they may lean on each other and on the other side of a link, so it goes round until nothing more can be read.
  const through = (table, id) => { const there = owner.get(id); if (!there) return null; if (!away.has(id)) return { name: clean(there.field.name), at: place.get(there.field.link_row_table_id) }; const other = all[place.get(there.field.link_row_table_id)], back = other?.fields.filter((one) => one.type === 'link_row' && one.link_row_table_id === table.id && !away.has(one.id)); return back?.length === 1 && names.filter((one) => one === clean(other.name)).length === 1 && !tables[place.get(table.id)].fields.some((one) => one.name.toLowerCase() === clean(other.name).toLowerCase()) ? { name: clean(other.name), at: place.get(other.id) } : null }
  const now = (at, name) => { const title = titles.get(all[at].id); return title.was?.name === name ? title.field.name : name }
  const ready = (at, name) => tables[at].fields.find((one) => one.name.toLowerCase() === clean(now(at, name)).toLowerCase() && !one.pending && one.type !== 'picture' && one.type !== 'file')
  for (let more = true; more;) {
    more = false
    for (const { table, n, fields } of tables) for (const field of fields) if (field.pending) {
      const { from } = field, path = (names) => { if (names.length === 1) { const link = table.fields.find((one) => one.type === 'link_row' && one.name === names[0]); if (link) return thin.has(link.link_row_table_id) ? ready(n, link.name)?.name : through(table, link.id)?.name; const other = ready(n, names[0]); if (/^(TODAY|NOW)\(\)$/i.test(other?.sum ?? '')) return { text: 'TODAY()', hold: 9 }; return other && other !== field ? other.name : null } const link = table.fields.find((one) => one.type === 'link_row' && one.name === names[0]), by = link && through(table, link.id), other = by && ready(by.at, names[1]); if (link && thin.has(link.link_row_table_id)) return ready(n, link.name)?.name ?? null; return other ? `${by.name}.${other.name}` : null }
      const link = from.through_field_id && owner.get(from.through_field_id)?.field.name, target = from.target_field_id && owner.get(from.target_field_id)?.field.name, get = link && (from.type === 'count' ? path([link]) : target && path([link, target]))
      const sum = from.type === 'formula' ? said(from.formula ?? '', path) : from.type === 'count' ? get && `COUNT({${get}})` : from.type === 'lookup' ? get && `{${get}}` : get && { sum: `SUM({${get}})`, avg: `AVG({${get}})`, min: `MIN({${get}})`, max: `MAX({${get}})`, count: `COUNT({${get}})` }[from.rollup_function]
      if (sum && sum.length < 400) { field.sum = sum; delete field.pending; more = true }
    }
  }
  // A field that only says today's date, or the name of a row it already links to, says nothing new.
  const copies = (one, sum) => { const path = /^(?:JOIN|MIN|MAX)?\(?\{([^}]+)\}(?:, "[^"]*"\))?\)?$/.exec(sum)?.[1], dot = path?.lastIndexOf('.') ?? -1; if (dot < 0) return false; const link = one.fields.find((other) => other.type === 'link' && other.name === path.slice(0, dot)); return !!link && tables[link.to].fields[0]?.name === path.slice(dot + 1) }
  // The first field is the row's name. One we cannot work out is said by what the row is about: whom it links to, and when.
  const nameless = (one) => { const [name] = one.fields, link = one.fields.find((field) => field.type === 'link' && !thin.has(all[field.to]?.id)), day = one.fields.find((field) => field.type === 'date'), some = [link, day].filter(Boolean); if (!some.length) return false; const title = { from: name?.from ?? some[0].from, name: name?.sum || name?.pending ? name.name : 'Name', type: 'sum', sum: some.map((field) => `{${field.name}}`).join(' & ", " & ') }; if (name?.sum || name?.pending) one.fields[0] = title; else one.fields.unshift(title); return true }
  for (const one of tables) if (one.fields[0]?.pending && !nameless(one)) { delete one.fields[0].pending; one.fields[0].type = 'text'; one.fields[0].lost = true }
  for (const one of tables) one.fields = one.fields.filter((field, n) => !field.pending && (!n || !field.sum || !(field.sum === 'TODAY()' || copies(one, field.sum))))
  const alive = tables.filter(({ table, fields }) => fields.length > 1 && !fields[0].lost && !thin.has(table.id)), weigh = ({ n, fields }) => (fields.some((one) => one.type === 'choice' && STATUS.test(one.name)) ? 3 : 0) + (fields.some((one) => one.type === 'date') ? 1 : 0) + fields.filter((one) => one.type === 'link').length * .6 + Math.min(rows[n].length, 12) / 12
  // The table people live in stands first: it has a state, a date and links to the rest.
  const main = alive.find((one) => one.name === vi.main) ?? alive.reduce((best, one) => (weigh(one) > weigh(best) ? one : best), alive[0]); alive.sort((a, z) => Number(z === main) - Number(a === main) || a.n - z.n)
  const index = new Map(alive.map((one, n) => [one.n, n]))
  // A table that went takes its links with it, and the formulas through them.
  const reach = (one, path) => { const own = one.fields.find((other) => other.name === path); if (own) return own; const dot = path.indexOf('.'), head = dot > 0 ? path.slice(0, dot) : path, link = one.fields.find((other) => other.type === 'link' && other.name === head), there = link ? alive.find((other) => other.n === link.to) : alive.find((other) => other.name === head && other.fields.some((back) => back.type === 'link' && back.to === one.n)); return dot > 0 ? there?.fields.find((other) => other.name === path.slice(dot + 1)) : there && { type: 'link' } }
  for (let more = true; more;) { more = false; for (const one of alive) { const left = one.fields.filter((field) => (field.type !== 'link' || index.has(field.to)) && (!field.sum || [...field.sum.matchAll(/\{([^}]+)\}/g)].every(([, path]) => reach(one, path)))); if (left.length !== one.fields.length) { const named = left[0] === one.fields[0]; one.fields = left; if (!named) nameless(one); more = true } } }
  // Amounts added up are an amount; one divided by another is not.
  const cash = (one, field, deep = 0) => { if (field.type !== 'sum') return field.type === 'money'; if (deep > 5 || /point|%|ratio|percent|count|number of|rate\b/i.test(field.name) || /^(COUNT|DAYS|IF\([^,]*, ")/.test(field.sum) || /[=<>]|&/.test(field.sum.replace(/^\w+\([^,]+,.*$/, ''))) return false; const paths = [...field.sum.matchAll(/\{([^}]+)\}/g)].map(([, path]) => { const own = one.fields.find((other) => other.name === path && other !== field); if (own) return cash(one, own, deep + 1); const dot = path.indexOf('.'), head = path.slice(0, dot), link = one.fields.find((other) => other.type === 'link' && other.name === head), there = link ? tables[link.to] : alive.find((other) => other.name === head), far = there?.fields.find((other) => other.name === path.slice(dot + 1)); return far ? cash(there, far, deep + 1) : false }); const under = [...field.sum.matchAll(/\{[^}]+\}|\/\s*\(?\s*(?=\{)/g)]; return paths.some(Boolean) && !under.some(([word], at) => word[0] === '/' && paths[under.slice(0, at).filter(([one]) => one[0] === '{').length]) }
  for (const one of alive) for (const field of one.fields) if (field.sum && cash(one, field)) field.cash = true
  const home = (field) => alive.find((one) => one.fields.includes(field))
  // The smallest of some words is just the words: they are named, not measured.
  const words = (field, one, deep = 0) => (field.type === 'sum' ? /^(JOIN|UPPER|LOWER|LEFT|RIGHT)\(|&|^"/.test(field.sum) || (deep < 5 && /^\{[^}]+\}$/.test(field.sum) && !!reach(one, field.sum.slice(1, -1)) && words(reach(one, field.sum.slice(1, -1)), home(reach(one, field.sum.slice(1, -1))) ?? one, deep + 1)) : !['number', 'money', 'percent', 'rating', 'date', 'check'].includes(field.type))
  for (let more = true; more;) { more = false; for (const one of alive) for (const field of one.fields) if (field.sum) { const sum = field.sum.replace(/\b(?:MIN|MAX)\(\{([^}]+)\}\)/g, (all, path) => { const far = reach(one, path); return far && words(far, home(far) ?? one) ? `JOIN({${path}})` : all }); if (sum !== field.sum) { field.sum = sum; more = true } } }
  // The examples stand around today: the middle of the main table's days is this week, and years of them are drawn together. Within a
  // row the days keep their distance, so a stay of three nights stays three nights.
  const dayOf = (raw) => { const day = Math.floor(Date.parse(String(raw ?? '').slice(0, 10)) / DAY); return Number.isNaN(day) || Math.abs(day - 19_000) > 3000 ? null : day }
  const daysOf = (some) => some.flatMap(({ n, fields }) => { const field = fields.find((one) => one.type === 'date'); return field ? rows[n].map((row) => dayOf(row[`field_${field.from.id}`])).filter((day) => day !== null) : [] }).sort((a, z) => a - z)
  const own = daysOf(alive.slice(0, 1)), days = own.length > 2 ? own : daysOf(alive), at = (part) => days[Math.floor((days.length - 1) * part)] ?? 19_000, middle = at(.55), monday = middle - ((middle + 3) % 7), pull = Math.min(1, 24 / Math.max(1, at(.85) - middle, middle - at(.15)))
  const NAMES = new Map(), alias = (text) => { const key = text.toLowerCase(); if (!NAMES.has(key)) NAMES.set(key, NAMES.size); return NAMES.get(key) }
  const value = (n, field, raw, first) => {
    if (raw === null || raw === undefined || raw === '' || (Array.isArray(raw) && !raw.length)) return null
    const at = (id) => (field.list ? field.list.rows : field.from.select_options).findIndex((one) => one.id === id)
    switch (field.type) {
      case 'choice': { const found = at(Array.isArray(raw) ? raw[0] : raw); return found < 0 ? null : found }
      case 'choices': return raw.map(at).filter((found) => found >= 0)
      case 'link': { const some = raw.map((id) => kept[field.to].get(id)).filter((found) => found !== undefined); return some.length ? some : null }
      case 'check': return raw === true || raw === 'true' ? 1 : null
      case 'date': { const day = dayOf(raw), from = first ?? day; return day === null ? null : /birth|founded|hired|since|joined/i.test(field.name) ? day - monday : Math.round((from - monday) * pull) + day - from }
      case 'number': case 'money': case 'percent': case 'rating': { const figure = Number(raw); return Number.isFinite(figure) && raw !== 0 ? Math.round(figure * 100) / 100 : Number.isFinite(figure) ? 0 : null }
      case 'email': return `${String(raw).split('@')[0].replace(/[^\w.+-]/g, '').slice(0, 24) || 'hello'}@example.com`
      case 'phone': return `+1 555 01${String(alias(String(raw)) % 100).padStart(2, '0')}`
      case 'url': return null
      case 'picture': case 'file': case 'sum': return null
      default: { const text = clean(raw).replace(/\bhttps?:\/\/\S+/g, '').trim(); return text ? (text.length > LONG ? `${text.slice(0, LONG).replace(/\s+\S*$/, '')}…` : text) : null }
    }
  }
  const made = alive.map(({ table, n, name, fields }) => {
    const at = (id) => fields.findIndex((one) => one.from.id === id), test = (filter) => {
      const field = fields[at(filter.field_id)], choice = () => { const found = field?.from.select_options?.findIndex((one) => String(one.id) === String(filter.value)); return found >= 0 ? [found] : null }
      if (!field) return null
      const f = at(filter.field_id)
      switch (filter.type) {
        case 'single_select_equal': case 'multiple_select_has': return choice() && [f, 'is', choice()]
        case 'single_select_not_equal': return choice() && [f, 'not', choice()]
        case 'boolean': return [f, ['1', 'true'].includes(String(filter.value)) ? 'filled' : 'empty']
        case 'not_empty': return [f, 'filled']
        case 'empty': return [f, 'empty']
        case 'higher_than': case 'lower_than': return Number.isFinite(Number(filter.value)) && filter.value !== '' && !['date'].includes(field.type) ? [f, filter.type === 'higher_than' ? 'over' : 'under', Number(filter.value)] : null
        case 'contains': case 'contains_word': return clean(filter.value) ? [f, 'has', clean(filter.value)] : null
        case 'date_is_before': return /today/.test(filter.value) ? [f, 'late'] : null
        default: return null
      }
    }
    // "All requests grouped by supplier" is "Grouped by supplier" once you stand in Requests; one that only says "All requests" says its shape.
    const SHAPE = { board: 'Board', calendar: 'Calendar', timeline: 'Timeline', gallery: 'Gallery', form: 'Form', grid: `All ${name.toLowerCase()}` }, plural = name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const called = (raw, kind) => { const short = clean(raw).replace(/^(gallery|kanban|calendar|timeline|form|board)( view)?\b[: -]*/i, '').replace(new RegExp(`^(all )?(${plural}|${one(name).toLowerCase()}s?)\\b[: -]*`, 'i'), '').replace(/^all\b[: -]*/i, '').replace(/^\((.*)\)$/, '$1').replace(/\b(grouped|stacked) by\b/i, 'By').trim(); return short.length > 2 ? (short[0].toUpperCase() + short.slice(1)).slice(0, 40) : SHAPE[kind] }
    const views = [], add = (view) => { if (!views.some((one) => one.name === view.name)) views.push(view) }
    const plainView = (view, kind, part = {}) => { const tests = (view.filters ?? []).map(test), hidden = (view.field_options ?? []).filter((one) => one.hidden).map((one) => at(one.field_id)).filter((one) => one > 0), sort = (view.sortings ?? []).flatMap((one) => (at(one.field_id) >= 0 ? [[at(one.field_id), one.order === 'DESC' ? 1 : 0]] : [])); if (tests.includes(null)) return; add({ name: called(view.name, kind), kind, ...(tests.length ? { tests, ...(view.filter_type === 'OR' ? { any: 1 } : {}) } : {}), ...(sort.length ? { sort } : {}), ...(kind === 'grid' && hidden.length && hidden.length < fields.length - 2 ? { hidden } : {}), ...part }) }
    const status = fields.findIndex((one) => one.type === 'choice' && STATUS.test(one.name)), choice = status >= 0 ? status : fields.findIndex((one) => one.type === 'choice'), dated = fields.findIndex((one) => one.type === 'date')
    for (const view of [...table.views].sort((a, z) => a.order - z.order)) {
      if (view.type === 'grid') { const by = view.group_bys?.map((one) => at(one.field_id))[0]; plainView(view, 'grid', by >= 0 ? { group: by } : {}) }
      if (view.type === 'kanban' && at(view.single_select_field_id) >= 0) plainView(view, 'board', { group: at(view.single_select_field_id) })
      if (view.type === 'calendar' && at(view.date_field_id) >= 0) plainView(view, 'calendar', { date: at(view.date_field_id) })
      if (view.type === 'timeline' && at(view.start_date_field_id) >= 0) plainView(view, 'timeline', { date: at(view.start_date_field_id), ...(at(view.end_date_field_id) >= 0 ? { until: at(view.end_date_field_id) } : {}) })
      if (view.type === 'form') plainView({ ...view, filters: [] }, 'form', clean(view.description) ? { intro: clean(view.description).slice(0, 200) } : {})
    }
    if (choice >= 0 && !views.some((one) => one.kind === 'board') && fields[choice].options.length > 1) add({ name: `By ${fields[choice].name.toLowerCase()}`, kind: 'board', group: choice })
    if (dated >= 0 && !views.some((one) => one.kind === 'calendar') && rows[n].length > 3) add({ name: 'Calendar', kind: 'calendar', date: dated })
    const figure = fields.findIndex((one, at) => at && ['money', 'number'].includes(one.type))
    if (choice >= 0 && figure >= 0 && rows[n].length > 4) add({ name: `${fields[figure].name} by ${fields[choice].name.toLowerCase()}`, kind: 'chart', group: choice, figure })
    // A handful, of every kind there is: a wall of tabs is no help on the first day.
    const plainOnes = views.filter((one) => one.kind === 'grid'), first = plainOnes.find((one) => !one.tests && one.group === undefined) ?? { name: `All ${name.toLowerCase()}`, kind: 'grid' }, seen = new Set(['grid']), some = [first, ...views.filter((one) => one !== first && one.kind !== 'grid' && !seen.has(one.kind) && seen.add(one.kind))]
    for (const view of plainOnes) if (view !== first && some.length < 6 && (view.tests || view.group !== undefined)) some.push(view)
    for (let at = some.length - 1; at > 0; at--) if (some.findIndex((other) => other.name === some[at].name) < at) some.splice(at, 1)
    const ORDER = ['grid', 'board', 'calendar', 'timeline', 'gallery', 'chart']; some.splice(1, some.length, ...some.slice(1).sort((a, z) => Number(a.kind === 'form') - Number(z.kind === 'form') || Number(a.kind === 'grid') - Number(z.kind === 'grid') || ORDER.indexOf(a.kind) - ORDER.indexOf(z.kind)))
    const face = ICONS.find(([word]) => word.test(name))?.[1] ?? 'Table2', body = rows[n].map((row) => { const first = fields.filter((one) => one.type === 'date' && !/birth|founded|hired|since|joined/i.test(one.name)).map((one) => dayOf(row[`field_${one.from.id}`])).find((day) => day !== null), list = fields.map((field) => (field.head ? `${field.head}-${String(row.id).padStart(3, '0')}` : value(n, field, row[`field_${field.from.id}`], first))); while (list.length && list.at(-1) === null) list.pop(); return list })
    return { name, one: one(name), icon: `${face}:${TINT[index.get(n) % TINT.length]}`, fields: fields.map(({ name, type, options, to, sum, due, cash }) => ({ name, type, ...(options ? { options } : {}), ...(to !== undefined ? { to: index.get(to) } : {}), ...(sum ? { sum } : {}), ...(cash ? { cash: 1 } : {}), ...(due ? { due: 1 } : {}) })), views: some, rows: body }
  })
  const [head] = made, state = head.fields.findIndex((one) => one.type === 'choice' && STATUS.test(one.name)), by = state >= 0 ? state : head.fields.findIndex((one) => one.type === 'choice')
  // What its card draws: the first table's own colours, in the shape it is mostly looked at in.
  const mini = { kind: all.some((table) => table.views.some((view) => view.type === 'timeline')) ? 'timeline' : all.some((table) => table.views.some((view) => view.type === 'calendar')) ? 'calendar' : by >= 0 && head.fields[by].options.length > 1 ? 'board' : 'grid', of: by < 0 ? [] : head.fields[by].options.map(([, tone], at) => [tone, head.rows.filter((row) => row[by] === at).length]).filter(([, n], at) => n || at < 3).slice(0, 5) }
  return { mini, id, name: vi.name ?? source.name, about: clean(source.description || vi.about), group, icon, tables: made }
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const [from, commit] = process.argv.slice(2), into = resolve(fileURLToPath(new URL('../workspace/src/templates', import.meta.url)))
  if (!from || !commit) { console.log('node bos/bin/templates.mjs <folder of json> <commit>'); process.exit(2) }
  rmSync(join(into, 'kept'), { recursive: true, force: true }); mkdirSync(join(into, 'kept'), { recursive: true })
  const there = new Set(readdirSync(from)), list = [], lost = []
  for (const pick of PICKED) {
    if (!there.has(`${pick[0]}.json`)) { lost.push(pick[0]); continue }
    const made = convert(JSON.parse(readFileSync(join(from, `${pick[0]}.json`), 'utf8')), pick), { tables, mini, ...head } = made
    if (!tables.length) { lost.push(pick[0]); continue }
    writeFileSync(join(into, 'kept', `${made.id}.json`), `${JSON.stringify({ ...head, vi: [pick[3].vi, pick[3].line], tables })}\n`)
    list.push({ ...head, vi: [pick[3].vi, pick[3].line], tables: tables.map((one) => one.name), mini: [mini.kind, ...mini.of] })
  }
  writeFileSync(join(into, 'list.ts'), `// Written by bos/bin/templates.mjs from Baserow's templates (MIT, ${commit.slice(0, 10)}); change bin/templates-picked.mjs and run it again.\nexport interface Listed { id: string; name: string; about: string; group: string; icon: string; vi: [string, string]; tables: string[]; /** The shape its card draws, then each colour with how many. */ mini: [string, ...[string, number][]] }\nexport const LISTED: Listed[] = [\n${list.map((one) => `  ${JSON.stringify(one)},`).join('\n')}\n]\n`)
  console.log(`${list.length} templates, ${list.reduce((n, one) => n + one.tables.length, 0)} tables${lost.length ? `; left out: ${lost.join(', ')}` : ''}`)
}
