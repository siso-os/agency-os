// origin: siso build. Other storefronts of the same business: which of them may send orders in, and where each is told what is left and what it costs.
import { useState } from 'react'
import { Button, Field, Input } from '@siso-blocks/bos/ui'
import type { Site } from '../base/model.ts'
import { words } from '../base/words.ts'
import { Part } from './parts.tsx'
import { useWebhookDesk } from './webhook-desk.ts'

const useSay = words(
  { title: 'Other storefronts', what: 'Another website or marketplace sends its orders here, signed with a secret. What they cost is always your price here.', name: 'Name, such as web-2', url: 'Where to send stock and prices (https, may stay empty)', add: 'Add', drop: 'Remove', fresh: 'New secret', again: 'Send again', secret: 'Its secret. Copy it now, it is not shown again:', to: 'Orders go to', waiting: 'waiting', failed: 'not delivered', sent: 'delivered', NAME: 'Use small letters, numbers and dashes, 40 at most.', MANY: 'There are 20 already.', ADDRESS: 'That has to be a public https address.', wrong: 'That did not work. Try again.' },
  { title: 'Gian hàng khác', what: 'Trang web hoặc sàn khác gửi đơn về đây, có ký bằng mã bí mật. Giá luôn là giá của bạn ở đây.', name: 'Tên, ví dụ web-2', url: 'Nơi nhận tồn kho và giá (https, có thể để trống)', add: 'Thêm', drop: 'Gỡ', fresh: 'Mã mới', again: 'Gửi lại', secret: 'Mã bí mật. Chép ngay, sẽ không hiện lại:', to: 'Gửi đơn tới', waiting: 'đang chờ', failed: 'không gửi được', sent: 'đã gửi', NAME: 'Dùng chữ thường, số và gạch ngang, tối đa 40.', MANY: 'Đã có 20 kênh.', ADDRESS: 'Phải là địa chỉ https công khai.', wrong: 'Chưa được. Hãy thử lại.' },
)

export function Webhooks({ site }: { site: Site }) {
  const t = useSay(), { now, secret, wrong, busy, act } = useWebhookDesk(site), [name, setName] = useState(''), [url, setUrl] = useState('')
  if (!now) return null
  const add = async () => { if (await act('open', name.trim(), { url })) { setName(''); setUrl('') } }
  return (
    <Part title={t.title} line={t.what}>
      {now.channels.map((one) => (
        <div key={one.id} className="ws-shopd-hook">
          <b>{one.id}</b>
          <span>{t.to} <code>{now.at}{one.id}</code></span>
          {one.url ? <span>{one.sent} {t.sent}, {one.waiting} {t.waiting}, {one.failed} {t.failed}{one.lastError ? ` (${one.lastError})` : ''}</span> : null}
          {secret?.of === one.id ? <p role="status">{t.secret} <code>{secret.is}</code></p> : null}
          {one.failed ? <Button size="sm" variant="outline" disabled={busy} onClick={() => void act('again', one.id)}>{t.again}</Button> : null}
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void act('fresh', one.id)}>{t.fresh}</Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void act('shut', one.id)}>{t.drop}</Button>
        </div>
      ))}
      <form className="ws-shopd-hook" onSubmit={(event) => { event.preventDefault(); void add() }}>
        <Field label={t.name}>{(own) => <Input {...own} autoComplete="off" maxLength={40} value={name} onChange={(event) => setName(event.target.value)} />}</Field>
        <Field label={t.url}>{(own) => <Input {...own} autoComplete="off" inputMode="url" value={url} onChange={(event) => setUrl(event.target.value)} />}</Field>
        <Button type="submit" size="sm" disabled={busy || !name.trim()}>{t.add}</Button>
      </form>
      {wrong ? <p className="ws-shopd-warn" role="alert">{t[wrong]}</p> : null}
    </Part>
  )
}
