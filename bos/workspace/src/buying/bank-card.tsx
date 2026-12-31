import { useState } from 'react'
import { Button, Input } from '@siso-blocks/bos/ui'
import { Fold } from '@siso-blocks/bos/desk'
import { useNow } from '@siso-blocks/bos'
import { useBox, useMe, useOne } from '../base/box.ts'
import { words } from '../base/words.ts'
import type { Bill } from '../base/model.ts'
import { emptyBank, finance, recent, type Action, type Details } from './accounts.ts'

const useText = words({
  title: 'Bank accounts', add: 'Add account', edit: 'Edit', save: 'Save', cancel: 'Cancel', primary: 'Default', prefer: 'Make default', enable: 'Enable', disable: 'Disable', bank: 'Bank', branch: 'Branch (optional)', number: 'Account number', holder: 'Account holder', days: 'Days to warn after a change', warning: 'Bank account changed {n} days ago. Verify before paying.', today: 'Bank account changed today. Verify before paying.', verify: 'Confirm the new details with the supplier using a known phone number.', conflict: 'Check for a duplicate or a newer edit. Choose a different default before disabling this one.', error: 'Could not save or open the account. Check the details and connection.', unavailable: 'This server needs encrypted storage enabled for bank accounts.',
}, {
  title: 'Tài khoản ngân hàng', add: 'Thêm tài khoản', edit: 'Sửa', save: 'Lưu', cancel: 'Thôi', primary: 'Mặc định', prefer: 'Đặt mặc định', enable: 'Bật', disable: 'Tắt', bank: 'Ngân hàng', branch: 'Chi nhánh (tùy chọn)', number: 'Số tài khoản', holder: 'Chủ tài khoản', days: 'Số ngày cảnh báo sau khi thay đổi', warning: 'Tài khoản đã đổi {n} ngày trước. Xác minh trước khi trả.', today: 'Tài khoản vừa đổi hôm nay. Xác minh trước khi trả.', verify: 'Gọi số điện thoại đã biết của nhà cung cấp để xác nhận thông tin mới.', conflict: 'Kiểm tra tài khoản trùng hoặc vừa được sửa. Đặt tài khoản khác làm mặc định trước khi tắt.', error: 'Không thể lưu hoặc mở tài khoản. Kiểm tra thông tin và kết nối.', unavailable: 'Máy chủ cần bật lưu trữ mã hóa cho tài khoản ngân hàng.',
})

export function BankWarning({ seller, name }: { seller?: string; name?: string }) {
  const t = useText(), bank = useOne('supplierBank', seller), days = recent(bank, useNow(60000))
  return days === undefined ? null : <strong role="alert" className="block whitespace-normal text-sm text-warn">{name && name + ' · '}{days ? t.warning.replace('{n}', String(days)) : t.today}</strong>
}

export function BillWarning({ bill }: { bill: Bill }) {
  const box = useBox(), sellers = new Set([bill.row, ...bill.lines.map(line => box.one('buy', line.buy)?.from)])
  return bill.state === 'sent' ? <>{[...sellers].map(id => id && <BankWarning key={id} seller={id} name={bill.who} />)}</> : null
}

const blank: Details = { bank:'', branch:'', number:'', holder:'' }
export function BankCard({ seller }: { seller: string }) {
  const box = useBox(), me = useMe(), t = useText(), bank = useOne('supplierBank', seller) ?? emptyBank(seller)
  const [form, setForm] = useState<{ id?: string; details: Details; revision: string }>(), [busy, wait] = useState(false), [error, tell] = useState('')
  const request = box.source.supplierBank
  if (!finance(box, me) || (!request && !bank.accounts.length)) return null
  async function send(action: Action | { action: 'read'; id: string }) {
    if (busy || !request) return
    wait(true); tell('')
    try {
      const answer = await request({ seller, revision: form?.revision ?? bank.revision, ...action })
      if (!answer.ok) { tell(answer.status === 409 ? t.conflict : answer.status === 503 ? t.unavailable : t.error); return }
      if (action.action === 'read') setForm({ id: action.id, details: await answer.json(), revision: bank.revision })
      else setForm(undefined)
    } catch { tell(t.error) } finally { wait(false) }
  }
  return <Fold title={t.title} says={bank.accounts.length ? String(bank.accounts.length) : undefined}>
    <div className="grid gap-3 py-2 text-sm">
      <BankWarning seller={seller} />
      {bank.accounts.map(a => <div className="grid gap-2" key={a.id}>
        <b>{a.bank} · •••• {a.last} {bank.primary === a.id && ' · ' + t.primary}</b>
        {!form && <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy || !request} onClick={() => send({ action:'read', id:a.id })}>{t.edit}</Button>
          {a.active && bank.primary !== a.id && <Button variant="outline" disabled={busy || !request} onClick={() => send({action:'default',id:a.id})}>{t.prefer}</Button>}
          <Button variant="ghost" disabled={busy || !request || (a.id === bank.primary && bank.accounts.some(o => o.active && o.id !== a.id))} onClick={() => send({action:'toggle',id:a.id})}>{a.active ? t.disable : t.enable}</Button>
        </div>}
      </div>)}
      {error && <p role="alert" className="text-crit">{error}</p>}
      {form ? <>
        {(['bank','branch','number','holder'] as const).map(k => <label className="grid gap-1" key={k}>{t[k]}<Input autoComplete="off" maxLength={k === 'number' ? 64 : 160} value={form.details[k]} onChange={event => setForm({...form, details:{...form.details,[k]:event.target.value}})} /></label>)}
        <p>{t.verify}</p>
        <div className="flex gap-2"><Button variant="outline" disabled={busy || !request} onClick={() => { setForm(undefined); tell('') }}>{t.cancel}</Button>
        <Button disabled={busy || !form.details.bank.trim() || !form.details.holder.trim() || !form.details.number.trim()} onClick={() => send({action:'save', id:form.id, details:form.details})}>{t.save}</Button></div>
      </> : <>
        <Button variant="outline" disabled={busy || !request} onClick={() => setForm({details:blank,revision:bank.revision})}>{t.add}</Button>
        {!!bank.accounts.length && <label className="grid gap-1">{t.days}<Input key={bank.revision} type="number" disabled={!request} min={1} max={365} defaultValue={bank.days} onBlur={e => { if (e.target.valueAsNumber !== bank.days) void send({action:'days',days:e.target.valueAsNumber}) }} /></label>}
      </>}
    </div>
  </Fold>
}
