// origin: siso build. The keys a made-up business gave its agents, so its door can be looked at. They open nothing.
import type { Box } from '../base/box.ts'
import type { AgentKey, Source } from '../base/model.ts'

const MINUTE = 60_000, DAY = 86_400_000
export function pretendKeys(box: Box): Required<Pick<Source, 'keys'>> {
  const start = Date.now(), vi = box.one('house', 'house')?.lang === 'vi', names = vi ? ['Máy chủ', 'Máy tính văn phòng', 'Bản thử'] : ['Server', 'Office computer', 'A trial'], used = [4 * MINUTE, 3 * DAY, undefined]
  let n = 0, all: AgentKey[] = box.all('person').filter((one) => one.agent && !one.left).map((one, i) => ({ id: `k-${one.id}`, agent: one.id, name: names[i % 3]!, end: `${(4711 + i * 389) % 10_000}`.padStart(4, '0'), by: box.me, at: start - (40 + i) * DAY, ...(used[i % 3] === undefined ? {} : { used: start - used[i % 3]! * (i + 1) }) }))
  return { keys: {
    list: async () => all,
    make: async (agent, name = '') => { const key = `bos_${Array.from(crypto.getRandomValues(new Uint8Array(24)), (one) => (one % 36).toString(36)).join('')}`, one: AgentKey = { id: `k-new-${++n}`, agent, name, end: key.slice(-4), by: box.me, at: Date.now() }; all = [one, ...all]; return { ...one, key } },
    end: async (id) => { all = all.filter((one) => one.id !== id) },
  } }
}
const NAMES = ['Atlas', 'Birch', 'Comet', 'Delta', 'Ember', 'Fern', 'Grove', 'Harbor', 'Indigo', 'Juno'], ICONS = ['Compass:info', 'Receipt:ok', 'PenLine:action', 'Clapperboard:warn', 'MessageCircle:info']
/** So many agents, and twenty-five jobs that go: a full house to look at. Nought ends whatever runs. */
export function crowdOf(box: Box, many: number) {
  const now = Date.now(), vi = box.one('house', 'house')?.lang === 'vi', month = new Date(now).toISOString().slice(0, 7), does = vi ? ['Đọc thư mới', 'Soạn trả lời', 'So sánh số liệu', 'Viết tóm tắt'] : ['Reads the new mail', 'Drafts an answer', 'Compares the figures', 'Writes it up'], tasks = vi ? ['Xem lại danh sách khách', 'Kiểm tra tồn kho', 'Chuẩn bị báo cáo tuần', 'Tìm hoá đơn còn thiếu', 'Dịch hướng dẫn'] : ['Go over the customer list', 'Check what is in stock', 'Prepare the weekly report', 'Find the missing bills', 'Translate the guide']
  box.quietly(() => {
    if (!many) { for (const one of box.all('job')) if (one.state !== 'done' && one.state !== 'stopped') box.drop('job', one.id); return }
    const had = box.all('person').filter((one) => one.agent).length
    for (let n = had; n < many; n += 1) box.put('person', { id: `crowd-${n}`, name: `${NAMES[n % 10]} ${Math.floor(n / 10) + 1}`, role: tasks[n % 5]!, team: '', email: '', access: 'member', agent: true, boss: box.me, icon: ICONS[n % 5]!, budget: 4_000 + (n % 7) * 1_500 })
    const all = box.all('person').filter((one) => one.agent)
    for (let n = box.all('job').filter((one) => one.state === 'running').length; n < 25; n += 1) { const agent = all[(n * 3) % all.length]!, cost = 20 + (n * 37) % 260, began = now - (2 + n * 4) * MINUTE; box.put('job', { id: `crowd-job-${n}`, agent: agent.id, title: tasks[n % 5]!, by: box.me, at: began, state: 'running', cost, kept: 80 + (n * 53) % 300, months: { [month]: cost }, steps: does.map((words, k) => ({ id: `${n}-${k}`, words, state: k < n % 4 ? 'done' as const : k === n % 4 ? 'now' as const : 'todo' as const })), lines: [{ id: `crowd-line-${n}`, by: box.me, at: began, words: tasks[n % 5]! }] }) }
  })
}
