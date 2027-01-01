// origin: siso build. Central AI privacy & purse gate for shop daily jobs.
// Enforces:
// 1. `forbidOutsideAi: true` jobs (e.g. money_watch, owner_morning) NEVER call AI.
// 2. Calls run only when the shop has its own configured key AND `agents/purse.ts` has room.
// 3. When no key or over budget, callers fall back to deterministic rules and show the plain note.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import { monthAt, purseOf } from '../agents/door.ts'
import type { ShopJobSpec } from './spec.ts'

export type ShopAiStatus = 'ok' | 'disabled' | 'forbidden' | 'no_key' | 'over_budget'

export interface ShopAiGate {
  allowed: boolean
  status: ShopAiStatus
  note?: string
}

export interface ShopAiContext {
  /** Whether the shop currently has its own AI model key configured (from `defaultModelTarget`). */
  hasKey: boolean
  /** Optional text polish callback; only invoked when `gate.allowed === true`. */
  complete?: (prompt: string, maxChars: number) => Promise<string | null>
}

export const NO_KEY_NOTE: Record<Lang, string> = {
  en: 'No AI key set — running on rules only.',
  vi: 'Chưa gắn khoá AI — chỉ chạy theo luật.',
}

export const OVER_BUDGET_NOTE: Record<Lang, string> = {
  en: 'Monthly AI limit reached — running on rules only.',
  vi: 'Đã chạm mức chi AI tháng này — chỉ chạy theo luật.',
}

export const FORBIDDEN_NOTE: Record<Lang, string> = {
  en: 'Financial data never leaves the server — running on rules only.',
  vi: 'Số liệu tiền không gửi ra AI bên ngoài — chỉ chạy theo luật.',
}

export function checkShopAiGate(
  box: Pick<Box, 'one' | 'all'>,
  spec: Pick<ShopJobSpec, 'useAi' | 'forbidOutsideAi'>,
  hasKey: boolean,
  now: number,
  lang: Lang = box.one('house', 'house')?.lang ?? 'en',
): ShopAiGate {
  if (spec.forbidOutsideAi) return { allowed: false, status: 'forbidden', note: FORBIDDEN_NOTE[lang] }
  if (!spec.useAi) return { allowed: false, status: 'disabled' }
  if (!hasKey) return { allowed: false, status: 'no_key', note: NO_KEY_NOTE[lang] }
  const month = monthAt(box, now)
  const housePurse = purseOf(box, null, month)
  if (housePurse && housePurse.left <= 0) {
    return { allowed: false, status: 'over_budget', note: OVER_BUDGET_NOTE[lang] }
  }
  return { allowed: true, status: 'ok' }
}

/** Optional AI text helper: strictly returns `fallback` when blocked or on error. */
export async function maybePolishText(
  box: Pick<Box, 'one' | 'all'>,
  spec: Pick<ShopJobSpec, 'useAi' | 'forbidOutsideAi'>,
  ai: ShopAiContext,
  prompt: string,
  fallback: string,
  now: number,
  maxChars = 2000,
): Promise<{ text: string; gate: ShopAiGate }> {
  const lang = box.one('house', 'house')?.lang ?? 'en'
  const gate = checkShopAiGate(box, spec, ai.hasKey, now, lang)
  if (!gate.allowed || !ai.complete) return { text: fallback, gate }
  try {
    const out = await ai.complete(prompt, maxChars)
    const clean = out?.trim()
    return { text: clean || fallback, gate }
  } catch {
    return { text: fallback, gate }
  }
}
