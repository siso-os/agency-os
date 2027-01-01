// origin: siso build. Sequence ("row of steps") rules, ready templates, daily sender cap, first-sentence extraction, and Scout draft helper.
import type { Box } from '../base/box.ts'
import { newId, type Chase, type ChaseStep, type Lang, type ReachLead, type ReachChannel } from '../base/model.ts'
import { DAY, dayIn } from '../calendar/times.ts'
import { isQuietThere, nextAwakeAt } from './clock.ts'
import { calledBy } from '../base/called.ts'

type Here = Pick<Box, 'one' | 'all'>

/** Ready starting rows of steps, by channel, in English and Vietnamese. */
export function readyChases(lang: Lang, by = 'system', at = Date.now()): Chase[] {
  const vi = lang === 'vi'
  return [
    {
      id: 'chase-email-intro',
      name: vi ? 'Chào hỏi qua thư (5 bước)' : 'Warm email intro (5 steps)',
      channel: 'email',
      dailyCap: 30,
      by,
      at,
      steps: [
        {
          id: 's1',
          waitDays: 0,
          channel: 'email',
          label: vi ? 'Lời chào đầu' : 'First note',
          body: vi
            ? 'Chào {{name}}, mình thấy bạn qua {{source}}. Bên mình đang làm việc cùng các nhóm tương tự và muốn hỏi bạn có rảnh 15 phút tuần này không?'
            : 'Hi {{name}}, I saw you via {{source}}. We work with a few teams like yours and wondered if you had 15 minutes this week?',
        },
        {
          id: 's2',
          waitDays: 2,
          channel: 'email',
          label: vi ? 'Hỏi lại nhẹ' : 'Short follow-up',
          body: vi
            ? 'Chào {{name}}, mình nhắc lại ngắn gọn câu hỏi trước. Nếu lúc này chưa phù hợp bạn cứ nói mình biết nhé.'
            : 'Hi {{name}}, floating this back up briefly. If now is not the right time, just say the word.',
        },
        {
          id: 's3',
          waitDays: 4,
          channel: 'email',
          label: vi ? 'Gửi một ví dụ' : 'One short example',
          body: vi
            ? '{{name}} ơi, bên mình mới giúp một đối tác từ {{source}} tiết kiệm vài giờ mỗi tuần. Bạn có muốn xem qua không?'
            : '{{name}}, we just helped another team from {{source}} save a few hours each week. Want a quick look?',
        },
        {
          id: 's4',
          waitDays: 3,
          channel: 'call',
          label: vi ? 'Gọi thử một lần' : 'One quick call',
          body: vi ? 'Gọi ngắn 2 phút hỏi xem họ có nhận được thư không.' : 'Quick 2-minute check-in call to see if the note landed.',
        },
        {
          id: 's5',
          waitDays: 5,
          channel: 'email',
          label: vi ? 'Dừng lịch sự' : 'Leave it politely',
          body: vi
            ? 'Mình sẽ không làm phiền thêm nữa, {{name}}. Khi nào bạn cần thì nhắn mình nhé.'
            : 'I will leave it here for now, {{name}}. Reach out any time if things change.',
          end: true,
        },
      ],
    },
    {
      id: 'chase-dm-short',
      name: vi ? 'Nhắn tin ngắn (4 bước)' : 'Short DM follow-up (4 steps)',
      channel: 'dm',
      dailyCap: 25,
      by,
      at,
      steps: [
        {
          id: 'd1',
          waitDays: 0,
          channel: 'dm',
          label: vi ? 'Chào ngắn' : 'First hello',
          body: vi
            ? 'Chào {{name}}, mình là {{sender}}. Mình thấy bạn từ {{source}} — bạn đang tìm đối tác mới đợt này không?'
            : 'Hey {{name}}, {{sender}} here. Came across you via {{source}} — are you open to a quick chat this month?',
        },
        {
          id: 'd2',
          waitDays: 2,
          channel: 'dm',
          label: vi ? 'Gợi ý giờ gọi' : 'Offer a time',
          body: vi
            ? '{{name}} ơi, nếu tiện mình gửi bạn hai khung giờ theo giờ bên bạn để trao đổi 10 phút nhé.'
            : 'Happy to send two times in your timezone for a 10-minute chat, {{name}}.',
        },
        {
          id: 'd3',
          waitDays: 4,
          channel: 'whatsapp',
          label: vi ? 'Hỏi lại qua WhatsApp' : 'Check in on WhatsApp',
          body: vi
            ? 'Chào {{name}}, mình là {{sender}} đã nhắn trước đó. Mình vẫn để chỗ nếu bạn muốn nói chuyện.'
            : 'Hi {{name}}, {{sender}} following up on my earlier note. No rush either way.',
        },
        {
          id: 'd4',
          waitDays: 4,
          channel: 'dm',
          label: vi ? 'Dừng lại' : 'Leave it',
          body: vi
            ? 'Mình tạm dừng ở đây nhé, {{name}}. Chúc bạn một tuần tốt lành.'
            : 'Leaving it here so I do not crowd your inbox, {{name}}. Have a good week.',
          end: true,
        },
      ],
    },
  ]
}

