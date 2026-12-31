// origin: siso build. An agency workspace: empty and honest by default, with linked tables and every agency page turned on.
// With `{ examples: true }` it is the whole made-up agency (`agency/open.ts`) with these linked tables laid on it; without, nothing made up at all.
import { enroll } from '../agents/enroll.ts'
import { bare, pick } from '../bare.ts'
import { agency } from './agency/open.ts'
import type { Choice, Field, Held, House, Row, Table } from '../base/model.ts'
import { DAY, dayAfter, dayIn } from '../calendar/clock.ts'
import { write } from '../docs/write.ts'

export const AGENCY_OPS_PLACES = [
  'home', 'day', 'customers', 'tables', 'yes', 'inbox', 'reach',
  'orders', 'bespoke', 'outside', 'retainer', 'money', 'repeats', 'time',
  'checks', 'calendar', 'docs', 'people', 'pay', 'hiring',
  'profit', 'bank', 'cash', 'accounts', 'agents', 'training',
  'claims', 'revshare', 'targets', 'post-views', 'client-drive', 'room-automations', 'talk',
] as const

export interface AgencyOpsOptions {
  /** Populate linked example rows and pretend inbox threads to look around in. Off by default. */
  examples?: boolean
}

export function agencyOps(house: Partial<House> = {}, options: AgencyOpsOptions = {}): Held {
  const t = (en: string, vi: string) => (house.lang === 'vi' ? vi : en)
  const extras = (house.places ?? []).filter((id) => id.startsWith('+')).map((id) => id.slice(1))
  const places = house.places?.some((id) => !id.startsWith('+') && !id.startsWith('-'))
    ? house.places
    : [...new Set([...AGENCY_OPS_PLACES, ...extras])]
  const ledger: House['ledger'] = { on: true, ...(house.currency === 'VND' ? { list: 'vn' as const } : {}), ...house.ledger }
  // The talent's own page is what a talent login opens, so the example agency has it on.
  const held = options.examples
    ? enroll(examples(house, [...new Set([...places, 'talent'])], ledger))
    : enroll(bare({ name: 'Agency Operations', ...house, places, ledger }))
  const { me: by, zone } = held.house![0]!, at = Date.now(), today = dayIn(at, zone)
  const tables = held.table!, tasks = tables[0]!, taskState = tasks.fields.find((field) => field.type === 'choice')!.id
  const project: Field = { id: 'project', name: t('Project', 'Dự án'), type: 'link', to: 'projects' }
  const deliverable: Field = { id: 'deliverable', name: t('Deliverable', 'Sản phẩm bàn giao'), type: 'link', to: 'deliverables' }
  tasks.fields.push(project, deliverable)

  function table(id: string, name: string, one: string, icon: string, options: Choice[], ...fields: Field[]) {
    const item: Table = {
      id, name, one, icon, order: tables.length + 1, by, at,
      fields: [
        { id: 'name', name: one, type: 'text' }, ...fields.map((field) => ({ ...field })),
        { id: 'state', name: t('Status', 'Trạng thái'), type: 'choice', options },
        { id: 'who', name: t('Owner', 'Phụ trách'), type: 'person' },
        { id: 'due', name: t('Due', 'Hạn'), type: 'date', due: true },
      ],
      views: [
        { id: 'all', name: t('All', 'Tất cả'), kind: 'grid', tests: [], sort: [], hidden: [] },
        { id: 'board', name: t('By status', 'Theo trạng thái'), kind: 'board', group: 'state', tests: [], sort: [], hidden: [] },
      ],
    }
    tables.push(item)
  }

  if (!options.examples) table('clients', t('Clients', 'Khách hàng'), t('Client', 'Khách hàng'), 'Users:info',
    pick(['new', t('Onboarding', 'Tiếp nhận'), 'warn'], ['active', t('Active', 'Đang làm việc'), 'ok'], ['paused', t('Paused', 'Tạm dừng'), 'neutral']),
    // The Customers page discovers this table by field type.
    { id: 'inbox', name: t('Shared inbox', 'Hộp thư chung'), type: 'email' })
  table('projects', t('Projects', 'Dự án'), project.name, 'Folder:action',
    pick(['brief', t('Scoping', 'Xác định phạm vi'), 'neutral'], ['active', t('In progress', 'Đang làm'), 'info'], ['done', t('Complete', 'Hoàn tất'), 'ok']),
    { id: 'client', name: t('Client', 'Khách hàng'), type: 'link', to: 'clients' })
  table('deliverables', t('Deliverables', 'Sản phẩm bàn giao'), deliverable.name, 'Files:info',
    pick(['draft', t('Draft', 'Bản nháp'), 'neutral'], ['review', t('In review', 'Đang duyệt'), 'warn'], ['done', t('Delivered', 'Đã bàn giao'), 'ok']), project)
  table('approvals', t('Approvals', 'Duyệt'), t('Decision', 'Quyết định'), 'ClipboardCheck:action',
    pick(['pending', t('Awaiting review', 'Chờ duyệt'), 'warn'], ['revise', t('Changes requested', 'Cần sửa'), 'info'], ['approved', t('Approved', 'Đã duyệt'), 'ok']), deliverable)
  table('client-desk-updates', t('Client desk updates', 'Cập nhật cho khách hàng'), t('Update', 'Cập nhật'), 'MessageSquare:info',
    pick(['draft', t('Internal draft', 'Bản nháp nội bộ'), 'neutral'], ['ready', t('Reviewed', 'Đã xem xét'), 'ok']), project,
    { id: 'approval', name: t('Approval', 'Duyệt'), type: 'link', to: 'approvals' })

  const welcome = options.examples ? { ...held.doc![0]!, id: 'agency-handover', order: held.doc!.length + 1 } : held.doc![0]!
  if (options.examples) held.doc!.push(welcome)
  welcome.title = t('Client handover', 'Bàn giao cho khách hàng')
  welcome.body = write([
    t('Start with the onboarding checklist. Link each project to a client and assign the next task.', 'Bắt đầu với danh sách tiếp nhận. Liên kết mỗi dự án với khách hàng và giao việc tiếp theo.'),
    '::view tasks board',
    t('Record the decision against the deliverable. Review the update before sharing it separately. These drafts stay here.', 'Ghi quyết định cho sản phẩm bàn giao. Xem lại nội dung trước khi chia sẻ riêng. Bản nháp chỉ lưu nội bộ.'),
    '::view approvals board', '::view client-desk-updates all',
  ].join('\n'))

  const list = [{
    id: 'onboarding', name: t('Client onboarding', 'Tiếp nhận khách hàng'), icon: 'ListChecks:action',
    order: 1, by, at, start: today, repeat: { every: 'never' as const }, who: [by],
    steps: [
      { id: 'scope', ask: 'tick' as const, words: t('Agree on the scope and delivery date', 'Thống nhất phạm vi và ngày bàn giao') },
      { id: 'reviewer', ask: 'tick' as const, words: t('Confirm the reviewer and review date', 'Xác nhận người duyệt và ngày duyệt') },
      { id: 'update', ask: 'tick' as const, words: t('Draft the first client desk update', 'Soạn cập nhật đầu tiên cho khách hàng') },
    ],
  }]

  if (!options.examples) {
    return { ...held, list }
  }

  const rows: Row[] = [...(held.row ?? [])]
  function add(tableId: string, id: string, name: string, state: string, days: number, links: Row['values'] = {}) {
    const values = { name, [tableId === 'tasks' ? taskState : 'state']: state, who: [by], due: dayAfter(today, days), ...links }
    rows.push({ id, table: tableId, order: rows.length + 1, values, by, at, made: at })
  }
  const [creator, partner] = ['Juno Ash', 'Vela Noor']
  add('projects', 'launch', t('Portfolio launch', 'Ra mắt hồ sơ năng lực'), 'active', 5, { client: ['cl-juno'] })
  add('projects', 'intake', t('Website refresh', 'Làm mới trang web'), 'brief', 3, { client: ['cl-vela'] })
  add('deliverables', 'preview', t('Homepage preview', 'Bản xem trước trang chủ'), 'review', 2, { project: ['launch'] })
  add('deliverables', 'brief', t('Design brief', 'Yêu cầu thiết kế'), 'draft', 3, { project: ['intake'] })
  add('approvals', 'layout', t('Approve the mobile layout', 'Duyệt bố cục di động'), 'pending', 1, { deliverable: ['preview'] })
  add('tasks', 'test', t('Check navigation on a small screen', 'Kiểm tra điều hướng trên màn hình nhỏ'), 'doing', 0, { project: ['launch'], deliverable: ['preview'] })
  add('tasks', 'kickoff', t('Confirm who reviews the brief', 'Xác nhận người duyệt yêu cầu'), 'todo', 0, { project: ['intake'], deliverable: ['brief'] })
  add('client-desk-updates', 'review', t('The homepage preview is ready. Please review the mobile layout.', 'Bản xem trước trang chủ đã sẵn sàng. Vui lòng xem bố cục di động.'), 'draft', 1, { project: ['launch'], approval: ['layout'] })
  add('client-desk-updates', 'request', t('Which pages should we keep in the new site?', 'Bạn muốn giữ lại những trang nào trên trang web mới?'), 'draft', 0, { project: ['intake'] })

  return {
    ...held, row: rows, list: [...(held.list ?? []).filter((one) => one.id !== list[0]!.id), ...list],
    thread: [...(held.thread ?? []), ...[creator!, partner!].map((name, i) => ({
      id: i ? 'partner-intake' : 'creator-review', wire: 'pretend' as const, who: { name }, row: i ? 'cl-vela' : 'cl-juno',
      state: i ? 'open' as const : 'waiting' as const, whose: by, read: {}, at: at - (i + 1) * DAY, made: at - (i + 1) * DAY,
    }))],
    turn: [...(held.turn ?? []), ...[
      t('I have looked at the homepage preview. Can the mobile picture be larger?', 'Mình đã xem bản trang chủ. Ảnh trên điện thoại có thể to hơn không?'),
      t('Could we keep the booking page as it is in the new site?', 'Trang đặt lịch có thể giữ nguyên trên trang mới không?'),
    ].map((words, i) => ({ id: `${i ? 'partner-intake' : 'creator-review'}-1`, thread: i ? 'partner-intake' : 'creator-review', way: 'in' as const, by: '', at: at - (i + 1) * DAY, words }))],
  }
}

/** The made-up agency under the name asked for, with these pages on. */
function examples(house: Partial<House>, places: string[], ledger: House['ledger']): Held {
  const held = agency(house)
  Object.assign(held.house![0]!, { places, ledger })
  return held
}
