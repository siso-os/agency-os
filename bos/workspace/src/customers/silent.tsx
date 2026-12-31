// origin: siso build. The clients nobody was in touch with, the longest first: the one line on the bell opens this, and each opens that client.
import { ContactFace } from '../base/bust.tsx'
import { useBox, useHeard, useHouse } from '../base/box.ts'
import { to, words } from '../base/words.ts'
import { quietClients, quietSays } from './quiet.ts'

const useT = words(
  { why: 'No post, file, message or call for 10 days or more.', days: '{n} days', done: 'Everybody has heard from us lately.' },
  { why: 'Đã 10 ngày trở lên không có bài đăng, tệp, tin nhắn hay cuộc gọi.', days: '{n} ngày', done: 'Gần đây khách nào cũng đã được liên hệ.' },
)
export function useSilent() { const box = useBox(), { lang } = useHouse(); useHeard(); return quietSays(quietClients(box), lang) }
export function Silent() {
  const t = useT(), { first, days } = useSilent()
  return <div className="ws-cust-silent">
    <p className="ws-cust-soft">{first.length ? t.why : t.done}</p>
    <ul>{first.map((one) => <li key={one.id}><a href={to('customers', one.id)}><ContactFace name={one.name} size={40} /><b>{one.name}</b><span>{t.days.replace('{n}', String(days(one.since)))}</span></a></li>)}</ul>
  </div>
}
