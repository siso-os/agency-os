import { rowName } from '../base/links.ts'
import { useMemo, useState } from 'react'
import { Button, Field, Input, Select } from '@siso-blocks/bos/ui'
import { useAll, useBox } from '../base/box.ts'
import { newId } from '../base/model.ts'
import { go, words } from '../base/words.ts'
import { channels, contactIndex, keyValue, type Channel } from './identity.ts'
import type { Customer } from './use.ts'
import { useT } from './said.ts'

export const useAccountWords = words(
  { accounts: 'Linked accounts', doubles: 'Possible duplicates', kind: 'Channel', value: 'Account ID', add: 'Link account', off: 'Unlink', none: 'No duplicate phones or emails.', compare: 'Compare', held: 'Already linked to', invalid: 'Check the account format.', find: 'Name, phone, email or account ID', shared: 'Several customers match. Choose one.' },
  { accounts: 'Tài khoản liên kết', doubles: 'Khách có thể trùng', kind: 'Kênh', value: 'Mã tài khoản', add: 'Liên kết', off: 'Bỏ liên kết', none: 'Không có số điện thoại hoặc email trùng.', compare: 'So sánh', held: 'Đã liên kết với', invalid: 'Kiểm tra định dạng mã tài khoản.', find: 'Tên, số điện thoại, email hoặc mã tài khoản', shared: 'Có nhiều khách trùng. Hãy chọn một khách.' },
)
const labels = { fb_psid: 'Messenger', zalo_id: 'Zalo', haravan_id: 'Haravan', pancake_id: 'Pancake', market_buyer: 'Shopee / Lazada / TikTok', tiktok_id: 'TikTok' }
export function useIndex() {
  const box = useBox(), keys = useAll('contactKey'), rows = useAll('row'), tables = useAll('table'), house = useAll('house')
  return useMemo(() => contactIndex(box), [box, keys, rows, tables, house])
}

export function Accounts({ one }: { one: Customer }) {
  const box = useBox(), t = useT(), a = useAccountWords(), index = useIndex(), linked = index.accounts.get(one.id) ?? []
  const [kind, setKind] = useState<Channel>('phone'), [input, setInput] = useState('')
  const label = (kind: Channel) => kind === 'phone' || kind === 'email' ? t[kind] : labels[kind]
  const value = keyValue(box, kind, input), taken = value ? index.find(kind, value) : []
  const hint = kind === 'fb_psid' ? '123456:789012' : kind === 'market_buyer' ? 'SHOPEE:123456' : kind === 'tiktok_id' ? '123456' : label(kind)
  return <form className="ws-cust-form" onSubmit={e => {
    e.preventDefault()
    if (!value || taken.length) return
    box.put('contactKey', { id: newId(), kind, value, row: one.id, source: 'manual', by: box.me, at: Date.now() })
    setInput('')
  }}>
    {linked.map(key => <div key={key.id} className="ws-cust-over"><span style={{ overflowWrap: 'anywhere' }}>{label(key.kind)} · {key.value}</span>
      <Button type="button" variant="outline" size="sm" onClick={() => box.drop('contactKey', key.id)}>{a.off}</Button></div>)}
    <Field label={a.kind}>{part => <Select {...part} className="ws-customer-source" value={kind} onChange={e => { setKind(e.target.value as Channel); setInput('') }}>{channels.map(ch => <option key={ch} value={ch}>{label(ch)}</option>)}</Select>}</Field>
    <Field label={kind === 'phone' || kind === 'email' ? label(kind) : a.value}>{part => <Input {...part} placeholder={hint} value={input} onChange={e => setInput(e.target.value)} />}</Field>
    {input && !value ? <p role="alert">{a.invalid} {hint}</p> : null}
    {taken.map(id => <button key={id} type="button" className="ws-quiet" onClick={() => go('customers', id)}>{a.held} {rowName(box, id)}</button>)}
    <Button type="submit" disabled={!value || !!taken.length}>{a.add}</Button>
  </form>
}

export function Doubles({ list }: { list: Customer[] }) {
  const a = useAccountWords(), t = useT(), index = useIndex(), byId = new Map(list.map(one => [one.id, one]))
  const groups = index.doubles().filter(group => group.ids.every(id => byId.has(id)))
  return <div className="ws-cust-form">{!groups.length ? <p>{a.none}</p> : groups.map(({ kind, value, ids }) =>
    <section key={`${kind}:${value}:${ids.join(',')}`}><h3>{t[kind]} · {value}</h3>
      <ul className="ws-cust-rows">{ids.map((id, i) => <li key={id}><button type="button" onClick={() => go('customers', id, 'join', ids[i ? 0 : 1])}>
        <strong>{byId.get(id)!.name}</strong><span>{a.compare}</span>
      </button></li>)}</ul>
    </section>)}</div>
}
