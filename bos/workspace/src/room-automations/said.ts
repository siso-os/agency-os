// origin: siso build. Words, history, worth, walls and role rules for Room automations. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { roomAutomations } from './kinds.ts'

export const line: PageLine = {
  en: 'What a client’s room hears by itself, and only that room',
  vi: 'Tin tự gửi vào phòng của từng khách, không lẫn sang phòng khác',
}

export const said: SaidFor<typeof roomAutomations> = {
  clientroom: {
    worth: 'free', reach: 'setup', says: 'no', wall: (one, { row }) => row(one.client),
    told: {
      en: { new: 'Gave the room {name} to a client|Give the room {name} to a client|Gave {n} rooms to clients|Give {n} rooms to clients', changed: 'Changed the room {name}|Change the room {name}|Changed {n} rooms|Change {n} rooms' },
      vi: { new: 'Gắn phòng {name} với khách|Gắn {n} phòng với khách', changed: 'Sửa phòng {name}|Sửa {n} phòng' },
      about: (one) => ({ name: one.name || '…', where: '', at: '', href: to('room-automations', 'rooms') }),
    },
  },
  roomrule: {
    worth: 'free', reach: 'setup', says: 'no', wall: (one, { row }) => row(one.client),
    told: {
      en: { new: 'Set up {name}|Set up {name}|Set up {n} automations|Set up {n} automations', changed: 'Changed {name}|Change {name}|Changed {n} automations|Change {n} automations', gone: 'Took out {name}|Take out {name}|Took out {n} automations|Take out {n} automations' },
      vi: { new: 'Đặt tin tự gửi {name}|Đặt {n} tin tự gửi', changed: 'Sửa tin tự gửi {name}|Sửa {n} tin tự gửi', gone: 'Bỏ tin tự gửi {name}|Bỏ {n} tin tự gửi' },
      about: (one, id, here) => ({ name: one.name || '…', where: '', at: '', ...(here ? { href: to('room-automations', id) } : {}) }),
    },
  },
  roomrun: {
    worth: 'free', reach: 'talk', says: 'no', wall: (one, { row }) => row(one.client),
    told: { en: { new: 'An automation spoke in a client’s room|Let an automation speak in a client’s room|Automations spoke {n} times|Let automations speak {n} times' }, vi: { new: 'Đã tự gửi tin vào phòng của khách|Đã tự gửi {n} tin' }, about: () => ({ name: '…', where: '', at: '', href: to('room-automations') }) },
  },
}
