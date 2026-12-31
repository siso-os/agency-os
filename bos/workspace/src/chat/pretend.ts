// origin: siso build. What a made-up business says of the chats of whoever looks at it: Telegram is connected, WhatsApp could be.
import type { Box } from '../base/box.ts'
import type { Source } from '../base/model.ts'
import type { ChatAsks, ChatWay, MyChat } from './names.ts'

const DAY = 86_400_000
export function pretendChats(box: Box): Required<Pick<Source, 'chats'>> {
  let mine: MyChat[] = [{ way: 'telegram', at: Date.now() - 9 * DAY }], asks: ChatAsks[] = []
  const from = () => box.one('house', 'house')?.chats?.from ?? []
  return { chats: {
    list: async () => { mine = mine.filter((one) => from().includes(one.way)); return { ways: from().map((way) => ({ way })), mine, asks: asks.filter((one) => one.until > Date.now()) } },
    connect: async (way) => { asks = [{ id: way, way, name: box.one('person', box.me)?.name ?? '', handle: way === 'telegram' ? '@hello' : '…4417', check: '2904', until: Date.now() + 600_000 }]; return { to: '#/settings/phone', ...(way === 'zalo' ? { word: '4821 0937' } : {}) } },
    says: async (way, _id, yes) => { asks = asks.filter((one) => one.way !== way); if (yes) mine = [...mine.filter((one) => one.way !== way), { way, at: Date.now(), ...(way === 'whatsapp' ? { until: Date.now() + DAY } : {}) }] },
    leave: async (way: ChatWay) => { asks = []; mine = mine.filter((one) => one.way !== way) },
  } }
}
