// origin: siso build. How an agent from outside is told where this business is: one line to paste, for each of the usual ones.
import { fold } from '../base/fold.ts'

export type Where = 'claude' | 'codex' | 'other'
export const WHERES: Record<Where, string> = { claude: 'Claude Code', codex: 'Codex', other: 'MCP' }

/** A name every one of them takes: small letters, figures and dashes. */
export const plainName = (name: string) => fold(name).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 30) || 'business'
export function lineFor(where: Where, { name, at, key }: { /** What the business is called there. */ name: string; /** https://team.example.com */ at: string; key: string }): string {
  const own = plainName(name), url = `${at}/mcp`, hold = `${own.replaceAll('-', '_').toUpperCase()}_KEY`
  if (where === 'claude') return `claude mcp add --transport http ${own} ${url} --header "Authorization: Bearer ${key}"`
  // Codex reads a key from the surroundings, never from its own line.
  if (where === 'codex') return `export ${hold}=${key}\ncodex mcp add ${own} --url ${url} --bearer-token-env-var ${hold}`
  return JSON.stringify({ mcpServers: { [own]: { type: 'http', url, headers: { Authorization: `Bearer ${key}` } } } }, null, 2)
}
