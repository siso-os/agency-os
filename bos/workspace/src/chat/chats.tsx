// origin: siso build. Answering from a chat: which of them are connected, what the owner allows, and beside it a card as it is really sent,
// with the first thing that waits for you in it.
import { Check, MessageCircle, Send } from 'lucide-react'
import { minorDigits } from '@siso-blocks/bos'
import { Button, Switch } from '@siso-blocks/bos/ui'
import { asksOf } from '../asks.ts'
import { useBox, useHouse, useMe } from '../base/box.ts'
import { called } from '../base/called.ts'
import { when, words } from '../base/words.ts'
import { cents, major, minor } from '../money/sums.ts'
import { code, codePath } from '../doors/qr.ts'
import { isOwner } from '../base/line.ts'
import { cardOf, endedSays, numbered, type Card } from './card.ts'
import { tells } from './told.ts'
import { CHAT_NAME, CHAT_WAYS, type ChatRules, type ChatWay } from './names.ts'
import { useChats } from './use-chats.ts'
import './chat.css'

const useT = words(
  { title: 'Or answer in a chat', line: 'What waits for your yes comes to your own Telegram, WhatsApp or Zalo, with the sum and what you can answer. Nobody gets it who did not ask for it.', connect: 'Connect', stop: 'Stop', since: 'Connected {when}', not: 'Not connected', go: 'Open {name}', scan: 'Or point your phone at this. In {name}, send the word that stands there already.', type: 'Or point your phone at this. In {name}, send these eight figures:', waits: 'Waiting for your word…', isYou: 'Is this you on {name}?', check: 'The same number stands in the chat:', only_: 'Say yes only if you see it there. Whoever holds this chat can answer in your name.', mine: 'Yes, connect it', notMine: 'No, not me', day: '{name} takes our cards for a while after you last wrote there. Until {when}.', dayOver: '{name} takes our cards only for a while after you last wrote there. Write any word and new cards come again. What waited meanwhile stands in the workspace.', read: 'Whoever runs the chat can read what a card says.', key: 'An owner has to join {name} under “Outside services” first.', address: 'It works once this workspace has an address of its own on the internet.', off: '{name} is switched off under “Sending outside”.',
    allow: 'Answers may come from', most: 'Up to this sum', mostLine: 'Above it the card only opens the workspace. Left empty, every sum does.', only: 'Up to {sum}. Above that the card opens the workspace.', none: 'Every card with a sum on it opens the workspace.', shows: 'How it looks there', sample: 'Pay the supplier {sum}', open: 'Open', yes: 'Yes', no: 'No', nobody: 'An owner has not switched this on.' },
  { title: 'Hoặc trả lời trong chat', line: 'Việc chờ bạn duyệt sẽ đến Telegram, WhatsApp hoặc Zalo của bạn, kèm số tiền và cách trả lời. Ai không chọn thì không nhận.', connect: 'Kết nối', stop: 'Ngắt', since: 'Đã kết nối {when}', not: 'Chưa kết nối', go: 'Mở {name}', scan: 'Hoặc quét mã này bằng điện thoại. Trong {name}, hãy gửi dòng chữ đã có sẵn.', type: 'Hoặc quét mã này bằng điện thoại. Trong {name}, hãy gửi tám chữ số này:', waits: 'Đang chờ tin của bạn…', isYou: 'Đây có phải bạn trên {name} không?', check: 'Trong đoạn chat cũng có số này:', only_: 'Chỉ duyệt khi bạn thấy số đó trong chat. Ai giữ đoạn chat này sẽ trả lời được thay bạn.', mine: 'Đúng, kết nối', notMine: 'Không phải tôi', day: '{name} nhận thẻ của chúng tôi trong một thời gian sau lần cuối bạn nhắn ở đó. Đến {when}.', dayOver: '{name} chỉ nhận thẻ trong một thời gian sau lần cuối bạn nhắn. Hãy nhắn một từ bất kỳ để nhận thẻ mới. Việc đã chờ trong lúc đó nằm trong không gian làm việc.', read: 'Bên vận hành ứng dụng chat có thể đọc nội dung thẻ.', key: 'Chủ cần kết nối {name} trong “Dịch vụ bên ngoài” trước.', address: 'Dùng được khi nơi làm việc này có địa chỉ riêng trên internet.', off: '{name} đang tắt trong “Gửi ra ngoài”.',
    allow: 'Được trả lời từ', most: 'Tối đa', mostLine: 'Trên số này, thẻ chỉ mở không gian làm việc. Để trống thì mọi số tiền đều vậy.', only: 'Tối đa {sum}. Trên số này, thẻ sẽ mở không gian làm việc.', none: 'Mọi thẻ có số tiền đều mở không gian làm việc.', shows: 'Trông như thế này', sample: 'Trả nhà cung cấp {sum}', open: 'Mở', yes: 'Duyệt', no: 'Không', nobody: 'Chủ chưa bật tính năng này.' },
)
type T = ReturnType<typeof useT>
const ICON = { telegram: Send, whatsapp: MessageCircle, zalo: MessageCircle }

