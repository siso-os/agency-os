// origin: siso build. Pure client-facing stage labels, tones, and progress grouping for the Client page.
import type { Choice, Lang, Tone } from '../../src/base/model.ts'
import type { ClientDeskItem, ClientDeskStatus } from './client.ts'

export type ClientDeskPhase = 'loading' | 'unconfigured' | 'connected' | 'unreachable'

export function clientDeskPhase(said?: ClientDeskStatus, hasWrong = false): ClientDeskPhase {
  if (!said) return hasWrong ? 'unreachable' : 'loading'
  if (!said.configured) return 'unconfigured'
  return said.reachable ? 'connected' : 'unreachable'
}

const STAGE_META: Record<string, { en: string; vi: string; tone: Tone }> = {
  you: { en: 'Waiting on you', vi: 'Đang chờ bạn', tone: 'warn' },
  check: { en: 'Ready to check', vi: 'Sẵn sàng để xem', tone: 'action' },
  doing: { en: 'In progress', vi: 'Đang thực hiện', tone: 'info' },
  got: { en: 'Received', vi: 'Đã tiếp nhận', tone: 'neutral' },
  done: { en: 'Finished', vi: 'Đã xong', tone: 'ok' },
}

/** Turn a stage code into plain client words and our semantic tone — never a raw code or capitals. */
export function stageChoice(stage: string, lang: Lang): Choice {
  const key = stage.trim().toLowerCase()
  const hit = STAGE_META[key]
  if (hit) return { id: key, label: lang === 'vi' ? hit.vi : hit.en, tone: hit.tone }
  const plain = key ? key[0]!.toUpperCase() + key.slice(1).replace(/[_-]+/g, ' ') : lang === 'vi' ? 'Đang theo dõi' : 'In progress'
  return { id: key || 'other', label: plain, tone: 'neutral' }
}

export interface ClientSummary {
  total: number
  done: number
  waiting: ClientDeskItem[]
  active: ClientDeskItem[]
  finished: ClientDeskItem[]
  percent: number
}

/** Group items the way a client reads their page: what waits for them first, then what is underway, then the last things done. */
export function summarizeClientItems(items: readonly ClientDeskItem[] = []): ClientSummary {
  const waiting: ClientDeskItem[] = []
  const active: ClientDeskItem[] = []
  const finished: ClientDeskItem[] = []
  for (const one of items) {
    const key = one.stage.trim().toLowerCase()
    if (key === 'you' || key === 'check') waiting.push(one)
    else if (key === 'done') finished.push(one)
    else active.push(one)
  }
  // Put items waiting directly on the client's answer before items ready to check.
  waiting.sort((a, b) => Number(a.stage === 'check') - Number(b.stage === 'check'))
  finished.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
  const total = items.length
  const done = finished.length
  const percent = total ? Math.round((done / total) * 100) : 0
  return { total, done, waiting, active, finished, percent }
}
