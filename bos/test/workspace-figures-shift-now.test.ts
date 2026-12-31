// @vitest-environment jsdom
// The hours and the pay of this week say when the shift somebody works right now is not in them, and only then.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { setLocale } from '@siso-blocks/ui'
import { expect, it } from 'vitest'
import { HOUSE } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Person } from '../workspace/src/base/model.ts'
import { ModulesContext, type Module } from '../workspace/src/modules.tsx'
import AtWork from '../workspace/src/pay/of.tsx'
import { idOfWeek } from '../workspace/src/pay/week.ts'
import { mondayOn } from '../workspace/src/rota/plan.ts'
import { dayKey } from '../workspace/src/fields/values.ts'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
const HOUR = 3_600_000, person = (id: string, access: Person['access'] = 'member'): Person => ({ id, name: id, role: '', team: '', email: `${id}@shop.test`, access })
it('says on the page of somebody at work that the shift now is not in it', async () => {
  const box = new Box(memorySource(), { house: [{ ...HOUSE, zone: 'UTC', me: 'ann' }], person: [person('ann', 'owner'), person('bo'), person('cy')] }); box.me = 'ann'
  const page = async (who: string, lang: 'en' | 'vi' = 'en') => {
    setLocale(lang); box.patch('house', 'house', { lang }); const host = document.createElement('div'), root = createRoot(host)
    await act(async () => { root.render(h(BoxContext.Provider, { value: box }, h(ModulesContext.Provider, { value: [{ id: 'time' }, { id: 'pay' }] as Module[] }, h(AtWork, { person: box.one('person', who)! })))) })
    const said = host.textContent ?? ''; await act(async () => root.unmount()); return said
  }
  const now = Date.now(), shift = (id: string, who: string, start: number, end?: number) => box.put('shift', { id, who, start, ...(end ? { end } : {}), at: start } as never)
  shift('s1', 'bo', now - 60_000); shift('s2', 'cy', now - 60_000, now - 30_000)
  expect(await page('bo')).toContain('the shift now is not in it'); expect(await page('bo', 'vi')).toContain('chưa tính ca đang làm'); expect(await page('cy')).not.toContain('the shift now'); expect(await page('cy')).toContain('not handed in yet')
  // A week that was handed in stands as it was written down, and one from the week before does not count in this one anyway.
  box.put('week', { id: idOfWeek('bo', mondayOn(dayKey(now))), who: 'bo', monday: mondayOn(dayKey(now)), state: 'sent', minutes: 60, at: now } as never); expect(await page('bo')).not.toContain('the shift now')
  shift('s3', 'cy', now - 8 * 24 * HOUR); expect(await page('cy')).not.toContain('the shift now')
})
