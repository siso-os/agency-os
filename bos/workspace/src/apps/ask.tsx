// origin: siso build. The question before an app is let in: what it is, where it leads back to, what it can do as you and what it never can. It
// stands alone in the window, without the menu, and says nothing at all inside somebody else's page.
import { useState, type ReactNode } from 'react'
import { Check, Laptop, X } from 'lucide-react'
import { Button, SkeletonText } from '@siso-blocks/bos/ui'
import { Face, LogoMark, isWord } from '@siso-blocks/bos'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import { to, words } from '../base/words.ts'
import { useLetIn } from './use-apps.ts'
import './apps.css'

const useT = words(
  {
    ask: 'Let {app} work as you?', own: 'Let a program on your computer work as you?', you: 'You are {name} here. {app} leads back to {host}.', ownLine: 'It calls itself {app}. Go on only if you started this yourself, a moment ago.', strange: 'We do not know this one. It calls itself {app} and leads back to {host}. Go on only if you started this yourself.', by: 'It says so at {by}.',
    can: 'It can', never: 'It never can', see: 'See what you see here', seeLine: 'But never what people are paid, nor their account numbers', change: 'Add and change rows, pages and dates', changeLine: 'Under your name, with {app} beside it. You can take it back.', first: 'Ask you first', firstLine: 'Before it writes to somebody, touches money or settings, or takes something away',
    yes: 'Say yes for you, not even to itself', rights: 'Change who may do what', more: 'Do more than you may yourself',
    both: 'Read and change', reads: 'Only read', how: 'How far may it go?', let: 'Let {app} in', no: 'No', ends: 'You can end it any time in the settings, under Connected apps.', going: 'Going back to {host}…',
    over: 'This question is over', overLine: 'It stands for ten minutes and is answered once. Begin again in your app.', framed: 'Open this in a window of its own', framedLine: 'It stands inside another page. Nobody should be able to put something over it.', home: 'To the first page', done: '{app} is connected', doneLine: 'It works as you now.', list: 'Connected apps',
  },
  {
    ask: 'Cho {app} làm việc thay bạn?', own: 'Cho một chương trình trên máy tính làm việc thay bạn?', you: 'Ở đây bạn là {name}. {app} sẽ quay về {host}.', ownLine: 'Nó tự gọi là {app}. Chỉ tiếp tục nếu chính bạn vừa bắt đầu việc này.', strange: 'Chúng tôi không biết ứng dụng này. Nó tự gọi là {app} và sẽ quay về {host}. Chỉ tiếp tục nếu chính bạn vừa bắt đầu.', by: 'Theo thông tin tại {by}.',
    can: 'Ứng dụng có thể', never: 'Không bao giờ có thể', see: 'Xem những gì bạn xem được ở đây', seeLine: 'Nhưng không bao giờ xem lương hay số tài khoản của mọi người', change: 'Thêm và sửa dòng, trang, ngày', changeLine: 'Dưới tên bạn, có ghi {app} bên cạnh. Bạn có thể hoàn tác.', first: 'Hỏi bạn trước', firstLine: 'Trước khi viết cho ai, đụng đến tiền hay cài đặt, hoặc xoá thứ gì',
    yes: 'Đồng ý thay bạn, kể cả với chính nó', rights: 'Đổi ai được làm gì', more: 'Làm nhiều hơn quyền của bạn',
    both: 'Xem và sửa', reads: 'Chỉ xem', how: 'Được làm đến đâu?', let: 'Cho {app} vào', no: 'Không', ends: 'Bạn có thể ngắt bất cứ lúc nào trong Cài đặt, Ứng dụng đã kết nối.', going: 'Đang quay về {host}…',
    over: 'Yêu cầu này đã hết hạn', overLine: 'Yêu cầu chỉ có hiệu lực mười phút và trả lời một lần. Hãy bắt đầu lại trong ứng dụng.', framed: 'Hãy mở trong cửa sổ riêng', framedLine: 'Trang này đang nằm trong một trang khác. Không ai được phép đặt thứ gì lên trên nó.', home: 'Về trang đầu', done: '{app} đã kết nối', doneLine: 'Giờ ứng dụng làm việc thay bạn.', list: 'Ứng dụng đã kết nối',
  },
)
const fill = (line: string, said: Record<string, string>) => line.replace(/\{(\w+)\}/g, (all, key: string) => said[key] ?? all)
/** The name of a program we cannot vouch for is what it says of itself: it stands in quotes. */
function Card({ title, line, children }: { title: string; line?: ReactNode; children?: ReactNode }) {
  const house = useHouse()
  return <main className="ws ws-letin"><section><p>{house.logo ? <LogoMark of={house.logo} name={house.name} size={isWord(house.logo) ? 26 : 30} /> : <Glyph icon={house.mark} or="Layers" size={20} />}{isWord(house.logo) ? null : house.name}</p><h1>{title}</h1>{line}{children}</section></main>
}
function Can({ on = true, says, line }: { on?: boolean; says: string; line?: string }) { return <li data-on={on || undefined}>{on ? <Check aria-hidden="true" /> : <X aria-hidden="true" />}<span>{says}{line ? <small>{line}</small> : null}</span></li> }
export default function Ask({ id }: { id: string }) {
  const t = useT(), { source } = useBox(), me = useMe(), said = useLetIn(id), [reads, setReads] = useState(false), [busy, setBusy] = useState(false), [state, setState] = useState<'going' | 'over' | 'done' | null>(null)
  if (window.top !== window.self) return <Card title={t.framed} line={<p>{t.framedLine}</p>} />
  if (said === undefined) return <Card title={'\u00a0'}><SkeletonText lines={4} /></Card>
  if (!said || state === 'over') return <Card title={t.over} line={<p>{t.overLine}</p>}><nav><a className="ws-do" href={to('home')}>{t.home}</a></nav></Card>
  const app = said.known ? said.name : `“${said.name}”`, { host } = said, words = (line: string) => fill(line, { app, host, name: me.name, by: said.by ?? '' }), only = reads || !said.writes
  if (state === 'done') return <Card title={words(t.done)} line={<p>{t.doneLine}</p>}><nav><a className="ws-do" href={to('settings', 'apps')}>{t.list}</a></nav></Card>
  const answer = async (yes: boolean) => { setBusy(true); try { const there = await source.apps!.answer(id, yes, only); if (there.startsWith('#')) { if (yes) setState('done'); else location.hash = there; return } setState('going'); location.assign(there) } catch { setState('over') } finally { setBusy(false) } }
  return <Card title={said.computer ? t.own : words(t.ask)} line={<p className="ws-letin-who">{said.computer ? <Laptop aria-hidden="true" /> : <Face name={me.name} src={me.photo} size={36} />}<span>{words(said.computer ? t.ownLine : said.known ? t.you : t.strange)}{said.by && !said.known ? ` ${words(t.by)}` : ''}</span></p>}>
    {said.writes ? <fieldset><legend>{t.how}</legend>{([[false, t.both], [true, t.reads]] as const).map(([value, label]) => <label key={label}><input type="radio" name="far" checked={reads === value} onChange={() => setReads(value)} />{label}</label>)}</fieldset> : null}
    <h2>{t.can}</h2><ul><Can says={t.see} line={t.seeLine} />{only ? null : <><Can says={t.change} line={words(t.changeLine)} /><Can says={t.first} line={t.firstLine} /></>}</ul>
    <h2>{t.never}</h2><ul>{only ? <Can on={false} says={t.change} /> : null}<Can on={false} says={t.yes} /><Can on={false} says={t.rights} /><Can on={false} says={t.more} /></ul>
    <nav><Button size="lg" disabled={busy || state === 'going'} onClick={() => void answer(true)}>{state === 'going' ? words(t.going) : words(t.let)}</Button><button type="button" className="ws-quiet" disabled={busy} onClick={() => void answer(false)}>{t.no}</button></nav>
    <p>{t.ends}</p>
  </Card>
}
