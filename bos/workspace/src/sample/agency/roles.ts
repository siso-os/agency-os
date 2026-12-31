// origin: siso build. Who may open what in the made-up agency. Three roles from the product's own drafts: the leads run things, one keeps the
// money, everybody else does the work and never sees money or pay. The talent login (talent.ts) needs none: it opens its own page only.
import type { Held, Person, Role, Table } from '../../base/model.ts'
import { draftOf } from '../../roles/ready.ts'
import { OWNLY, READ } from '../../roles/things.ts'
import type { Agency } from './open.ts'

export const LEADS = ['yara', 'mateo', 'dara', 'rosa', 'clara', 'oscar']
export const BOOKKEEPER = 'bruno'
export const STAFF = ['june', 'kofi', 'elsa', 'nils', 'amina', 'viktor', 'tariq', 'mina', 'lucas', 'petra', 'sami', 'hugo', 'leila', 'grace']
/** The pages of an agency that the drafts, made for any business, do not name. */
const AGENCY = ['reach', 'shows', 'studio', 'talent', 'cover', 'retainer', 'bespoke', 'repeats', 'hiring', 'accounts', 'partners', 'claims', 'targets', 'post-views', 'client-drive', 'room-automations', 'training', 'quests', 'coach']
const DOING = ['inbox', 'customers', 'reach', 'tables', 'calendar', 'docs', 'files', 'talk', 'checks', 'time', 'daily', 'ways', 'targets', 'post-views', 'client-drive', 'room-automations', 'claims', 'training', 'quests', 'coach']

export const rolesOf = ({ t, at, held }: Agency): Held => {
  const tables = (held.table ?? []) as Table[], box = { all: () => tables as never }, vi = t('en', 'vi') === 'vi'
  const manager = draftOf(box, 'manager', vi), books = draftOf(box, 'accounts', vi)
  const role: Role[] = [
    { ...manager, id: 'ag-role-manager', order: 1, opens: [...new Set([...manager.opens, ...AGENCY])], by: 'iris', at: at(-60) },
    { ...books, id: 'ag-role-books', order: 2, opens: [...new Set([...books.opens, 'customers', 'claims', 'revshare', 'training', 'quests', 'coach'])], parts: { ...books.parts, customers: READ }, by: 'iris', at: at(-60) },
    {
      id: 'ag-role-staff', name: t('Staff', 'Nhân viên'), icon: 'Users', order: 3, opens: DOING, by: 'iris', at: at(-60),
      parts: { customers: { sees: 'all', change: true }, files: { sees: 'all', add: true }, marketing: { sees: 'all', add: true, change: true }, docs: READ, plan: READ, days: OWNLY, hours: OWNLY, checks: OWNLY },
      tables: {}, rest: { ...READ, money: 'hidden' },
    },
  ]
  const person = [...LEADS.map((id) => ({ id, roles: ['ag-role-manager'] })), { id: BOOKKEEPER, roles: ['ag-role-books'] }, ...STAFF.map((id) => ({ id, roles: ['ag-role-staff'] }))] as Person[]
  return { role, person }
}
