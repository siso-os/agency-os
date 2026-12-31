// origin: siso build. Words, history, worth, walls and role rules for Client drive. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { clientDrive } from './kinds.ts'

export const line: PageLine = {
  en: 'One drive for each client, with what is new on top',
  vi: 'Mỗi khách một kho tệp riêng, tệp mới nằm trên cùng',
}

export const said: SaidFor<typeof clientDrive> = {
  driveitem: {
    worth: 'free', reach: 'customers', says: 'no', wall: (one, { row }) => row(one.client),
    told: {
      en: { new: 'Put {name} in a client’s drive|Put {name} in a client’s drive|Put {n} files in client drives|Put {n} files in client drives', changed: 'Sorted {name}|Sort {name}|Sorted {n} files|Sort {n} files', gone: 'Took {name} out of a client’s drive|Take {name} out of a client’s drive|Took {n} files out of client drives|Take {n} files out of client drives' },
      vi: { new: 'Đưa {name} vào kho của khách|Đưa {n} tệp vào kho của khách', changed: 'Sắp xếp {name}|Sắp xếp {n} tệp', gone: 'Bỏ {name} khỏi kho của khách|Bỏ {n} tệp khỏi kho của khách' },
      about: (one, id, here) => ({ name: one.path || '…', where: '', at: '', ...(here ? { href: to('client-drive', one.client, id) } : {}) }),
    },
  },
  drivemark: {
    worth: 'free', reach: 'rows', says: 'no', wall: 'open',
    told: { en: { new: 'Looked through a client’s drive|Look through a client’s drive|Looked through {n} drives|Look through {n} drives', changed: 'Looked through a client’s drive|Look through a client’s drive|Looked through {n} drives|Look through {n} drives' }, vi: { new: 'Đã xem hết kho của khách|Đã xem hết {n} kho', changed: 'Đã xem hết kho của khách|Đã xem hết {n} kho' }, about: () => ({ name: '…', where: '', at: '' }) },
  },
}
