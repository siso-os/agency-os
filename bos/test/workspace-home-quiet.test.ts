// @vitest-environment node
// Parts of the first page with nothing in them, one after the other, are one line and not three headings over three sentences.
import { expect, it } from 'vitest'
import { oneLine, together } from '../workspace/src/home/quiet.tsx'

const cards = (...ids: string[]) => ids.map((id) => ({ id })), read = (some: { id: string }[][]) => some.map((one) => one.map((each) => each.id).join('+'))
it('brings neighbours with nothing in them together, and leaves every other card alone', () => {
  const bare = (id: string) => ['today', 'upcoming', 'news'].includes(id)
  expect(read(together(cards('shop_money', 'today', 'upcoming', 'news', 'people'), bare))).toEqual(['shop_money', 'today+upcoming+news', 'people'])
  expect(read(together(cards('today', 'moves', 'upcoming', 'news'), bare))).toEqual(['today', 'moves', 'upcoming+news'])
  expect(read(together(cards('today', 'news'), () => false))).toEqual(['today', 'news'])
})
it('says it as one sentence in both languages', () => {
  expect(oneLine(['nothing in the calendar today', 'nothing coming up', 'no news'], 'and')).toBe('Nothing in the calendar today, nothing coming up and no news.')
  expect(oneLine(['hôm nay lịch trống', 'chưa có tin mới'], 'và')).toBe('Hôm nay lịch trống và chưa có tin mới.')
  expect(oneLine([], 'and')).toBe('')
})
