// origin: siso build. What a house does with everybody who is new, until it says it does something else. Any trade can begin with it: a counter, a practice, a studio.
import type { Box } from '../base/box.ts'
import { newId, type House, type Lang, type Person, type Role, type Stay, type StayStep } from '../base/model.ts'
import { limitsOf } from '../roles/api.ts'
import { roleSays } from '../roles/say.ts'
import type { World } from '../base/line.ts'
import { teamNamed } from '../base/teams.ts'

export function usualSteps(lang: Lang): StayStep[] {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en)
  return [
    { id: 'link', words: t('Send the invitation', 'Gửi lời mời'), whose: 'owner', sees: 'link' },
    { id: 'in', words: t('Signs in', 'Đăng nhập'), whose: 'them', sees: 'in', after: ['link'] },
    { id: 'form', words: t('Fills in their details', 'Điền thông tin của mình'), whose: 'them', sees: 'form', after: ['in'], fill: [
      { id: 'phone', words: t('Your phone number', 'Số điện thoại'), ask: 'words' }, { id: 'near', words: t('Whom do we call if something happens to you?', 'Có chuyện gì thì gọi cho ai?'), ask: 'words' },
      { id: 'account', words: t('The account your pay goes to', 'Tài khoản nhận lương'), help: t('Only you and whoever pays you can read this.', 'Chỉ bạn và người trả lương đọc được.'), ask: 'words', hush: true }] },
    { id: 'paper', words: t('Send the contract', 'Gửi hợp đồng'), whose: 'above', sees: 'signed' },
    { id: 'pay', words: t('Write down what they are paid', 'Ghi mức lương'), whose: 'owner', sees: 'paid', after: ['paper'] },
    { id: 'place', words: t('Key, name tag and a place for their things', 'Chìa khoá, bảng tên và chỗ để đồ'), whose: 'above' },
    { id: 'shift', words: t('Works the first shift', 'Làm ca đầu tiên'), whose: 'them', sees: 'shift', after: ['in', 'paper'] },
    { id: 'talk', words: t('Ask how the first week was', 'Hỏi thăm sau tuần đầu'), whose: 'above', after: ['shift'] },
  ]
}
export const stepsFor = (house: House) => house.joins?.steps ?? usualSteps(house.lang)
type Here = Pick<World, 'all' | 'one'>
/** What somebody new in this team starts with: what the team gives, else what the house gives. A role that is gone gives nothing. */
export function rolesFor(here: Here, team: string | undefined): string[] {
  const house = here.one('house', 'house'), own = teamNamed(here, team)?.roles, all = own?.length ? own : house?.joins?.roles ?? []
  return all.filter((id) => !!here.one('role', id))
}
/** In one sentence: what they see and may do from the first day. `open`: they would see everything although this house has roles, which nobody meant. */
export function opensWhat(box: Pick<Box, 'all' | 'one'>, one: Pick<Person, 'access' | 'roles'> & Partial<Person>, lang: Lang): { words: string; open: boolean } {
  const vi = lang === 'vi', roles = (one.roles ?? []).flatMap((id) => box.one('role', id) ?? [])
  if (one.access === 'owner') return { words: vi ? 'Là chủ: thấy và đổi được mọi thứ.' : 'An owner: sees and changes everything.', open: false }
  if (!roles.length && !limitsOf(box as World, { id: '', name: '', role: '', team: '', email: '', ...one }).length) return { words: vi ? 'Không có vai trò: thấy mọi thứ mà người làm ở đây thấy.' : 'No role: they see everything that people who work here see.', open: box.all('role').length > 0 }
  return { words: roles.map((role: Role) => roleSays(box, role, lang).slice(0, 3).join(' ')).join(' '), open: false }
}
/** Somebody new, and the thread of what has to happen for them. */
export function bringIn(box: Box, given: { name: string; email?: string; job?: string; team?: string; dept?: string; first?: string; boss?: string; roles?: string[] }, id = newId()): Person {
  const house = box.one('house', 'house')!, roles = given.roles ?? rolesFor(box, given.team), now = Date.now()
  return box.together(() => {
    const person = box.put('person', { id, name: given.name.trim(), role: given.job?.trim() ?? '', team: given.team?.trim() ?? '', email: given.email?.trim() ?? '', access: 'member', presence: 'away', ...(given.dept ? { dept: given.dept } : {}), ...(given.first ? { since: given.first } : {}), ...(given.boss ? { boss: given.boss } : {}), ...(roles.length ? { roles } : {}) })
    const asked = box.one('stay', id), more = { steps: stepsFor(house), ...(given.first ? { first: given.first } : {}), at: now }
    if (asked) box.patch('stay', id, { ...more, asks: undefined })
    else box.put('stay', { id, trail: [], by: box.me, ...more } satisfies Stay)
    return person
  })
}
