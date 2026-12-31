// origin: siso build. What this server writes down of a fault goes through here. The secrets it holds itself are known by heart, so they are
// taken out also when they look like nothing.
import { findSecrets } from './foundation.ts'
import { clean, GONE } from '../watch/clean.ts'

const known = new Set<string>()
export const hide = (secret: string) => { if (secret.length >= 6) known.add(secret) }
export function safely(said: unknown): string {
  const line = clean(said, known)
  // A hit may cover only a key header. Never keep a fragment of a suspect line.
  return findSecrets(line).length ? GONE : line
}
