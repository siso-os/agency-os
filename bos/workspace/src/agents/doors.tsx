// origin: siso build. One page with every way into the house that is not a person at a screen: whose it is, what it is for, when it last came in.
// One press shuts one of them, one shuts them all. What was shut stays on the page until it is left, so somebody sees which it was.
import { useState } from 'react'
import { ArrowLeft, KeyRound, X } from 'lucide-react'
import { Button, StateNotice, useToast } from '@siso-blocks/bos/ui'
import { usePeople } from '../base/box.ts'
import { Nothing } from '../base/nothing.tsx'
import { Pop } from '../base/pop.tsx'
import { to, when, words } from '../base/words.ts'
import { isIdle, type Way } from './door.ts'
import { Who } from './face.tsx'
import { useDoor } from './use-door.ts'
import './agents.css'

const useT = words(
  { back: 'All agents', one: 'way into the house', many: 'ways into the house', idle: '{n} not used for a month', allUsed: 'Each was used in the last month', none: 'Nobody has a way in', noneLine: 'When an agent gets a key, or somebody connects an app of their own, it stands here: whose it is, what for, and when it last came in.', here: 'Without a server nothing comes in', hereLine: 'This one lives in your browser only.', failed: 'It could not be read just now.', again: 'Try again', agent: 'An agent', app: 'Their own app', key: 'A key of their own', used: 'last used {when}', never: 'not used yet', until: 'until {when}', shut: 'Shut', shutOf: 'Shut the way of {name}', isShut: 'Shut', all: 'Shut all of them', sure: 'Everything that comes in here stops at once: your agents, and the apps of everybody. Each needs a new key to come back.', yes: 'Shut all {n}', some: '{n} did not shut. Try those again.', gone: 'Every way in is shut', old: 'Not used for a month',
    f_agent: 'Works as {name}', f_app: 'Does what {name} may, and asks before it sends', f_all: 'Does what {name} may, and asks before it sends', f_read: 'Only reads', f_lists: 'Fills lists', f_goods: 'Words and pictures of products', f_write_specs: 'Suggests product facts', f_pages: 'Writes pages' },
  { back: 'Tất cả trợ lý', one: 'lối vào', many: 'lối vào', idle: '{n} lối không dùng một tháng', allUsed: 'Lối nào cũng được dùng trong tháng qua', none: 'Chưa ai có lối vào', noneLine: 'Khi trợ lý có khoá, hoặc ai đó nối ứng dụng của mình, lối vào sẽ hiện ở đây: của ai, để làm gì, dùng lần cuối khi nào.', here: 'Không có máy chủ thì không có lối vào', hereLine: 'Bản này chỉ nằm trong trình duyệt của bạn.', failed: 'Lúc này chưa đọc được.', again: 'Thử lại', agent: 'Trợ lý', app: 'Ứng dụng riêng', key: 'Khoá riêng', used: 'dùng lần cuối {when}', never: 'chưa dùng', until: 'đến {when}', shut: 'Đóng', shutOf: 'Đóng lối vào của {name}', isShut: 'Đã đóng', all: 'Đóng tất cả', sure: 'Mọi thứ vào đây sẽ dừng ngay: trợ lý và ứng dụng của mọi người. Muốn vào lại phải có khoá mới.', yes: 'Đóng cả {n}', some: '{n} lối chưa đóng được. Hãy thử lại.', gone: 'Đã đóng mọi lối vào', old: 'Một tháng không dùng',
    f_agent: 'Làm việc với tên {name}', f_app: 'Làm những gì {name} được làm, hỏi trước khi gửi', f_all: 'Làm những gì {name} được làm, hỏi trước khi gửi', f_read: 'Chỉ đọc', f_lists: 'Điền danh sách', f_goods: 'Chữ và hình sản phẩm', f_write_specs: 'Đề xuất thông số sản phẩm', f_pages: 'Viết trang' },
)
export function Doors() {
  const t = useT(), people = usePeople(), { toast } = useToast(), door = useDoor(), [now] = useState(Date.now), [busy, setBusy] = useState(false), all = door.all ?? [], idle = all.filter((one) => isIdle(one, now)).length
  const run = async (what: () => Promise<unknown>) => { setBusy(true); try { await what() } catch (error) { toast({ type: 'error', title: error instanceof Error ? error.message : String(error) }) } finally { setBusy(false) } }
  const every = () => run(async () => { const left = await door.every(); toast(left.length ? { type: 'error', title: t.some.replace('{n}', String(left.length)) } : { title: t.gone }) })
  const line = (one: Way, shut: boolean) => { const person = people.get(one.who), name = person?.name ?? '?', old = !shut && isIdle(one, now), what = one.is === 'agent' ? t.f_agent : one.reads ? t.f_read : t[`f_${one.for ?? 'all'}`]; return (
    <li key={`${one.is}${one.id}`} data-shut={shut || undefined}><Who person={person} size={40} /><span><b>{one.name || (one.end ? `…${one.end}` : t[one.is])}</b><small>{one.is === 'agent' ? t.agent : `${name} · ${t[one.is]}`}</small></span><span>{what.replace('{name}', name)}{one.until ? <small>{t.until.replace('{when}', when(one.until))}</small> : null}</span><span>{one.used ? t.used.replace('{when}', when(one.used)) : t.never}{old ? <small className="ws-door-old">{t.old}</small> : null}</span>{shut ? <em>{t.isShut}</em> : <button type="button" className="ws-quiet" disabled={busy} aria-label={t.shutOf.replace('{name}', one.name || name)} onClick={() => void run(() => door.one(one))}><X aria-hidden="true" />{t.shut}</button>}</li>) }
  return (
    <div className="ws-sheet ws-doors">
      <a data-up="" className="ws-quiet" href={to('agents')}><ArrowLeft aria-hidden="true" />{t.back}</a>
      {door.failed ? <StateNotice kind="error" title={t.failed} action={<Button size="sm" onClick={() => void door.load()}>{t.again}</Button>} /> : !door.all ? null : !all.length && !door.shut.length ? <Nothing scene="night-desk" title={door.here ? t.none : t.here} line={door.here ? t.noneLine : t.hereLine} /> : <>
        <header><h1><strong>{all.length}</strong> {all.length === 1 ? t.one : t.many}</h1><p>{idle ? t.idle.replace('{n}', String(idle)) : all.length ? t.allUsed : t.gone}</p>{all.length ? <Pop label={t.all} align="end" trigger={<button type="button" className="ws-do" data-quiet="" disabled={busy}><KeyRound aria-hidden="true" /><span>{t.all}</span></button>}>{(close) => <div className="ws-field-form"><p>{t.sure}</p><footer><Button size="sm" variant="destructive" onClick={() => { close(); void every() }}>{t.yes.replace('{n}', String(all.length))}</Button></footer></div>}</Pop> : null}</header>
        <ul>{all.map((one) => line(one, false))}{door.shut.map((one) => line(one, true))}</ul>
      </>}
    </div>
  )
}
