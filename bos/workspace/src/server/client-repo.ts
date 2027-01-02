// origin: siso build. Layer-3 client repository boot loader (`CLIENT_REPO=<folder>`).
// Strictly validates `agency.json` and `brand/brand.json` (no symlinks, strict JSON, no path traversal),
// fails closed on any invalid/corrupt manifest or tampered client bundle, and surfaces `ClientBrand`.
import { lstatSync, readFileSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'
import { CORNERS, FACES, SPACINGS, STYLES, hexOf, isStyle, lookFor } from '@siso-blocks/bos'
import type { Registry } from '../../packages/sdk/index.ts'
import type { Held, House } from '../base/model.ts'
import { loadBundles } from './extension-bundles.ts'

export type ClientRepoErrorCode = 'MISSING' | 'SYMLINK' | 'TRAVERSAL' | 'INVALID' | 'SCHEMA' | 'BUNDLE'

export class ClientRepoError extends Error {
  readonly code: ClientRepoErrorCode
  readonly bundleCode?: string
  constructor(code: ClientRepoErrorCode, message: string, bundleCode?: string) {
    super(message)
    this.name = 'ClientRepoError'
    this.code = code
    if (bundleCode !== undefined) this.bundleCode = bundleCode
  }
}

export interface ClientBrandTheme {
  readonly style?: string
  readonly look?: string
  readonly second?: string
  readonly corners?: string
  readonly spacing?: string
  readonly faces?: string
  readonly logo?: string
}

export interface ClientBrand {
  readonly slug: string
  readonly timezone: string
  readonly locale: string
  readonly theme: Readonly<ClientBrandTheme>
  readonly copy: Readonly<Record<string, Readonly<Record<string, string>>>>
}

export interface ClientAgency {
  readonly schema?: string
  readonly version: string
  readonly ring: 0 | 1 | 2 | 3
  readonly channel?: string
  readonly packs?: readonly string[]
  readonly own_dir?: 'own'
  readonly brand_dir?: 'brand'
  readonly release_url: string
  readonly public_key: string
}

export interface LoadedClientRepo {
  readonly root: string
  readonly agency: ClientAgency
  readonly brand: ClientBrand
  readonly bundlesDir?: string
}

const MAX_BYTES = 16 * 1024
const PICTURES = new Set(['.svg', '.png', '.webp', '.jpg', '.jpeg', '.ico', '.woff2'])
const FOLDER = /^(?!.*(?:^|\/)\.{1,2}(?:\/|$))[A-Za-z0-9._-]+(?:\/[A-Za-z0-9._-]+){0,7}$/
const PACK = /^[a-z][a-z0-9-]{1,31}$/
const VERSION = /^[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}(?:-(?:alpha|beta|rc)\.[0-9]{1,3})?$/
const SLUG = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/
const COPY_KEY = /^[a-z][A-Za-z0-9]*(?:\.[a-z][A-Za-z0-9]*)*$/
const SCHEMA_TAG = /^[a-z][a-z0-9-]{0,31}\.agency\/1$/

const text = (pattern: RegExp, most = 64) => (value: unknown): value is string =>
  typeof value === 'string' && value.length <= most && pattern.test(value)

const isObject = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value)

const isPublicKey = (value: unknown): boolean => {
  const b64 = typeof value === 'string' ? /^ed25519:([A-Za-z0-9+/]{43}=)$/.exec(value)?.[1] : undefined
  return !!b64 && Buffer.from(b64, 'base64').length === 32
}

