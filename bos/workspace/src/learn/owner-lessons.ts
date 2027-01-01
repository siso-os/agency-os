// origin: siso build. Six short owner lessons for running agents safely, each ending in one real action that ticks itself when done.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import type { Person } from '../base/model.ts'

export type OwnerLessonId = 'what_may' | 'four_lines' | 'morning_summary' | 'undo' | 'money_limit' | 'when_off'

export interface OwnerLesson {
  id: OwnerLessonId
  title: string
  lines: string[]
  actionLabel: string
  href: string
  isDone: (box: Pick<Box, 'all' | 'one'>, me: Person) => boolean
}

export function ownerLessons(lang: Lang = 'vi'): OwnerLesson[] {
  const vi = lang === 'vi'
  return [
    {
      id: 'what_may',
      title: vi ? '1. Trợ lý được tự làm gì' : '1. What an agent may do alone',
      lines: vi
        ? [
            'Mỗi loại việc có một mức: tự làm, hỏi trước, chỉ chủ duyệt, hoặc cấm.',
            'Chi tiền, nhắn khách, xoá dữ liệu và đổi quyền luôn hỏi trước.',
            'Mở trang Quyền trợ lý để xem và chỉnh đúng ý bạn.',
          ]
        : [
            'Each action type is set to alone, ask first, owner only, or never.',
            'Money out, customer messages, deletes, and permissions ask first.',
            'Open Agent rules to check and adjust them.',
          ],
      actionLabel: vi ? 'Mở Quyền trợ lý' : 'Open Agent rules',
      href: '#/agents/may',
      isDone: (box, me) => {
        const house = box.one('house', 'house')
        if (house?.agentMay && Object.keys(house.agentMay).length > 0) return true
        if (box.all('person').some((p) => p.agent && p.may && Object.keys(p.may).length > 0)) return true
        return Boolean(me.learn?.['act:agent_may'])
      },
    },
    {
      id: 'four_lines',
      title: vi ? '2. Giao việc trong bốn dòng' : '2. Give a job in four lines',
      lines: vi
        ? [
            'Mục 1: việc cần làm. Mục 2: dữ liệu được dùng.',
            'Mục 3: giới hạn (không nhắn khách, chi tối đa).',
            'Mục 4: dấu hiệu để bạn kiểm tra là đã xong.',
          ]
        : [
            'Line 1: what to do. Line 2: which data to use.',
            'Line 3: limits (no customer message, max spend).',
            'Line 4: what proves the job is done.',
          ],
      actionLabel: vi ? 'Giao việc thử' : 'Give a job',
      href: '#/agents',
      isDone: (box, me) => box.all('job').some((j) => j.by === me.id),
    },
    {
      id: 'morning_summary',
      title: vi ? '3. Đọc báo sáng' : '3. Read the morning summary',
      lines: vi
        ? [
            'Mỗi sáng mở một trang duy nhất để thấy hôm qua và hôm nay.',
            'Ưu tiên mục đầu tiên và những việc trợ lý đang chờ bạn duyệt.',
            'Xem lại ghi chú bạn đã lưu hôm qua ở cuối trang.',
          ]
        : [
            'Open one summary each morning for yesterday and today.',
            'Check the lead item and anything waiting for your yes.',
            'Review what you saved yesterday near the bottom.',
          ],
      actionLabel: vi ? 'Mở Báo sáng' : 'Open Morning paper',
      href: '#/paper',
      isDone: (_box, me) => Boolean(me.learn?.['page:paper']),
    },
    {
      id: 'undo',
      title: vi ? '4. Hoàn tác khi làm nhầm' : '4. Undo a mistake',
      lines: vi
        ? [
            'Vừa sửa nhầm, bấm “Hoàn tác” trong menu tài khoản hoặc nhấn Ctrl/⌘+Z.',
            'Với việc trợ lý đang làm, bấm Dừng hoặc Từ chối ở mục duyệt.',
            'Mọi thay đổi đều có lịch sử để quay lại.',
          ]
        : [
            'Tap Undo in the account menu or press Ctrl/⌘+Z after a slip.',
            'For an agent action, press Stop or Decline before it runs.',
            'Changes stay in the history so you can roll back.',
          ],
      actionLabel: vi ? 'Mở Trợ lý để thử' : 'Open Agents',
      href: '#/agents',
      isDone: (box, me) =>
        Boolean(me.learn?.['act:undo']) ||
        box.all('job').some((j) => j.state === 'stopped') ||
        box.all('deed').some((d) => d.state === 'no' || d.state === 'back'),
    },
    {
      id: 'money_limit',
      title: vi ? '5. Đặt mức chi' : '5. Set a money limit',
      lines: vi
        ? [
            'Mỗi tháng chỉ cho trợ lý chi tối đa một số tiền bạn chịu được.',
            'Chạm mức trần, trợ lý tự dừng và hỏi bạn trước khi chạy tiếp.',
            'Đặt mức chi ngay trên trang Trợ lý.',
          ]
        : [
            'Cap monthly agent spending to an amount you accept.',
            'At the cap, work pauses until you allow more.',
            'Set the limit on the Agents screen.',
          ],
      actionLabel: vi ? 'Đặt mức chi' : 'Set limit',
      href: '#/agents',
      isDone: (box) => {
        const house = box.one('house', 'house')
        if (typeof house?.ai?.most === 'number' && house.ai.most >= 0) return true
        return box.all('person').some((p) => p.agent && typeof p.budget === 'number' && p.budget >= 0)
      },
    },
    {
      id: 'when_off',
      title: vi ? '6. Khi nào tắt một trợ lý' : '6. When to switch one off',
      lines: vi
        ? [
            'Tắt ngay khi trợ lý hiểu sai, lặp lỗi hoặc chạm giới hạn chi.',
            'Dùng “Dừng tất cả” trên trang Trợ lý để khoá toàn bộ tức thì.',
            'Kiểm tra lại kết quả rồi mới bật lại từng trợ lý.',
          ]
        : [
            'Switch an agent off when output is wrong, looping, or over limit.',
            'Use Stop all on Agents to halt every agent immediately.',
            'Check the log before switching it back on.',
          ],
      actionLabel: vi ? 'Xem nút Dừng' : 'Open Agents',
      href: '#/agents',
      isDone: (box, me) => {
        const house = box.one('house', 'house')
        return Boolean(house?.still) || box.all('person').some((p) => p.agent && p.off) || Boolean(me.learn?.['act:agent_off'])
      },
    },
  ]
}
