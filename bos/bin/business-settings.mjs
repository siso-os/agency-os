// Single canonical business settings validator, planner, and printer adapter.
// Shared by both printers (`new-os.mjs` filesystem scaffold and `settings.mjs` SQLite print)
// so a single settings file drives both with fail-closed validation before any byte is written.
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { work } from './lay.mjs'
import { fromFile } from './trade.mjs'
import { VIETNAM_FILES } from './vietnam-files.mjs'

// The archetypes, their aliases and the upload ceilings are not repeated here: they are read from
// hands/settings.ts and base/upload.ts, so the printers cannot drift from the app they print.
export const SHOP_PLACES = Object.freeze(['till', 'stock', 'goods', 'orders'])

/** Load a workspace source module in either Vitest or plain Node without duplicating hooks. */
export async function loadWork(file) {
  if ('__vitest_worker__' in globalThis) return import(/* @vite-ignore */ `../workspace/src/${file}`)
  return work(file)
}

const isObject = (value) => Boolean(value) && typeof value === 'object' && !Array.isArray(value)
const isClientOsSpec = (raw) => isObject(raw) && typeof raw.os === 'string' && /(^|\.)client-os\/1$/.test(raw.os)

/** Convert legacy client-os/1 specs into BusinessSettings; pass native v1 settings through. */
export function normalizeSettingsInput(raw) {
  return isClientOsSpec(raw) ? fromFile(raw, { settings: true }) : raw
}

/** What a first print must be told, by its place in the settings file, and the place it has in a client-os/1 spec. */
const REQUIRED = [
  ['version', 'os', '1'],
  ['business.name', 'name', 'the name of the business'],
  ['business.kind', 'industry', 'retail-shop or agency'],
  ['business.currency', 'locale.currency', 'a currency code like VND or USD'],
  ['packs.vietnam', null, 'true or false'],
  ['packs.shop', null, 'true or false'],
  ['locale.lang', 'locale.language', 'en or vi'],
  ['locale.zone', 'locale.timezone', 'an IANA time zone like Asia/Ho_Chi_Minh'],
  ['uploads', 'uploads', 'a byte limit for at least one purpose'],
  ['own.dir', 'own.dir', '"own/"'],
  ['own.protected', 'own.protected', 'true'],
  ['roles', 'roles', 'at least one role'],
  ['tables', 'objects', 'a list of tables'],
]
const REQUIRED_OF_A_SHOP = [
  ['rules.agreedPrices', 'rules.agreedPrices', 'downToCost or countTowardCap'],
  ['rules.band', 'rules.band', '0 to 10000 basis points'],
  ['rules.caps', 'rules.caps', 'the most each role may take off, in basis points'],
]
const answerAt = (input, path) => path.split('.').reduce((at, key) => (isObject(at) ? at[key] : undefined), input)
const unanswered = (value) => value === undefined || value === null || (typeof value === 'string' && !value.trim())

/** Every required answer the file leaves out, named by the exact path it has in that file. */
function missingAnswers(input, { spec, shop, purposes }) {
  return [...REQUIRED, ...(shop ? REQUIRED_OF_A_SHOP : [])].flatMap(([native, legacy, needs]) => {
    const path = spec ? legacy : native
    if (!path || !unanswered(answerAt(input, path))) return []
    return [{ path, needs: path === 'uploads' ? `${needs}: ${purposes.map((one) => `uploads.${one}`).join(', ')}` : needs }]
  })
}

/**
 * Validate business settings fail-closed before any directory or file is touched.
 * Collects every missing or invalid answer and throws a single error naming all paths.
 * Strict unless a caller says otherwise: only an update of a business that is already printed may
 * leave answers out, because what was saved at its first print is then kept (hands/settings-apply.ts).
 */
export async function validateBusinessSettings(input, options = {}) {
  const { requireComplete = true, allowClientOsSpec = true } = options
  const { archetypeOf, checkSettings } = await loadWork('hands/settings.ts')
  const { Wrong } = await loadWork('hands/names.ts')
  const spec = allowClientOsSpec && isClientOsSpec(input)
  let missing = []
  if (requireComplete && isObject(input)) {
    const { UPLOAD_PURPOSES } = await loadWork('base/upload.ts')
    const kind = archetypeOf(spec ? input.industry : answerAt(input, 'business.kind'))
    // An agency with the shop pack on is told to switch it off, not asked for a shop's rules.
    const shop = kind === 'retail-shop' || (!kind && answerAt(input, 'packs.shop') === true)
    missing = missingAnswers(input, { spec, shop, purposes: UPLOAD_PURPOSES })
  }
  const said = missing.map(({ path, needs }) => `${path} is missing: needs ${needs}.`)
  // A spec is read by an adapter that stops at its first fault, so say all that is missing before it starts.
  if (spec && said.length) {
    if (!unanswered(input.industry) && !archetypeOf(input.industry)) said.unshift('industry must be one of the supported archetypes (retail-shop or agency); other trades are parked.')
    throw new Wrong(said.join('\n'))
  }
  let candidate = spec ? normalizeSettingsInput(input) : input
  // The adapter keeps the trade's own word for itself; a first print stores the archetype it stands for.
  if (spec && requireComplete) candidate = { ...candidate, business: { ...candidate.business, kind: archetypeOf(candidate.business.kind) ?? candidate.business.kind } }
  try {
    checkSettings(candidate, { requireComplete })
  } catch (error) {
    if (!said.length || !(error instanceof Wrong)) throw error
    // Its lines start with the path. Leave out what was just said more exactly.
    const named = (line) => { const at = line.split(' ', 1)[0]; return missing.some(({ path }) => path === at || path.startsWith(`${at}.`)) }
    throw new Wrong([...said, ...error.message.split('\n').filter((line) => !named(line))].join('\n'))
  }
  if (said.length) throw new Wrong(said.join('\n'))
  return candidate
}

