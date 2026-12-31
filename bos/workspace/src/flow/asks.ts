// origin: siso build. What Cases puts on Home and phone badges. Loaded lazily via `asks-late.ts`.
import type { Box } from '../base/box.ts'
import type { Lang } from '../base/kind.ts'
import { to } from '../base/words.ts'
import type { Ask } from '../modules.tsx'
import { act, givenTo, turnsFor } from './acts.ts'
import { formOf } from './run.ts'

export function flowAsks(box: Box, lang: Lang): Ask[] {
  const t = (en: string, viet: string) => (lang === 'vi' ? viet : en)
  return turnsFor(box).map(({ one, turn }): Ask => {
    const sum = Object.values(formOf(one, turn)).length
    const decision = { step: turn.step.id, attempt: turn.n, stage: turn.stage }
    return {
      id: `${one.id} ${turn.step.id} ${turn.n}`,
      at: turn.opened,
      ...(turn.due ? { until: turn.due } : {}),
      by: turn.asked === box.me ? undefined : turn.asked,
      title: turn.step.words,
      line: [one.name, turn.back ? `${t('Sent back', 'Bị trả lại')}: ${turn.back.why ?? ''}` : turn.due && turn.due < Date.now() ? t('Late', 'Đã trễ') : sum && !turn.step.yes ? t('begun', 'đang làm') : '', turn.step.yes && t('This decision cannot be undone.', 'Không thể hoàn tác quyết định này.')].filter(Boolean).join(' · '),
      href: to('flow', one.id),
      ...(turn.step.yes ? {
        facts: givenTo(one, turn),
        /* A figure somebody wrote down has no currency: it may be any sum. */
        ...(givenTo(one, turn).some(([, value]) => /\d{2,}/.test(value)) ? { worth: Infinity } : {}),
        yes: { label: t('Yes', 'Duyệt'), run: () => act(box, one.id, { did: 'yes', ...decision }, t('is finished', 'đã xong')) },
        refuse: (why: string) => act(box, one.id, { did: 'no', ...decision, why }, t('was stopped', 'đã dừng')),
      } : {}),
    }
  })
}