export function Chats() {
  const box = useBox(), house = useHouse(), me = useMe(), t = useT(), rules = house.chats, { now, asked, going, failed, connect, says, leave } = useChats(rules), owner = isOwner(me), ways = now?.ways ?? []
  if (!box.source.chats || (!owner && !ways.length)) return null
  const called = (text: string, way: ChatWay) => text.replace('{name}', CHAT_NAME[way])
  return <div className="ws-chats">
    <section>
      <h3>{t.title}</h3><p>{t.line}</p>
      {ways.length ? <ul>{ways.map(({ way, why }) => { const mine = now?.mine.find((one) => one.way === way), Icon = ICON[way], late = mine?.until !== undefined && mine.until < Date.now()
        return <li key={way}><i><Icon aria-hidden="true" /></i><span><b>{CHAT_NAME[way]}</b><small>{why ? called(t[why], way) : mine ? t.since.replace('{when}', when(mine.at)) : t.not}</small>{mine?.until !== undefined && !why ? <small>{called(late ? t.dayOver : t.day.replace('{when}', when(mine.until)), way)}</small> : null}</span>
          {mine ? <Button variant="outline" size="sm" aria-label={`${t.stop}: ${CHAT_NAME[way]}`} onClick={() => void leave(way)}>{t.stop}</Button> : <Button variant="outline" size="sm" disabled={!!why} aria-label={`${t.connect}: ${CHAT_NAME[way]}`} onClick={() => void connect(way)}>{t.connect}</Button>}</li> })}</ul> : null}
      {asked.map((one) => <div key={one.id} className="ws-chats-ask" role="group" aria-label={called(t.isYou, one.way)}><h4>{called(t.isYou, one.way)}</h4><p><b>{one.name || one.handle}</b>{one.name && one.handle ? <span>{one.handle}</span> : null}</p><p>{t.check} <strong>{one.check}</strong></p><small>{t.only_}</small>
        <footer><Button size="sm" onClick={() => void says(one, true)}>{t.mine}</Button><Button variant="outline" size="sm" onClick={() => void says(one, false)}>{t.notMine}</Button></footer></div>)}
      {going ? <Go way={going.way} to={going.to} {...(going.word ? { word: going.word } : {})} t={t} /> : null}
      {failed ? <p role="alert">{failed}</p> : null}
      {owner ? <Rules rules={rules} t={t} /> : ways.length ? <p>{rules?.most ? t.only.replace('{sum}', minor(rules.most, house.currency)) : t.none}</p> : null}
      {ways.length ? <p className="ws-chats-read">{t.read}</p> : null}
    </section>
    <Shown rules={rules} t={t} />
  </div>
}
/** The way over there: a press on a phone, a picture to scan from a desk. */
function Go({ way, to, word, t }: { way: ChatWay; to: string; word?: string; t: T }) {
  const made = code(to), n = made.length + 8, called = (text: string) => text.replace('{name}', CHAT_NAME[way])
  return <div className="ws-chats-go"><svg viewBox={`0 0 ${n} ${n}`} shapeRendering="crispEdges" aria-hidden="true"><path d={codePath(made)} /></svg><div><a className="ws-do" href={to} target="_blank" rel="noreferrer">{called(t.go)}</a>{word ? <><p>{called(t.type)}</p><strong className="ws-chats-word">{word}</strong></> : <p>{called(t.scan)}</p>}<small role="status">{t.waits}</small></div></div>
}
function Rules({ rules, t }: { rules?: ChatRules; t: T }) {
  const box = useBox(), { currency } = useHouse(), now: ChatRules = rules ?? { from: [] }, set = (part: Partial<ChatRules>) => box.patch('house', 'house', { chats: { ...now, ...part } })
  return <div className="ws-chats-rules"><h4>{t.allow}</h4>
    {CHAT_WAYS.map((way) => <label key={way}><span>{CHAT_NAME[way]}</span><Switch checked={now.from.includes(way)} hideLabel label={`${t.allow} ${CHAT_NAME[way]}`} onCheckedChange={(on) => set({ from: on ? [...now.from, way] : now.from.filter((one) => one !== way) })} /></label>)}
    {now.from.length ? <label><span>{t.most}<small>{t.mostLine}</small></span><span className="ws-chats-most"><input key={`${now.most}`} className="ws-box" inputMode="decimal" defaultValue={now.most === undefined ? '' : major(now.most, currency)} placeholder="0" aria-label={`${t.most}, ${currency}`} onBlur={(event) => { const typed = event.target.value.trim(), most = typed ? cents(typed, currency) : undefined; if (most !== now.most) set({ most }) }} /><b>{currency}</b></span></label> : null}
  </div>
}
/** What `server/chats.ts` sends, word for word: the first thing that waits for you with an answer, and one that is answered. */
function Shown({ rules, t }: { rules?: ChatRules; t: T }) {
  const box = useBox(), house = useHouse(), me = useMe(), all = asksOf(box, house.lang).map((ask) => ({ ask, card: cardOf(box, ask, house.lang, { most: rules?.most }, ask.changes ? tells(box, ask.changes) ?? null : []) })), first = all.find(({ ask, card }) => card.yes && ask.worth !== undefined) ?? all.find(({ card }) => card.yes), over = all.find(({ card }) => card.open)
  const card: Card = first?.card ?? { words: t.sample.replace('{sum}', minor(minorDigits(house.currency) ? 12_000 : 1_200_000, house.currency)), yes: t.yes, no: t.no }
  // Zalo draws no buttons. Where it is the only one, what is shown has none either.
  const plain = !!rules?.from.length && rules.from.every((way) => way === 'zalo'), by = called(me)
  return <figure className="ws-chats-shown"><figcaption>{t.shows}</figcaption>
    {over ? plain ? <Bubble words={`${over.card.words}\n\n${t.open}: ${typeof location === 'undefined' ? '' : location.origin}/#/${over.ask.href.replace(/^#?\/?/, '')}`} /> : <Bubble words={over.card.words} buttons={[over.card.open!]} /> : null}
    <Bubble words={endedSays(card, { yes: true, at: Date.now() }, by, house.lang, house.zone)} done />
    {plain ? <Bubble words={numbered(card.words, [['101', card.yes!], ...(card.no ? [['102', card.no] as [string, string]] : [])], house.lang)} /> : <Bubble words={card.words} buttons={[card.yes!, ...(card.no ? [card.no] : [])]} />}
  </figure>
}
const Bubble = ({ words: said, buttons, done }: { words: string; buttons?: string[]; done?: boolean }) => { const [first, ...rest] = said.split('\n'); return <div data-done={done || undefined}><p><b>{first}</b>{rest.join('\n')}</p>{done ? <Check aria-hidden="true" /> : null}{buttons ? <footer>{buttons.map((one) => <span key={one}>{one}</span>)}</footer> : null}</div> }
