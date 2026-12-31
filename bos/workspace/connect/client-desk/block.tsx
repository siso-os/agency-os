// origin: siso build. Self-declared workspace block for this business's client page.
import { ExternalLink } from 'lucide-react'
import { late } from '../../src/base/late.ts'
import { block } from '../../src/own/block.ts'

export default block((t) => ({
  id: 'client-desk',
  label: t('Client page', 'Trang khách hàng'),
  line: t(
    'Progress, what waits for the client, and the last things done',
    'Tiến độ, những việc đang chờ khách và các mục vừa hoàn thành',
  ),
  icon: <ExternalLink />,
  page: late(() => import('./page.tsx')),
  bleed: true,
}))
