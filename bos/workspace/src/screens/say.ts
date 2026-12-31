// origin: siso build. A part in words that read.ts makes the same part of again. They stand on the part while a screen is changed, and
// an agent reads a screen as these lines.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/model.ts'
import type { Part, PartOf, Row, RowsAs, Screen, Table, Test, View } from '../base/model.ts'
import { titleOf } from '../numbers/names.ts'
import { rowsOf } from '../fields/values.ts'
import { stateOf } from './read.ts'

type Rows = Extract<PartOf, { is: 'rows' }>

/** The same as a view of the table, which every way of showing rows knows what to do with. */
/** Its cards wear the first picture the table has, and do not name it again below. */
export const facedOf = (what: Rows, table: Table): View => { const view = viewOf(what), picture = what.as === 'gallery' ? table.fields.find((one) => one.type === 'picture')?.id : undefined; return picture ? { ...view, cover: picture, hidden: [picture] } : view }
export const viewOf = (what: Rows): View => ({ id: `part ${what.table}`, name: '', kind: what.as === 'queue' || what.as === 'tickets' ? 'grid' : what.as, tests: what.tests, sort: what.sort && what.sort.field !== 'made' ? [what.sort] : [], hidden: [], ...(what.group ? { group: what.group } : {}) })
/** The rows a part shows, in their order. */
export function rowsIn(box: Box, what: Rows, table: Table, all: readonly Row[] = box.all('row')): Row[] { const rows = rowsOf(box, table, viewOf(what), all as Row[]); return what.sort?.field === 'made' ? [...rows].sort((a, z) => (z.made - a.made) * (what.sort!.down ? 1 : -1)) : rows }

const AS: Record<RowsAs, [en: string, vi: string]> = { queue: ['', ''], tickets: ['as tickets', 'dạng phiếu'], board: ['as a board', 'dạng cột'], calendar: ['as a calendar', 'dạng lịch'], gallery: ['as cards', 'dạng thẻ'], timeline: ['as a timeline', 'dạng dòng thời gian'], grid: ['as a table', 'dạng bảng'] }
const low = (words: string) => (/^\p{Lu}[^\p{Lu}]*$/u.test(words) ? words.toLowerCase() : words)

