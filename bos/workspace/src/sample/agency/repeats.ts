// origin: siso build. What the made-up agency's customers pay for again and again, beside the hours that are agreed with them.
import type { Held } from '../../base/model.ts'
import { repeating, type Going } from '../common/repeats.ts'
import type { Agency } from './open.ts'

export function repeatsOf({ now, t, house, people, held }: Agency): Held {
  const by = (people.find((one) => one.access === 'owner') ?? people[0]!).id, going: Going[] = [
    { id: 'ag-rep-willow', who: 'Willow Dance School', email: 'office@willowdance.example', words: t('Website care', 'Chăm sóc trang web'), every: 'month', price: [[18_000, 11], [24_000, 5]], on: 1 },
    { id: 'ag-rep-harbor', who: 'Tidewater Museum', email: 'accounts@tidewater.example', words: t('Hosting and backups', 'Lưu trữ và sao lưu'), every: 'month', price: [[9_500, 10]], on: 1 },
    { id: 'ag-rep-brass', who: 'Brass Lane Coffee', email: 'hello@brasslane.example', words: t('Two films a month', 'Hai phim mỗi tháng'), every: 'month', price: [[55_000, 7], [70_000, 3]], on: 10 },
    { id: 'ag-rep-pine', who: 'Pinecrest Hotels', email: 'marketing@pinecrest.example', words: t('Licence for our photo library', 'Giấy phép thư viện ảnh'), every: 'year', price: [[140_000, 8]], on: 4 },
    { id: 'ag-rep-orbit', who: 'Orbit Climbing', email: 'team@orbitclimbing.example', words: t('Posting and replies', 'Đăng bài và trả lời'), every: 'month', price: [[36_000, 6]], on: 15, late: 1 },
    { id: 'ag-rep-salt', who: 'Salt & Thyme', email: 'kitchen@saltandthyme.example', words: t('Menu photos', 'Ảnh thực đơn'), every: 'quarter', price: [[72_000, 9]], on: 1, ended: [1, t('They take their own now', 'Họ tự chụp từ giờ')] },
  ]
  return repeating(going, { house, by, now, bill: held.bill ?? [] })
}