const isReleaseUrl = (value: unknown): boolean => {
  if (!text(/^https:\/\/[^\s?#@%]+$/, 500)(value) || !/^[\x21-\x7e]+$/.test(value)) return false
  try {
    const host = new URL(value).hostname.replace(/\.$/, '')
    return !!host && host !== 'r2.dev' && !host.endsWith('.r2.dev')
  } catch {
    return false
  }
}

const isZone = (value: unknown): value is string => {
  try {
    return typeof value === 'string' && /^(?:UTC|[A-Za-z_]+(?:\/[A-Za-z0-9_+-]+)+)$/.test(value) && !!new Intl.DateTimeFormat('en', { timeZone: value })
  } catch {
    return false
  }
}

const isLocale = (value: unknown): value is string => {
  try {
    return typeof value === 'string' && /^[a-z]{2,3}(?:-[A-Za-z0-9]{2,8})*$/.test(value) && Intl.getCanonicalLocales(value)[0] === value
  } catch {
    return false
  }
}

/** Strict JSON object parser: refuses duplicate keys (including unicode escapes) and non-integer numbers. */
export function strictClientJson(raw: string): Record<string, unknown> {
  const tokens = /\s*(?:("(?:[^"\\]|\\.)*")|(-?\d[\d.eE+-]*)|([{}[\],:])|(true|false|null))/y
  const stack: (Set<string> | null)[] = []
  let at = 0
  let last: string | null = null
  const end = raw.trimEnd().length
  while (at < end) {
    tokens.lastIndex = at
    const match = tokens.exec(raw)
    if (!match) throw new Error('not JSON')
    const [, str, num, sign] = match
    at = tokens.lastIndex
    if (num !== undefined && (!/^-?\d+$/.test(num) || !Number.isSafeInteger(Number(num)))) {
      throw new Error('only whole numbers are allowed')
    }
    if (sign === '{') stack.push(new Set())
    else if (sign === '[') stack.push(null)
    else if (sign === '}' || sign === ']') stack.pop()
    else if (sign === ':' && last !== null) {
      const key = JSON.parse(last) as string
      const seen = stack.at(-1)
      if (seen?.has(key)) throw new Error(`"${key}" appears twice`)
      seen?.add(key)
    }
    last = str ?? null
  }
  const value: unknown = JSON.parse(raw)
  if (!isObject(value)) throw new Error('not a JSON object')
  return value
}

const AGENCY_RULES: Record<string, (value: unknown) => boolean> = {
  schema: text(SCHEMA_TAG),
  version: (value) => value === 'latest' || text(VERSION)(value),
  ring: (value) => Number.isInteger(value) && (value as number) >= 0 && (value as number) <= 3,
  channel: text(/^[a-z][a-z0-9-]{0,31}$/),
  packs: (value) => Array.isArray(value) && value.length <= 64 && value.every(text(PACK)) && new Set(value).size === value.length,
  own_dir: (value) => value === 'own',
  brand_dir: (value) => value === 'brand',
  release_url: isReleaseUrl,
  public_key: isPublicKey,
}
const AGENCY_REQUIRED = ['version', 'ring', 'release_url', 'public_key'] as const

const THEME_RULES: Record<string, (value: unknown) => boolean> = {
  style: text(/^[a-z][a-z0-9-]*$/),
  look: text(/^(?:#[0-9a-f]{6}|[a-z][a-z0-9-]*)$/i),
  second: text(/^#[0-9a-f]{6}$/i),
  corners: text(/^[a-z]+$/),
  spacing: text(/^[a-z]+$/),
  faces: text(/^[a-z]+$/),
  logo: (value) => text(FOLDER, 200)(value) && PICTURES.has(extname(value).toLowerCase()),
}

const BRAND_RULES: Record<string, (value: unknown) => boolean> = {
  $schema: text(/^\.\/brand\.schema\.json$/),
  slug: text(SLUG, 40),
  timezone: isZone,
  locale: isLocale,
  theme: isObject,
  copy: isObject,
}

function unknownKeys(given: Record<string, unknown>, rules: Record<string, unknown>): string[] {
  return Object.keys(given).filter((key) => !Object.hasOwn(rules, key))
}

function validateAgency(given: Record<string, unknown>): string[] {
  const issues: string[] = []
  for (const key of AGENCY_REQUIRED) if (given[key] === undefined) issues.push(`agency.json: ${key} is missing`)
  for (const key of unknownKeys(given, AGENCY_RULES)) issues.push(`agency.json: unknown key "${key}"`)
  for (const [key, value] of Object.entries(given)) {
    if (Object.hasOwn(AGENCY_RULES, key) && !AGENCY_RULES[key]!(value)) issues.push(`agency.json: ${key} is invalid`)
  }
  return issues
}

function validateBrand(given: Record<string, unknown>): string[] {
  const issues: string[] = []
  for (const key of ['slug', 'timezone', 'locale'] as const) if (given[key] === undefined) issues.push(`brand/brand.json: ${key} is missing`)
  for (const key of unknownKeys(given, BRAND_RULES)) issues.push(`brand/brand.json: unknown key "${key}"`)
  for (const [key, value] of Object.entries(given)) {
    if (Object.hasOwn(BRAND_RULES, key) && !BRAND_RULES[key]!(value)) issues.push(`brand/brand.json: ${key} is invalid`)
  }
  if (isObject(given.theme)) {
    for (const key of unknownKeys(given.theme, THEME_RULES)) issues.push(`brand/brand.json: theme has unknown key "${key}"`)
    for (const [key, value] of Object.entries(given.theme)) {
      if (Object.hasOwn(THEME_RULES, key) && !THEME_RULES[key]!(value)) issues.push(`brand/brand.json: theme.${key} is invalid`)
    }
  }
  if (isObject(given.copy)) {
    for (const [key, words] of Object.entries(given.copy)) {
      if (
        !COPY_KEY.test(key)
        || !isObject(words)
        || !Object.keys(words).length
        || Object.entries(words).some(([lang, said]) => !/^[a-z]{2}$/.test(lang) || typeof said !== 'string' || !said || said.length > 300 || /[<>]/.test(said))
      ) {
        issues.push(`brand/brand.json: copy "${key.slice(0, 60)}" must map 2-letter language codes to plain text`)
      }
    }
  }
  return issues
}

/** Walk each path segment under `base` refusing symlinks and traversal outside `base`. */
function walkSafePath(base: string, segments: readonly string[], label: string): string {
  let current = base
  for (let i = 0; i < segments.length; i++) {
    const part = segments[i]!
    if (!part || part === '.' || part === '..' || part.includes('/') || part.includes('\\') || part.includes('\0')) {
      throw new ClientRepoError('TRAVERSAL', `CLIENT_REPO ${label}: path traversal is refused`)
    }
    current = join(current, part)
    if (!current.startsWith(base + sep)) {
      throw new ClientRepoError('TRAVERSAL', `CLIENT_REPO ${label}: escapes repository root`)
    }
    const stat = lstatSync(current, { throwIfNoEntry: false })
    if (!stat) throw new ClientRepoError('MISSING', `CLIENT_REPO ${label} is missing`)
    if (stat.isSymbolicLink()) throw new ClientRepoError('SYMLINK', `CLIENT_REPO ${label}: symbolic links are refused`)
    const last = i === segments.length - 1
    if (last) {
      if (!stat.isFile()) throw new ClientRepoError('INVALID', `CLIENT_REPO ${label} is not a plain file`)
      if (stat.size > MAX_BYTES) throw new ClientRepoError('INVALID', `CLIENT_REPO ${label} exceeds ${MAX_BYTES} bytes`)
    } else if (!stat.isDirectory()) {
      throw new ClientRepoError('INVALID', `CLIENT_REPO ${label}: parent is not a directory`)
    }
  }
  return current
}

function readJsonFile(root: string, segments: readonly string[], label: string): Record<string, unknown> {
  const path = walkSafePath(root, segments, label)
  const raw = readFileSync(path, 'utf8')
  if (Buffer.byteLength(raw) > MAX_BYTES) throw new ClientRepoError('INVALID', `CLIENT_REPO ${label} exceeds ${MAX_BYTES} bytes`)
  try {
    return strictClientJson(raw)
  } catch (error) {
    throw new ClientRepoError('SCHEMA', `CLIENT_REPO ${label}: ${error instanceof Error ? error.message : String(error)}`)
  }
}

function checkOptionalLogoPath(root: string, logo: string | undefined) {
  if (!logo) return
  const brandRoot = join(root, 'brand')
  const parts = logo.split('/')
  let current = brandRoot
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i]!
    if (!part || part === '.' || part === '..' || part.includes('\\') || part.includes('\0')) {
      throw new ClientRepoError('TRAVERSAL', 'CLIENT_REPO brand/brand.json: theme.logo path traversal is refused')
    }
    current = join(current, part)
    if (!current.startsWith(brandRoot + sep)) {
      throw new ClientRepoError('TRAVERSAL', 'CLIENT_REPO brand/brand.json: theme.logo escapes brand/')
    }
    const stat = lstatSync(current, { throwIfNoEntry: false })
    if (!stat) return
    if (stat.isSymbolicLink()) throw new ClientRepoError('SYMLINK', 'CLIENT_REPO brand/brand.json: theme.logo symbolic link is refused')
    const last = i === parts.length - 1
    if (last && !stat.isFile()) throw new ClientRepoError('INVALID', 'CLIENT_REPO brand/brand.json: theme.logo is not a plain file')
    if (!last && !stat.isDirectory()) throw new ClientRepoError('INVALID', 'CLIENT_REPO brand/brand.json: theme.logo parent is not a directory')
  }
}

/** Synchronously validate and load a Layer-3 client repository. Fails closed on any missing, symlinked, or invalid file. */
export function loadClientRepo(folder: string): LoadedClientRepo {
  if (typeof folder !== 'string' || !folder.trim() || folder.includes('\0')) {
    throw new ClientRepoError('INVALID', 'CLIENT_REPO must be a non-empty directory path')
  }
  const root = resolve(folder.trim())
  const stat = lstatSync(root, { throwIfNoEntry: false })
  if (!stat) throw new ClientRepoError('MISSING', `CLIENT_REPO directory does not exist: ${root}`)
  if (stat.isSymbolicLink()) throw new ClientRepoError('SYMLINK', `CLIENT_REPO directory must not be a symbolic link: ${root}`)
  if (!stat.isDirectory()) throw new ClientRepoError('INVALID', `CLIENT_REPO path is not a directory: ${root}`)

  const agencyRaw = readJsonFile(root, ['agency.json'], 'agency.json')
  const agencyIssues = validateAgency(agencyRaw)
  if (agencyIssues.length) throw new ClientRepoError('SCHEMA', agencyIssues.join('; '))

  const brandRaw = readJsonFile(root, ['brand', 'brand.json'], 'brand/brand.json')
  const brandIssues = validateBrand(brandRaw)
  if (brandIssues.length) throw new ClientRepoError('SCHEMA', brandIssues.join('; '))

  const themeRaw = (brandRaw.theme as Record<string, string> | undefined) ?? {}
  checkOptionalLogoPath(root, themeRaw.logo)

  const copyRaw = (brandRaw.copy as Record<string, Record<string, string>> | undefined) ?? {}
  const copy: Record<string, Readonly<Record<string, string>>> = {}
  for (const [key, words] of Object.entries(copyRaw)) copy[key] = Object.freeze({ ...words })

  const brand: ClientBrand = Object.freeze({
    slug: brandRaw.slug as string,
    timezone: brandRaw.timezone as string,
    locale: brandRaw.locale as string,
    theme: Object.freeze({ ...themeRaw }),
    copy: Object.freeze(copy),
  })

  const agency: ClientAgency = Object.freeze({
    ...(agencyRaw.schema !== undefined ? { schema: agencyRaw.schema as string } : {}),
    version: agencyRaw.version as string,
    ring: agencyRaw.ring as 0 | 1 | 2 | 3,
    ...(agencyRaw.channel !== undefined ? { channel: agencyRaw.channel as string } : {}),
    ...(agencyRaw.packs !== undefined ? { packs: Object.freeze([...(agencyRaw.packs as string[])]) } : {}),
    ...(agencyRaw.own_dir !== undefined ? { own_dir: 'own' as const } : {}),
    ...(agencyRaw.brand_dir !== undefined ? { brand_dir: 'brand' as const } : {}),
    release_url: agencyRaw.release_url as string,
    public_key: agencyRaw.public_key as string,
  })

  const bundlesPath = join(root, 'bundles')
  const bundlesStat = lstatSync(bundlesPath, { throwIfNoEntry: false })
  let bundlesDir: string | undefined
  if (bundlesStat) {
    if (bundlesStat.isSymbolicLink()) throw new ClientRepoError('SYMLINK', 'CLIENT_REPO bundles/ must not be a symbolic link')
    if (!bundlesStat.isDirectory()) throw new ClientRepoError('INVALID', 'CLIENT_REPO bundles must be a directory')
    bundlesDir = bundlesPath
  }

  return Object.freeze({ root, agency, brand, ...(bundlesDir ? { bundlesDir } : {}) })
}

/** Load compiled client-repo bundles through `loadBundles()`, failing closed on any refusal (DIGEST/IMPORT/CONTRACT/etc.). */
export async function loadClientBundles(bundlesDir: string, registry: Registry): Promise<string[]> {
  const { loaded, refused } = await loadBundles(bundlesDir, registry)
  if (refused.length) {
    const first = refused[0]!
    const summary = refused.map(({ id, code, why }) => `${id} (${code}): ${why}`).join('; ')
    throw new ClientRepoError('BUNDLE', `CLIENT_REPO bundle refused: ${summary}`, first.code)
  }
  return loaded
}

/** Apply validated client-repo brand defaults (`timezone`, `locale`, recognized `theme` fields) onto initial house state. */
export function applyClientBrandToHeld(held: Held, brand: ClientBrand): Held {
  const firstHouse = held.house?.[0]
  if (!firstHouse) return held
  const patch: Partial<House> = {
    zone: brand.timezone,
    lang: brand.locale.toLowerCase().startsWith('vi') ? 'vi' : 'en',
  }
  const { theme } = brand
  if (theme.style && isStyle(theme.style)) Object.assign(patch, STYLES[theme.style])
  if (theme.look) {
    const look = lookFor(theme.look)
    if (look) patch.look = look
  }
  if (theme.second) {
    const second = hexOf(theme.second)
    if (second) patch.second = second
  }
  if (theme.corners && (CORNERS as readonly string[]).includes(theme.corners)) patch.corners = theme.corners as House['corners']
  if (theme.spacing && (SPACINGS as readonly string[]).includes(theme.spacing)) patch.spacing = theme.spacing as House['spacing']
  if (theme.faces && (FACES as readonly string[]).includes(theme.faces)) patch.faces = theme.faces as House['faces']
  return {
    ...held,
    house: [{ ...firstHouse, ...patch }, ...held.house!.slice(1)],
  }
}