/** What picks the rows, before and after the table's name. */
/** "Kit on the shelf", "proofs with client", and "stuck projects". */
const BEHIND = /^(?:in|out|on|off|at|to|with|for|waiting|away|here|back|not|due)\b/
function picks(box: Box, table: Table, tests: Test[], vi: boolean): { before: string[]; after: string[] } {
  const before: string[] = [], after: string[] = [], done = stateOf(table), put = (en: string, viet: string, behind = false) => { (vi || behind ? after : before).push(vi ? viet : en) }
  for (const test of tests) {
    const field = table.fields.find((one) => one.id === test.field); if (!field) continue
    const some = Array.isArray(test.value) ? (test.value as string[]) : [], labels = some.map((id) => low(field.options?.find((one) => one.id === id)?.label ?? '')).filter(Boolean), who = some.map((id) => box.one('person', id)?.name).filter(Boolean)
    if (test.is === 'mine') { if (vi) after.push('của tôi'); else before.unshift('my') } else if (test.is === 'team') { if (vi) after.push('của nhóm tôi'); else before.unshift('my team’s') } else if (test.is === 'late') put('late', 'trễ'); else if (test.is === 'empty' && field.type === 'person') put('unassigned', 'chưa giao'); else if (field.type === 'check') { if (test.is === 'filled') put(low(field.name), low(field.name), / /.test(field.name)); else put(`not ${low(field.name)}`, `chưa ${low(field.name)}`, true) }
    else if (test.is === 'short') put('to order', 'cần đặt', true)
    else if (test.is === 'soon') put(test.value === 0 ? 'today' : 'this week', test.value === 0 ? 'hôm nay' : 'tuần này', true)
    else if (test.is === 'over' || test.is === 'under') put(`with ${low(field.name)} ${test.is} ${test.value as number}`, `${low(field.name)} ${test.is === 'over' ? 'trên' : 'dưới'} ${test.value as number}`, true)
    else if (test.is === 'is' && field.type === 'person' && who.length) put(`for ${who.join(' or ')}`, `của ${who.join(' hoặc ')}`, true)
    else if (test.is === 'not' && some.length === 1 && some[0] === done?.done.id) put('open', 'chưa xong')
    else if (test.is === 'not' && labels.length) put(labels.map((one) => `not ${one}`).join(' '), labels.map((one) => `không ${one}`).join(' ')); else if (labels.length) put(labels.join(' or '), labels.join(' hoặc '), labels.some((one) => BEHIND.test(one)))
  }
  return { before, after }
}
export function saysPart(box: Box, what: PartOf, lang: Lang): string {
  const vi = lang === 'vi', t = (en: string, viet: string) => (vi ? viet : en), table = 'table' in what ? box.one('table', what.table) : undefined, by = (one: { name: string; type: string }) => (one.type === 'person' ? t('by person', 'theo người') : t(`by ${low(one.name)}`, `theo ${low(one.name)}`))
  switch (what.is) {
    case 'rows': {
      if (!table) return ''
      const { before, after } = picks(box, table, what.tests, vi), group = what.as === 'board' ? table.fields.find((one) => one.id === what.group) : undefined, done = stateOf(table), all = !!done && ['queue', 'tickets', 'calendar'].includes(what.as) && !what.tests.some((one) => one.field === done.field.id || one.is === 'late')
      return [all ? t('all', 'tất cả') : '', what.sort?.field === 'made' && table.fields.some((one) => one.type === 'date') ? t('newest', '') : '', ...before, low(table.name), ...after, what.sort?.field === 'made' && table.fields.some((one) => one.type === 'date') ? t('', 'mới nhất') : '', t(...AS[what.as]), group ? by(group) : ''].filter(Boolean).join(' ')
    }
    case 'number': {
      const { ask } = what, each = ask.step ? t(`by ${ask.step}`, `theo ${{ day: 'ngày', week: 'tuần', month: 'tháng' }[ask.step]}`) : '', chart = what.as === 'number' || ask.step ? '' : t('as a chart', 'dạng biểu đồ')
      if (ask.of !== 'table') return [({ in: t('money in', 'tiền vào'), out: t('money out', 'tiền ra'), late: t('late invoices', 'tiền hoá đơn quá hạn'), coming: t('unpaid money', 'tiền sắp thu'), worked: t('hours worked', 'giờ làm'), waiting: t('how many customers wait', 'bao nhiêu khách chờ'), new: t('how many new customers', 'bao nhiêu khách mới') } as Record<string, string>)[ask.figure ?? ''] ?? titleOf(box, { ask }, lang, what.as), each, ask.by === 'who' ? t('by person', 'theo người') : ''].filter(Boolean).join(' ')
      const on = box.one('table', ask.table); if (!on) return ''
      const { before, after } = picks(box, on, ask.tests ?? [], vi), figure = on.fields.find((one) => one.id === ask.figure), group = on.fields.find((one) => one.id === ask.by)
      return [figure ? t(`${ask.average ? 'average' : /^total\b/i.test(figure.name) ? '' : 'total'} ${low(figure.name)} of`.trim(), `${ask.average ? 'trung bình' : /^tổng/i.test(figure.name) ? '' : 'tổng'} ${low(figure.name)}`.trim()) : t('how many', 'bao nhiêu'), ...before, low(on.name), ...after, each, chart, group ? by(group) : ''].filter(Boolean).join(' ')
    }
    case 'picked': return table ? t(`details of the ${low(table.one)}`, `chi tiết ${low(table.one)}`) : ''
    case 'form': return table ? t(`a form for ${low(table.name)}`, `biểu mẫu ${low(table.name)}`) : ''
    case 'talk': { const room = box.one('room', what.room); return room ? t(`the chat in ${room.name}`, `trò chuyện ở ${room.name}`) : '' }
    case 'round': { const list = box.one('list', what.list); return list ? t(`the checklist ${list.name}`, `việc định kỳ ${list.name}`) : '' }
    case 'page': { const doc = box.one('doc', what.doc); return doc ? t(`the page ${doc.title}`, `trang ${doc.title}`) : '' }
    case 'team': return t('who is on', 'ai đang làm')
    case 'today': return t('what is on today', 'lịch hôm nay')
    case 'asks': return t('what waits for me', 'cần duyệt')
    case 'waits': return t('customers waiting', 'khách đang chờ')
    case 'words': return `"${what.words}"`
    case 'press': {
      const { does } = what
      if (does.way === 'clock') return t('a button to clock in', 'nút chấm công')
      if (does.way === 'say') { const room = box.one('room', does.room); return room ? t(`a button that tells ${room.name} "${does.words}"`, `nút báo ${room.name} "${does.words}"`) : '' }
      if (does.way === 'go') { const [of, id] = does.to.split('/'), name = of === 'calendar' ? null : of === 'docs' ? box.one('doc', id)?.title : of === 'checks' ? box.one('list', id)?.name : box.one('table', id)?.name; if (does.to === 'calendar/new') return t('a button to book a time', 'nút đặt lịch'); return name ? `${t('a button to open', 'nút mở')} ${name}${what.words === name ? '' : ` "${what.words}"`}` : '' }
      const on = box.one('table', does.table); if (!on) return ''
      const set = Object.entries(does.set ?? {}).flatMap(([id, value]) => { const field = on.fields.find((one) => one.id === id); return field?.type === 'person' ? [t('my', 'của tôi')] : (Array.isArray(value) ? value : [value]).map((one) => low(field?.options?.find((each) => each.id === one)?.label ?? '')) }).filter(Boolean), usual = t(`New ${low(on.one)}`, `Thêm ${low(on.one)}`)
      const thing = vi ? [low(on.one), ...set].join(' ') : [...set, low(on.one)].join(' ')
      return `${vi ? 'nút thêm' : `a button to add ${/^[aeiou]/.test(thing) ? 'an' : 'a'}`} ${thing}${what.words === usual ? '' : ` "${what.words}"`}`
    }
  }
}
export const partsOf = (all: Part[], screen: string) => all.filter((one) => one.screen === screen).sort((a, z) => a.order - z.order || a.id.localeCompare(z.id))
/** The whole of it, a line for each part. */
export const saysScreen = (box: Box, screen: Screen, lang: Lang) => partsOf(box.all('part'), screen.id).map((one) => saysPart(box, one.what, lang)).filter(Boolean)
