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

/** Previous calendar month in UTC so month-end and retainer journeys stay valid across month/year rollovers. */
export function previousMonth(now = new Date()) {
  const first = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
  const year = first.getUTCFullYear()
  const monthIndex = first.getUTCMonth()
  const mm = String(monthIndex + 1).padStart(2, '0')
  const id = `${year}-${mm}`
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate()
  const pad = (d) => String(d).padStart(2, '0')
  const firstMondayDay = 1 + ((8 - first.getUTCDay()) % 7)
  const name = new Intl.DateTimeFormat('en-GB', { month: 'long', timeZone: 'UTC' }).format(first)
  const shortName = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' }).format(first)
  return {
    id,
    year,
    start: `${id}-01`,
    end: `${id}-${pad(lastDay)}`,
    day: (d) => `${id}-${pad(d)}`,
    firstMondayDay,
    name,
    shortName,
    label: `${name} ${year}`,
  }
}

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
