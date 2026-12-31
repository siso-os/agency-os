// origin: siso build. Six people who do not exist, for a business that is shown before anybody works in it: `withReady(bare(house), 'gym', { team: team() })`.
// The first is its owner, beside whoever opens it. Take them out under People, or never put them in.
import { PEOPLE } from '@siso-blocks/bos'
import { dayKey } from '../fields/values.ts'
import type { Lang, Person } from '../base/model.ts'

const DAY = 86_400_000
export function team(lang: Lang = 'en'): Person[] {
  const t = (en: string, vi: string) => (lang === 'vi' ? vi : en), long = (days: number) => dayKey(Date.now() - days * DAY)
  const one = (id: string, name: string, role: string, where: string, face: string, since: number, part: Partial<Person> = {}): Person => ({ id, name, role, team: where, email: `${id}@example.com`, photo: PEOPLE.find((each) => each.name === face)?.url, access: 'member', presence: 'here', boss: 'maya', since: long(since), ...part })
  const front = t('Front', 'Tiếp khách'), floor = t('Work', 'Làm việc'), office = t('Office', 'Văn phòng')
  return [
    one('maya', 'Maya Lindqvist', t('Runs the place', 'Điều hành'), office, 'designer', 1460, { access: 'owner', boss: undefined }), one('dev', 'Dev Rao', t('Books and bills', 'Sổ sách và hoá đơn'), office, 'accountant', 903),
    one('grace', 'Grace Bell', t('Front desk', 'Lễ tân'), front, 'florist', 611), one('oskar', 'Oskar Holm', t('Leads the work', 'Trưởng nhóm'), floor, 'warehouse lead', 1130),
    one('thao', 'Thao Vu', t('On the job', 'Nhân viên'), floor, 'driver', 372, { boss: 'oskar' }), one('sam', 'Sam Achebe', t('New here', 'Người mới'), floor, 'mechanic', 9, { boss: 'oskar' }),
  ]
}
