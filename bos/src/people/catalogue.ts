// origin: siso build (x50-bank). The people components' bank entries (docs/bank.json is made from these).
import type { BankEntry } from '../core/entry.ts'

const dir = 'bos/src/people'
export const PEOPLE_ENTRIES: BankEntry[] = [
  {
    id: 'staff-chip', name: 'StaffChip', job: 'people',
    summary: 'A person in a row: initials avatar, name, role and presence as a dot plus a word; long names cut with … and shown in full on hover.',
    use_when: ['Who made a document, who is assigned, who is on shift', 'Approval, timeline and outbox rows'],
    avoid_when: ['Picking a person (use SearchSelect)', 'A customer (use CustomerCard)'],
    origin: 'component library UserRolesTable.tsx (role per person, pattern only); hub has no staff-chip pick; built on the kit.',
    files: [`${dir}/staff-chip.tsx`, `${dir}/people.css`],
  },
  {
    id: 'permission-denied', name: 'PermissionDenied', job: 'people',
    summary: 'One honest line when a person cannot do something: what they tried, the right it needs, who grants it, and a button to ask that then says it is waiting.',
    use_when: ['A screen, drawer or action the role may not use', 'Masked money where the person may ask for the right'],
    avoid_when: ['A signed-out session (send to sign-in)', 'Data that is just missing (use the empty state)'],
    origin: 'component library usePermissions.tsx (throws ROLE_PERMISSIONS_*_FORBIDDEN, no UI) and ProtectedRoute.tsx; kit StateNotice forbidden; hub "permission denied": no hit.',
    files: [`${dir}/permission-denied.tsx`, `${dir}/people.css`],
  },
  {
    id: 'approval-card', name: 'ApprovalCard', job: 'people',
    summary: 'One request in the approval book: what, how much, who asked and when, why, the lines it changes, and Duyệt / Từ chối; the creator never approves their own, rejecting needs a reason, a decided card says who and when.',
    use_when: ['/duyet (Nơi duyệt) and any cross-module change that goes through the approval book', 'Agent proposals that a person signs off'],
    avoid_when: ['A yes/no confirm of your own action (use ConfirmDialog)'],
    origin: 'component library approvals.tsx (approval list, pattern) and AGENTS.md rule 2; hub 21st:theshanelevine__approval-card and 21st:educalvolpz__ai-approval are rung 4 (idea only, no code taken).',
    files: [`${dir}/approval-card.tsx`, `${dir}/people.css`],
  },
]
