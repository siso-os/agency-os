// origin: siso build. What people thank each other for: what it says and the card cut from paper that says it.
import type { EmblemProps } from '@siso-blocks/bos'
import type { CardPicture } from '@siso-blocks/bos/cards'
import type { Lang } from '../base/model.ts'

interface Says { mark: NonNullable<EmblemProps['mark']>; en: string; vi: string; card: CardPicture }
export const MARKS: Says[] = [
  { mark: 'heart', en: 'A big heart', vi: 'Tấm lòng', card: 'win-heart' },
  { mark: 'crown', en: 'Saved the day', vi: 'Cứu cả ngày', card: 'win-saved' },
  { mark: 'bolt', en: 'So fast', vi: 'Nhanh thật', card: 'win-fast' },
  { mark: 'rocket', en: 'Above and beyond', vi: 'Hơn cả mong đợi', card: 'win-beyond' },
  { mark: 'spark', en: 'A great idea', vi: 'Ý hay', card: 'win-idea' },
  { mark: 'mountain', en: 'Calm in a storm', vi: 'Vững giữa sóng gió', card: 'win-calm' },
  { mark: 'key', en: 'Cracked it', vi: 'Gỡ được nút thắt', card: 'win-cracked' },
  { mark: 'star', en: 'Beautiful work', vi: 'Làm quá đẹp', card: 'win-beautiful' },
]
export const markOf = (id: string | undefined): Says => MARKS.find((one) => one.mark === id) ?? MARKS[0]!
export const markSays = (id: string | undefined, lang: Lang) => markOf(id)[lang]
