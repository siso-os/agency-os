// origin: siso build. The small things a yes is given with, wherever it is asked: who has said it, why it is asked at all, and a no
// that says why.
import { useState } from 'react'
import { Hourglass, ShieldCheck, X } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { Who } from '../agents/face.tsx'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Bill, Deed, Kind } from '../base/model.ts'
import { Pop } from '../base/pop.tsx'
import { to, words } from '../base/words.ts'
import { deedWaits, refuse } from '../hands/answer.ts'
import { deedSays, undoesThree } from '../hands/told.ts'
import { heldOn, turnSays } from './held.ts'
import { creditSays } from '../debts/limit-say.ts'
import { CARE, COST, CREDIT, JOINS, REVERSAL } from './gate.ts'
import { gateSays } from './say.ts'
import './yes.css'

const useT = words(
  { no: 'No', why: 'Why not?', say: 'Say no', of: 'of', yeses: 'yeses', waits: 'Waits for', or: 'or', and: 'and', owner: 'an owner', send: 'Send it.', void: 'Cancel it.', paid: 'It is paid.', change: 'Change it.' },
  { no: 'Không', why: 'Vì sao không?', say: 'Từ chối', of: 'trên', yeses: 'lượt duyệt', waits: 'Chờ', or: 'hoặc', and: 'và', owner: 'chủ', send: 'Gửi đi.', void: 'Huỷ.', paid: 'Đã trả.', change: 'Sửa.' },
)
/** Where it takes more than one: who has said yes, and a place for each who has not. */
export function Yeses({ deed, size = 24 }: { deed: Deed; size?: number }) {
  const t = useT(), people = usePeople(), had = deed.yes ?? [], needs = deed.needs ?? 1
  return needs < 2 || deed.state !== 'asks' ? null : <span className="ws-yeses">{had.map((one) => <Who key={one.by} person={people.get(one.by)} size={size} />)}{Array.from({ length: needs - had.length }, (_, n) => <i key={n} style={{ '--s': `${size}px` } as Record<string, string>} aria-hidden="true" />)}<small>{had.length} {t.of} {needs} {t.yeses}</small></span>
}
/** The sentences that hold it. */
export function HeldBy({ deed }: { deed: Deed }) {
  const box = useBox(), { lang } = useHouse(), gates = useAll('gate').filter((one) => deed.gates?.includes(one.id))
  // Nobody wrote a sentence for this one: it holds in every business (`gate.ts`).
  if (deed.gates?.includes(JOINS)) return <span className="ws-held-by"><ShieldCheck aria-hidden="true" /><span>{lang === 'vi' ? 'Đơn hàng và công nợ chuyển từ khách này sang khách kia.' : 'Orders and what is owed go from one customer to another.'}</span></span>
  if (deed.gates?.includes(CREDIT)) return <span className="ws-held-by"><ShieldCheck aria-hidden="true" /><span>{creditSays(box, deed.changes, lang)}</span></span>
  if (deed.gates?.includes(CARE)) return <span className="ws-held-by"><ShieldCheck aria-hidden="true" /><span>{lang === 'vi' ? 'Có thể có một điều riêng trong đó. Đọc kỹ trước khi cho gửi.' : 'It may hold something private. Read it before it goes.'}</span></span>
  if (deed.gates?.includes(REVERSAL)) return <span className="ws-held-by"><ShieldCheck aria-hidden="true" /><span>{[undoesThree(deed.changes) ? lang === 'vi' ? 'Hai khoản nợ mở lại, không có tiền nào chuyển đi. Cần người khác duyệt, không phải người xin huỷ hay người đã duyệt lần cấn trừ này' : 'Both debts are open again and no money moves. It takes somebody who neither asks for this nor said yes to the set-off' : lang === 'vi' ? 'Tiền hoặc hàng trả lại cho khách. Cần người khác duyệt, không phải người lập đơn hay người thu tiền' : 'Money or goods go back to a customer. It takes somebody who neither wrote the sale nor took money for it', ...gates.map((one) => gateSays(box, one, lang))].join('. ')}</span></span>
  if (deed.gates?.includes(COST)) return <span className="ws-held-by"><ShieldCheck aria-hidden="true" /><span>{lang === 'vi' ? 'Giá vốn thay đổi hơn 30%. Cần người khác xem lại trước khi dùng.' : 'What it costs moves by more than 30%. Somebody else looks before it is used.'}</span></span>
  return gates.length ? <a className="ws-held-by" href={to('yes', 'rules')}><ShieldCheck aria-hidden="true" /><span>{gates.map((one) => gateSays(box, one, lang)).join('. ')}</span></a> : null
}
/** A no with its reason: whoever asked reads it, and knows what to do next. */
export function NoWhy({ deed, onSaid, square }: { deed: Deed; onSaid?: () => void; square?: boolean }) {
  const box = useBox(), t = useT(), [why, setWhy] = useState('')
  return <Pop label={t.why} align="end" className="ws-no-why" trigger={<Button type="button" variant="outline" data-square={square ? '' : undefined}><X aria-hidden="true" />{t.no}</Button>}>{(close) => <form onSubmit={(event) => { event.preventDefault(); if (!why.trim()) return; refuse(box, deed, why.trim()); close(); onSaid?.() }}>
    <input className="ws-box" autoFocus aria-label={t.why} placeholder={t.why} value={why} onChange={(event) => setWhy(event.target.value)} /><Button type="submit" size="sm" disabled={!why.trim()}>{t.say}</Button></form>}</Pop>
}
/** On the page of a thing: what of it waits for a yes, and whose. */
export function Held({ of, id }: { of: Kind; id: string }) {
  const box = useBox(), t = useT(), { lang } = useHouse(), people = usePeople(), waits = heldOn(useAll('deed'), of, id)
  return <>{waits.map((deed) => { const who = deedWaits(box, deed).slice(0, 3).map((one) => called(people.get(one), lang)).filter(Boolean); return <a key={deed.id} className="ws-held" data-in-bar={of === 'bill' || of === 'order' ? '' : undefined} href={to('yes', deed.id)}><Hourglass aria-hidden="true" /><span><b>{of === 'bill' ? { draft: t.change, sent: t.send, paid: t.paid, void: t.void }[(deed.changes.find((one) => one.item === id)?.now as Bill | null)?.state ?? 'void'] : (undoesThree(deed.changes) ? '' : turnSays(box, deed)) || deedSays(box, deed, lang)}</b> <span>{t.waits} {who.join(` ${(deed.needs ?? 1) > 1 ? t.and : t.or} `) || t.owner}</span></span></a> })}</>
}
