// The made-up agency that the `agency-*.mjs` journeys go through the day of. What builds, opens and reads it is `lib.mjs`, the same as for the shop.
import { homedir } from 'node:os'
import { join } from 'node:path'
import { buildFreshApp, settle, startJourney } from './lib.mjs'
export { isMain, runStandalone, settle } from './lib.mjs'

export const AGENCY = {
  seed: 'agency-seed.ts', pictures: join(homedir(), 'out', 'agency-journeys'), built: 'AGENCY_JOURNEY_APP_DIR', locale: 'en-GB', zone: 'UTC', timeout: 45_000, width: 1440,
  is: { name: 'Northstar Creative', line: 'Independent brand and digital studio', look: 'harbour', frame: 'side', lang: 'en', currency: 'GBP', zone: 'UTC', noLibrary: true },
}
export const PICTURES_DIR = AGENCY.pictures
export const buildFreshAgencyApp = () => buildFreshApp(AGENCY)
export const startAgencyJourney = (name) => startJourney(name, AGENCY)

export async function pickDate(page, trigger, isoDate) {
  await trigger.click()
  const dialog = page.getByRole('dialog').last()
  await dialog.waitFor({ timeout: 15_000 })
  const target = dialog.locator(`[data-present] button[data-date="${isoDate}"]`).first()
  const way = isoDate < new Date().toISOString().slice(0, 10) ? /Previous month/i : /Next month/i
  for (let i = 0; i < 6 && !(await target.isVisible().catch(() => false)); i++) {
    await dialog.getByRole('button', { name: way }).click()
    await settle(page, 250)
  }
  await target.click()
  await settle(page, 400)
}
