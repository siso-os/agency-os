// origin: siso build. What can go wrong, by kind, and which of it may wake somebody: the house says so, and until it does this is how it is. Pure.
import type { House } from '../base/model.ts'
import type { Two } from '../keys/services.ts'

/** `now` rings a phone at any hour, `morning` waits until the night is over. */
export type Level = 'now' | 'morning'
export type Alarm = 'customers' | 'sending' | 'backup' | 'arrive' | 'jobs'
/** `[usual, what it is, what it means]`. What stops a customer cannot wait; everything else can. */
export const ALARMS: Record<Alarm, [usual: Level, name: Two, line: Two]> = {
  customers: ['now', ['A customer cannot go on', 'Khách bị kẹt'], ['Their page breaks, or what they send does not come in', 'Trang của khách bị lỗi, hoặc khách gửi mà không vào được']],
  sending: ['now', ['Messages do not go out', 'Tin không gửi được'], ['Reminders and answers to customers stand still', 'Tin nhắc và trả lời khách đang dừng']],
  backup: ['morning', ['The backup is not good', 'Bản sao lưu có vấn đề'], ['Too old, too small, or it does not open', 'Quá cũ, quá nhỏ hoặc không mở được']],
  arrive: ['morning', ['Something did not come', 'Có thứ chưa đến'], ['Something that should report here is late', 'Một nơi cần báo về đây đang trễ']],
  jobs: ['morning', ['Something stopped running', 'Có việc ngừng chạy'], ['One of the things that run by themselves', 'Một trong những việc tự chạy']],
}
export const KINDS_OF_ALARM = Object.keys(ALARMS) as Alarm[]
export const levelOf = (house: Pick<House, 'alarms'> | undefined, kind: Alarm): Level => { const said = house?.alarms?.[kind]; return said === 'now' || said === 'morning' ? said : ALARMS[kind][0] }
/** The night of whoever runs the place. */
export const NIGHT = { from: '22:00', until: '07:00' }
/** The jobs that carry words to customers: when they stand still, a customer waits. */
const SENDS = new Set(['send', 'remind', 'later'])
export const kindOfJob = (id: string): Alarm => (SENDS.has(id) ? 'sending' : id === 'copy' || id === 'copies' || id === 'offsite' ? 'backup' : 'jobs')
