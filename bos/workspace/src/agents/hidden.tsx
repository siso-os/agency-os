// origin: siso build. What models never read here: how much was hidden, by kind and by who read it, and what the owner lets out as it is. Never what it was.
import { Globe, MessageCircle } from 'lucide-react'
import { Switch, numberFormat } from '@siso-blocks/bos/ui'
import { useBox, useHouse } from '../base/box.ts'
import { when, words } from '../base/words.ts'
import { HIDES, type Hides, type Many } from '../masks/names.ts'
import { AgentFace } from './face.tsx'
import { useMasks } from './use-masks.ts'
import './hidden.css'

const useT = words(
  { title: 'Hidden from models', line: 'in the last 30 days. Before a model or an agent reads anything, whoever is in it gets a stand-in, and their real words come back here.', none: 'Nothing had to be hidden yet.', name: 'Names', phone: 'Phones', email: 'E-mails', place: 'Addresses', number: 'Tax and account numbers', hides: 'Hidden', open: 'Goes out as it is', keep: 'Hide {what}', who: 'Who read it', stranger: 'Visitors of the website', asked: 'Questions of your team', gone: 'An agent that left', web: 'Answer visitors by itself', webLine: 'In the chat on your website, about what stands in the shop. Never about an order or a person, and what is not certain goes to the inbox.', inbox: 'Draft answers in Inbox (all channels)', inboxLine: 'Drafts a verified reply across website chat, WhatsApp and phone. A person sends it, unless you name topics below. Hands over when unsure, upset, or asking for a person.', topics: 'Answer alone only for these topics', topicsHint: 'hours, shipping, prices (leave empty to always draft)', daily: 'Most AI answers to visitors in a day', noModel: 'No model is connected to this server, so a person answers.' },
  { title: 'Đã che trước mô hình AI', line: 'trong 30 ngày qua. Trước khi mô hình hay trợ lý đọc, mỗi người trong đó được thay bằng một ký hiệu; tên thật chỉ hiện lại ở đây.', none: 'Chưa có gì phải che.', name: 'Tên', phone: 'Số điện thoại', email: 'Email', place: 'Địa chỉ', number: 'Mã số thuế, số tài khoản', hides: 'Được che', open: 'Gửi đi nguyên văn', keep: 'Che {what}', who: 'Ai đã đọc', stranger: 'Khách trên web', asked: 'Câu hỏi của nhân viên', gone: 'Trợ lý đã nghỉ', web: 'Tự trả lời khách', webLine: 'Trong khung chat trên web, về hàng đang bán. Không bao giờ về đơn hàng hay một người; điều chưa chắc sẽ vào hộp thư.', inbox: 'Soạn nháp trả lời trong Hộp thư (mọi kênh)', inboxLine: 'Soạn câu trả lời đã kiểm chứng cho web, WhatsApp và điện thoại. Nhân viên duyệt gửi, trừ các chủ đề bạn đặt bên dưới. Tự chuyển cho nhân viên khi không chắc, khách bức xúc hoặc muốn gặp người.', topics: 'Chỉ tự trả lời cho các chủ đề này', topicsHint: 'giờ mở cửa, giao hàng, giá (để trống để luôn soạn nháp)', daily: 'Tối đa câu trả lời AI cho khách mỗi ngày', noModel: 'Máy chủ này chưa nối mô hình nào, nên người của bạn trả lời.' },
)
const sum = (many: Many) => Object.values(many).reduce((all, n) => all + n, 0)
export function Hidden() {
  const box = useBox(), t = useT(), house = useHouse(), { lang } = house, { said, set } = useMasks(); if (!said) return null
  const count = (n: number) => numberFormat(lang).format(n), all = sum(said.all), turn = (one: Hides, hides: boolean) => void set({ open: hides ? said.open.filter((each) => each !== one) : [...said.open, one] })
  const reply = house.ai?.reply, setReply = (part: Partial<NonNullable<typeof reply>>) => box.patch('house', 'house', { ai: { ...house.ai, reply: { ...reply, ...part } } })
  return (
    <section className="ws-block ws-hidden"><h2>{t.title}</h2>
      <p className="ws-hidden-all">{all ? <><strong>{count(all)}</strong> {t.line}</> : t.none}</p>
      <ul className="ws-hidden-kinds">{HIDES.map((one) => { const isOpen = said.open.includes(one); return <li key={one}><b>{t[one]}</b><span data-open={isOpen || undefined}>{isOpen ? t.open : t.hides}</span><em>{count(said.all[one] ?? 0)}</em><Switch checked={!isOpen} hideLabel label={t.keep.replace('{what}', t[one].toLowerCase())} onCheckedChange={(on: boolean) => turn(one, on)} /></li> })}</ul>
      {said.by.length ? <><h3>{t.who}</h3><ul className="ws-hidden-who">{said.by.slice(0, 8).map(({ who, many, at }) => { const agent = box.one('person', who); return <li key={who}>{who === 'stranger' ? <Globe aria-hidden="true" /> : who === 'asked' ? <MessageCircle aria-hidden="true" /> : <AgentFace person={agent} size={24} />}<b>{who === 'stranger' ? t.stranger : who === 'asked' ? t.asked : agent?.name ?? t.gone}</b><time>{when(at)}</time><em>{count(sum(many))}</em></li> })}</ul></> : null}
      <div className="ws-hidden-web"><div><b>{t.web}</b><p>{said.can ? t.webLine : t.noModel}</p></div><Switch checked={said.answers} disabled={!said.can} hideLabel label={t.web} onCheckedChange={(answers: boolean) => void set({ answers })} /></div>
      <div className="ws-hidden-web"><div><b>{t.inbox}</b><p>{said.can ? t.inboxLine : t.noModel}</p></div><Switch checked={Boolean(reply?.on && said.can)} disabled={!said.can} hideLabel label={t.inbox} onCheckedChange={(on: boolean) => setReply({ on })} /></div>
      {reply?.on && said.can ? <label className="ws-hidden-topics"><b>{t.topics}</b><input key={(reply.topics ?? []).join(',')} className="ws-box" defaultValue={(reply.topics ?? []).join(', ')} placeholder={t.topicsHint} onBlur={(event) => { const next = event.target.value.split(',').map((one) => one.trim()).filter(Boolean); setReply({ topics: next.length ? next : undefined }) }} /></label> : null}
      {(reply?.on || said.answers) && said.can ? <label className="ws-hidden-topics"><b>{t.daily}</b><input key={reply?.daily ?? 100} className="ws-box" type="number" inputMode="numeric" min={0} max={10000} defaultValue={reply?.daily ?? 100} onBlur={(event) => { const n = Math.round(Number(event.target.value)); if (Number.isFinite(n) && n >= 0 && n <= 10000) setReply({ daily: n === 100 ? undefined : n }); else event.target.value = String(reply?.daily ?? 100) }} /></label> : null}
    </section>
  )
}
