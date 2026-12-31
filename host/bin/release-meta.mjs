// Shared reader and validator for home.sums (changes from partners already in this release) and moved.txt (changes a version asks of a client's own code).
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const TAG_RE = /^v(\d+)\.(\d+)\.(\d+)$/
const HOME_LINE = /^([0-9a-f]{64}) {2}(-|[^/\s][^\s]*)$/
const MOVED_LINE = /^(v\d+\.\d+\.\d+) {2}(\S.*)$/

const parseTag = (tag) => TAG_RE.exec(tag)?.slice(1).map(Number) ?? null
const after = (a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2]

/** Parse home.sums in `dir`: sha256 -> original path in the release it was made on ("" for added files). */
export function homeOf(dir) {
  const file = join(dir, 'home.sums')
  const lines = existsSync(file) ? readFileSync(file, 'utf8').split('\n') : []
  return Object.fromEntries(
    lines
      .map((line) => HOME_LINE.exec(line))
      .filter(Boolean)
      .map(([, sha, was]) => [sha, was === '-' ? '' : was]),
  )
}

/** Notes from moved.txt in `dir` that apply when moving from `base` to `to`. */
export function movedSince(dir, base, { to, oldMoved } = {}) {
  if (base && to && base === to) return []
  const file = join(dir, 'moved.txt')
  if (!existsSync(file)) return []
  const lines = readFileSync(file, 'utf8').split('\n')
  const baseVer = parseTag(base ?? '')
  if (baseVer) {
    return lines
      .map((line) => MOVED_LINE.exec(line))
      .filter((m) => m && after(parseTag(m[1]), baseVer) > 0)
      .map(([, , said]) => said)
  }
  if (typeof oldMoved === 'string') {
    const had = new Set(oldMoved.split('\n').map((l) => l.trim()))
    return lines
      .map((line) => MOVED_LINE.exec(line))
      .filter((m) => m && !had.has(m[0].trim()))
      .map(([, , said]) => said)
  }
  return []
}

/** Validate home.sums syntax and invariants. Returns an array of error strings (empty when valid). */
export function validateHomeSums(text) {
  const errors = []
  const seen = new Map()
  text.split('\n').forEach((raw, idx) => {
    const line = raw.replace(/\r$/, '')
    if (!line.trim() || line.startsWith('#')) return
    const m = HOME_LINE.exec(line)
    if (!m) {
      errors.push(`home.sums:${idx + 1}: expected "<64 lowercase hex>  <relative path or ->"`)
      return
    }
    const [, sha, target] = m
    if (/(?:^|\/)\.\.(?:\/|$)/.test(target)) {
      errors.push(`home.sums:${idx + 1}: path must not contain "..": ${target}`)
      return
    }
    if (seen.has(sha) && seen.get(sha) !== target) {
      errors.push(`home.sums:${idx + 1}: duplicate sha256 ${sha.slice(0, 12)} points to both ${seen.get(sha)} and ${target}`)
      return
    }
    seen.set(sha, target)
  })
  return errors
}

/** Validate moved.txt syntax. Returns an array of error strings (empty when valid). */
export function validateMovedTxt(text) {
  const errors = []
  text.split('\n').forEach((raw, idx) => {
    const line = raw.replace(/\r$/, '')
    if (!line.trim() || line.startsWith('#')) return
    const m = MOVED_LINE.exec(line)
    if (!m) {
      errors.push(`moved.txt:${idx + 1}: expected "vX.Y.Z  <instruction>"`)
    }
  })
  return errors
}

/** Validate moved.txt and home.sums in a kit directory before releasing. */
export function validateReleaseMeta(dir) {
  const errors = []
  const movedPath = join(dir, 'moved.txt')
  if (existsSync(movedPath)) errors.push(...validateMovedTxt(readFileSync(movedPath, 'utf8')))
  const homePath = join(dir, 'home.sums')
  if (existsSync(homePath)) errors.push(...validateHomeSums(readFileSync(homePath, 'utf8')))
  return { ok: errors.length === 0, errors }
}
