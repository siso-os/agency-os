// origin: siso build. Self-declared workspace block for this business's task board.
import { ListChecks } from 'lucide-react'
import { late } from '../../src/base/late.ts'
import { block } from '../../src/own/block.ts'

export default block((t) => ({
  id: 'task-os',
  label: t('Task board', 'Bảng việc'),
  line: t(
    'Your tasks for this house by state, with late work first',
    'Công việc của bạn trong nhà này theo trạng thái, việc trễ lên đầu',
  ),
  icon: <ListChecks />,
  page: late(() => import('./page.tsx')),
  bleed: true,
}))
