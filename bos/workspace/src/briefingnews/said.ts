// origin: own build. Words, history, worth, walls and role rules for News. Never imported by the first page.
import { to } from '../base/kind.ts'
import type { PageLine, SaidFor, SaidSpec } from '../base/said-kind.ts'
import type { briefingnews } from './kinds.ts'

export const line: PageLine = { en: 'The day’s stories on the subjects you pick', vi: 'Tin trong ngày theo chủ đề bạn chọn' }

const spec = <T,>(en: string, vi: string, more: Partial<SaidSpec<T>> = {}): SaidSpec<T> => ({
  worth: 'free', reach: 'setup', says: 'no', wall: 'open',
  told: {
    en: { new: `Set ${en}|Set ${en}`, changed: `Changed ${en}|Change ${en}`, gone: `Cleared ${en}|Clear ${en}` },
    vi: { new: `Đặt ${vi}`, changed: `Đổi ${vi}`, gone: `Xoá ${vi}` },
    about: (_one, _item, here) => ({ name: '', where: '', at: '', href: here ? to('briefingnews') : undefined }),
  },
  ...more,
})
export const said: SaidFor<typeof briefingnews> = {
  newspick: spec('the news subjects', 'chủ đề tin tức'),
  newsstory: spec('a news story', 'một tin'),
  newsgot: spec('when the news came', 'giờ lấy tin'),
  newsread: spec('what was read', 'tin đã đọc', { roleMe: ['ids'] }),
}
