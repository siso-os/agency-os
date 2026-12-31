// origin: siso build. Search quick-starts for Time. Never imported by the first page.
import { CalendarDays, Clock } from 'lucide-react'
import type { Lang } from '../base/kind.ts'
import { newId } from '../base/model.ts'
import { to } from '../base/words.ts'
import type { Start } from '../modules.tsx'
import { running } from './hours.ts'

export const timeFinds = (_lang: Lang, t: (en: string, vi: string) => string): { starts: Start[] } => ({
  starts: [
    {
      id: 'clock',
      label: t('Start or stop the clock', 'Bật hoặc dừng đồng hồ'),
      icon: <Clock />,
      run: (box) => {
        const on = running(box.all('shift'), box.me)
        if (on) box.patch('shift', on.id, { end: Date.now() })
        else box.put('shift', { id: newId(), who: box.me, start: Date.now() })
        return to('time')
      },
    },
    { id: 'off', label: t('Ask for days off', 'Xin nghỉ'), icon: <CalendarDays />, run: () => to('time', 'off') },
  ],
})
