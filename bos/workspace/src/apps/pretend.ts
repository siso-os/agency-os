// origin: siso build. What a made-up business says of the apps its people work from: one is connected, one is asking (`#/settings/apps/ask/sample`).
// Fetched when it is asked for, never with the first page.
import type { Box } from '../base/box.ts'
import type { Source } from '../base/model.ts'
import { KEY_LASTS, KNOWN, MOST_KEYS, type Linked } from './names.ts'

const MINUTE = 60_000, DAY = 86_400_000
export function pretendApps(box: Box): Required<Pick<Source, 'apps'>> {
  const start = Date.now(), others = box.all('person').filter((one) => one.id !== box.me && !one.agent && !one.left && one.access !== 'guest'), app = (id: keyof typeof KNOWN, person: string, more: Partial<Linked>): Linked => ({ id: `${id}-${person}`, person, kind: 'app', for: 'app', name: KNOWN[id]!.name, host: KNOWN[id]!.hosts[0], reads: false, at: start - 20 * DAY, until: start + 160 * DAY, ...more })
  let all: Linked[] = [app('claude', box.me, { used: start - 12 * MINUTE }), ...(others[0] ? [app('chatgpt', others[0].id, { reads: true, used: start - 3 * DAY })] : [])], n = 0
  const mine = () => all.filter((one) => box.one('house', 'house')?.apps?.on && (one.person === box.me || box.one('person', box.me)?.access === 'owner'))
  return { apps: {
    list: async () => { if (!box.one('house', 'house')?.apps?.on) all = []; return { all: mine(), at: 'https://os.example.com/mcp' } },
    ask: async () => ({ name: 'Claude', host: 'claude.ai', computer: false, writes: true, known: true }),
    answer: async (_id, yes, reads) => { if (yes) all = [app('claude', box.me, { reads, at: Date.now(), used: undefined }), ...all.filter((one) => one.id !== `claude-${box.me}`)]; return '#/settings/apps' },
    make: async (what, name) => {
      if (all.filter((one) => one.person === box.me && one.kind === 'key').length >= MOST_KEYS) throw new Error(String(MOST_KEYS))
      const key = `bosk_${Array.from(crypto.getRandomValues(new Uint8Array(32)), (one) => (one % 36).toString(36)).join('')}`, one: Linked = { id: `key-${++n}`, person: box.me, kind: 'key', for: what, name, reads: what === 'read', end: key.slice(-4), at: Date.now(), until: Date.now() + KEY_LASTS }
      all = [one, ...all]; return { ...one, key }
    },
    end: async (id) => { all = all.filter((one) => one.id !== id) },
    endAll: async (person) => { all = all.filter((one) => (person === 'others' ? one.person === box.me : person !== null && one.person !== person)) },
  } }
}
