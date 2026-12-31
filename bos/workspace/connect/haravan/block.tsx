// origin: siso build. Self-declared workspace block for a Haravan shop beside our own.
import { Store } from 'lucide-react'
import { late } from '../../src/base/late.ts'
import { block } from '../../src/own/block.ts'

export default block((t) => ({
  id: 'haravan',
  label: t('Haravan', 'Haravan'),
  line: t(
    'Orders of your Haravan shop come in here, and it hears what is left',
    'Đơn của cửa hàng Haravan vào đây, và Haravan biết còn bao nhiêu hàng',
  ),
  icon: <Store />,
  page: late(() => import('./page.tsx')),
}))
