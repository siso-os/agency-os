// origin: siso build. Self-declared workspace block for connecting this business's own WhatsApp phone.
import { MessageCircle } from 'lucide-react'
import { late } from '../../src/base/late.ts'
import { block } from '../../src/own/block.ts'

export default block((t) => ({
  id: 'whatsapp',
  label: t('WhatsApp', 'WhatsApp'),
  line: t(
    'Connect your own WhatsApp phone to the Inbox by scanning a code',
    'Kết nối điện thoại WhatsApp của bạn vào Hộp thư bằng cách quét mã',
  ),
  icon: <MessageCircle />,
  page: late(() => import('./page.tsx')),
  bleed: true,
}))