/**
 * The regional and shop packs of a scaffold asked for with plain switches (`new-os.mjs <folder> --shape agency-ops`).
 * A settings file is held to the same two rules by checkSettings: an agency never gets the Vietnam or the shop pack.
 * Throws before anything is written. Speaking Vietnamese is no pack, so an agency may still open in `vi`.
 * `orders` is left alone here: the agency-ops workspace itself opens with that page, for its own bespoke work.
 */
export function resolveScaffoldPacks(asked = {}) {
  const vietnam = asked.vietnamPack ?? (asked.lang === 'vi' || asked.currency === 'VND')
  if (asked.shape !== 'agency-ops') return { vietnam }
  const wrong = []
  if (String(asked.currency ?? '').toUpperCase() === 'VND') wrong.push('--currency cannot be VND for an agency because the Vietnam pack is disabled for agencies.')
  if (asked.vietnamPack === true) wrong.push('packs.vietnam cannot be enabled for an agency.')
  if (asked.shopPack === true) wrong.push('packs.shop cannot be enabled for an agency.')
  const shop = String(asked.places ?? '').split(',').map((one) => one.trim().toLowerCase()).filter((one) => one !== 'orders' && SHOP_PLACES.includes(one))
  if (shop.length) wrong.push(`--places cannot have ${shop.join(', ')} for an agency because the shop pack is disabled for agencies.`)
  if (wrong.length) throw new Error(wrong.join('\n'))
  return { vietnam: false }
}

/**
 * Build the deterministic print plan consumed by both printers (filesystem scaffold + SQLite store).
 * Fails closed before a single byte is written anywhere on disk.
 */
export async function resolveBusinessPlan(input, options = {}) {
  const settings = await validateBusinessSettings(input, options)
  const { archetypeOf } = await loadWork('hands/settings.ts')
  const archetype = archetypeOf(settings.business.kind)
  const vi = Boolean(settings.packs.vietnam)
  const shop = Boolean(settings.packs.shop)
  const locale = {
    lang: settings.locale?.lang ?? (vi ? 'vi' : 'en'),
    zone: settings.locale?.zone ?? (vi ? 'Asia/Ho_Chi_Minh' : 'UTC'),
  }
  const uploads = settings.uploads ? { ...settings.uploads } : {}
  const own = {
    dir: settings.own?.dir ?? 'own/',
    protected: settings.own?.protected ?? true,
    blocks: [...(settings.own?.blocks ?? [])],
  }
  const teamScopedTables = settings.tables
    .filter((table) => Boolean(table.assignment && table.assignment !== false && table.assignment.teamScoped === true))
    .map((table) => table.id)
  const vietnamPackFiles = vi ? Object.values(VIETNAM_FILES) : []
  const scaffoldOptions = {
    name: settings.business.name,
    lang: locale.lang,
    currency: settings.business.currency,
    zone: locale.zone,
    vietnamPack: vi,
    shopPack: shop,
    ...(settings.uploads ? { uploadCaps: { ...settings.uploads } } : {}),
    ownBoundary: own,
    fromSettings: true,
    noLibrary: true,
  }
  return {
    settings,
    archetype,
    business: {
      name: settings.business.name,
      kind: settings.business.kind,
      archetype,
      currency: settings.business.currency,
    },
    packs: { vietnam: vi, shop },
    locale,
    uploads,
    own,
    shopPlaces: [...SHOP_PLACES],
    teamScopedTables,
    vietnamPackFiles,
    scaffoldOptions,
  }
}

/** Read and validate a settings JSON file from disk without writing anything. */
export async function readBusinessSettingsFile(filePath, options = {}) {
  const raw = JSON.parse(readFileSync(resolve(filePath), 'utf8'))
  return resolveBusinessPlan(raw, options)
}