/** Replace {{name}}, {{source}}, {{sender}} blanks cleanly. */
export function renderTemplate(template: string, vars: { name?: string; source?: string; sender?: string }, lang?: Lang): string {
  const first = vars.name ? calledBy(vars.name, lang) : ''
  return template
    .replaceAll('{{name}}', first || vars.name?.trim() || '')
    .replaceAll('{{source}}', vars.source?.trim() || 'your profile')
    .replaceAll('{{sender}}', vars.sender ? calledBy(vars.sender, lang) : '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/** Extract the clean first sentence for "What works" attribution. */
export function firstSentence(text: string): string {
  const cleaned = text.trim().replace(/\s+/g, ' ')
  if (!cleaned) return ''
  const match = /^(.+?[.!?])(\s|$)/.exec(cleaned)
  return (match ? match[1]! : cleaned).slice(0, 90)
}

/** Count messages sent today by one sender (across all channels or one channel). */
export function dailySentCount(here: Here, senderId: string, now = Date.now(), channel?: ReachChannel): number {
  const zone = here.one('house', 'house')?.zone ?? 'UTC'
  const today = dayIn(now, zone)
  let count = 0
  for (const reach of here.all('reach')) {
    for (const entry of reach.log) {
      if (entry.status !== 'sent' || entry.by !== senderId) continue
      if (channel && entry.channel !== channel) continue
      if (dayIn(entry.at, zone) === today) count += 1
    }
  }
  return count
}

export interface NextStepState {
  step: ChaseStep
  index: number
  dueAt: number
  /** True when the step can be sent right now (not paused, not snoozed, time reached). */
  dueNow: boolean
  /** True when blocked only by quiet hours in their timezone. */
  quietBlocked: boolean
  /** Next timestamp when quiet hours end. */
  nextAwake?: number
}

/** Compute the next step in a lead's sequence, honoring pause/snooze/quiet hours. */
export function nextStepOf(
  reach: ReachLead,
  chase: Chase | undefined,
  theirZone: string,
  now = Date.now(),
): NextStepState | undefined {
  if (!chase || reach.state !== 'open' || reach.paused) return undefined
  const idx = reach.stepAt ?? 0
  const step = chase.steps[idx]
  if (!step) return undefined
  const lastTouch = [...reach.log].filter((e) => e.status === 'sent').sort((a, z) => z.at - a.at)[0]
  const baseAt = lastTouch ? lastTouch.at : reach.at
  const dueAt = Math.max(baseAt + step.waitDays * DAY, reach.snooze ?? 0)
  const quietBlocked = !!theirZone && isQuietThere(now, theirZone, reach.quietFrom, reach.quietUntil)
  return {
    step,
    index: idx,
    dueAt,
    dueNow: now >= dueAt && !quietBlocked,
    quietBlocked,
    ...(quietBlocked ? { nextAwake: nextAwakeAt(now, theirZone, reach.quietFrom, reach.quietUntil) } : {}),
  }
}

/** Build a first draft for a lead using only what is public in their record. Marked clearly as a draft for a person to send. */
export function draftForLead(
  input: { name: string; source?: string; note?: string; step?: ChaseStep; senderName: string },
  lang: Lang,
): string {
  const first = calledBy(input.name, lang) || input.name
  const src = input.source?.trim() || (lang === 'vi' ? 'giới thiệu' : 'our research')
  if (input.step?.body) {
    return renderTemplate(input.step.body, { name: input.name, source: src, sender: input.senderName }, lang)
  }
  const extra = input.note?.trim()
  if (lang === 'vi') {
    return `Chào ${first}, mình là ${calledBy(input.senderName, lang)}. Mình thấy bạn qua ${src}${extra ? ` (${extra.slice(0, 70)})` : ''}. Bạn có muốn nói chuyện ngắn 10 phút tuần này không?`
  }
  return `Hi ${first}, ${calledBy(input.senderName, lang)} here. I came across your name via ${src}${extra ? ` (${extra.slice(0, 70)})` : ''}. Would you be open to a quick 10-minute chat this week?`
}

export const TEMPLATE_TOKENS = ['name', 'source', 'sender'] as const
export type TemplateToken = (typeof TEMPLATE_TOKENS)[number]

export type TemplatePart =
  | { kind: 'text'; value: string }
  | { kind: 'token'; token: string }

/** Split a step template into plain text and `{{token}}` blanks so UI never renders raw braces. */
export function splitTemplate(text: string): TemplatePart[] {
  const parts: TemplatePart[] = []
  const re = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g
  let last = 0
  for (const m of text.matchAll(re)) {
    const start = m.index ?? 0
    if (start > last) parts.push({ kind: 'text', value: text.slice(last, start) })
    parts.push({ kind: 'token', token: m[1]!.toLowerCase() })
    last = start + m[0].length
  }
  if (last < text.length) parts.push({ kind: 'text', value: text.slice(last) })
  return parts.length ? parts : [{ kind: 'text', value: '' }]
}

/** Serialize structured text/token parts back into a stored template string. */
export const serializeTemplate = (parts: TemplatePart[]): string =>
  parts.map((p) => (p.kind === 'token' ? `{{${p.token}}}` : p.value)).join('')

/** Move one step in a sequence safely. */
export function moveStep(steps: ChaseStep[], from: number, to: number): ChaseStep[] {
  if (from === to || from < 0 || to < 0 || from >= steps.length || to >= steps.length) return steps
  const next = [...steps]
  const [moved] = next.splice(from, 1)
  if (!moved) return steps
  next.splice(to, 0, moved)
  return next
}

/** Update fields on one step by index. */
export const updateStep = (steps: ChaseStep[], idx: number, patch: Partial<ChaseStep>): ChaseStep[] =>
  steps.map((s, i) => (i === idx ? { ...s, ...patch } : s))

/** Append a new blank step with sane defaults. */
export function addStep(steps: ChaseStep[], channel: ReachChannel, lang: Lang): ChaseStep[] {
  const vi = lang === 'vi'
  return [
    ...steps,
    {
      id: newId(),
      waitDays: steps.length ? 3 : 0,
      channel,
      label: vi ? 'Lời hỏi thăm' : 'Follow-up note',
      body: vi ? 'Chào {{name}}, mình hỏi lại ngắn về tin trước.' : 'Hi {{name}}, checking back in briefly on my last note.',
    },
  ]
}

/** Remove a step by index (always keeps at least 1 step if wanted, or allows emptying). */
export const removeStep = (steps: ChaseStep[], idx: number): ChaseStep[] =>
  steps.filter((_, i) => i !== idx)

/** Save a sequence (create or patch) through the box so UI and agents share one path. */
export function commitChase(box: Box, chase: Chase): void {
  const existing = box.one('chase', chase.id)
  const clean: Chase = {
    ...chase,
    name: chase.name.trim() || 'Follow-up',
    dailyCap: Math.max(0, Math.min(500, Math.round(chase.dailyCap))),
    steps: chase.steps.map((s, idx) => ({
      ...s,
      waitDays: idx === 0 ? Math.max(0, Math.round(s.waitDays)) : Math.max(0, Math.min(365, Math.round(s.waitDays))),
    })),
    at: Date.now(),
  }
  if (existing) box.patch('chase', clean.id, clean)
  else box.put('chase', { ...clean, by: clean.by || box.me })
}

export interface StepCount {
  /** Leads currently standing at this step (open and not finished). */
  standing: number
  /** Leads who replied after receiving a send from this step. */
  answered: number
}

/** Count how many leads stand at each step right now and how many answered from it. */
export function stepCountsOf(
  chase: Chase,
  reaches: readonly ReachLead[],
): StepCount[] {
  const counts: StepCount[] = chase.steps.map(() => ({ standing: 0, answered: 0 }))
  const byId = new Map(chase.steps.map((s, i) => [s.id, i]))
  for (const r of reaches) {
    if (r.chase !== chase.id) continue
    if (r.state === 'open' && !r.paused) {
      const idx = Math.min(Math.max(0, r.stepAt ?? 0), chase.steps.length - 1)
      if (counts[idx]) counts[idx]!.standing += 1
    }
    const sorted = [...r.log].sort((a, z) => a.at - z.at)
    let lastSentIdx = -1
    let sentSeen = 0
    for (const entry of sorted) {
      if (entry.status === 'sent') {
        lastSentIdx = entry.step && byId.has(entry.step) ? byId.get(entry.step)! : Math.min(sentSeen, chase.steps.length - 1)
        sentSeen += 1
      } else if (entry.status === 'reply' && lastSentIdx >= 0 && counts[lastSentIdx]) {
        counts[lastSentIdx]!.answered += 1
        lastSentIdx = -1
      }
    }
  }
  return counts
}
