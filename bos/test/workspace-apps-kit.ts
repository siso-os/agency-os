// origin: siso build. An AI app of our own, written from the standard, a small business it signs in to, and the browser of whoever lets it in. No real
// app and no account anywhere.
import { createHash, randomBytes } from 'node:crypto'
import { expect } from 'vitest'
import type { AppRules, LetIn } from '../workspace/src/apps/names.ts'
import { Box } from '../workspace/src/base/box.ts'
import { KINDS, type Deed, type Held, type Row, type Table } from '../workspace/src/base/model.ts'
import { agree } from '../workspace/src/hands/answer.ts'
import { hands } from '../workspace/src/hands/mcp.ts'
import { sees } from '../workspace/src/server/sight.ts'
import type { Serving } from '../workspace/src/server/server.ts'
import { edit, open, team, type Browser, type Os } from './workspace-ways-kit.ts'

export const AT = 'https://os.team.test', DOC = 'https://claude.ai/oauth/doc', BACK = 'https://claude.ai/api/mcp/auth_callback'
export const GOODS: Table = { id: 'goods', name: 'Goods', one: 'good', icon: 'box', tone: 'slate', fields: [{ id: 'name', name: 'Name', type: 'text' }], views: [] } as never
export const TEA: Row = { id: 'tea', table: 'goods', order: 1, values: { name: 'Tea' }, by: 'ann', at: 1, made: 1 }
export const ON: AppRules = { on: true, from: ['claude', 'computer'], plain: true }
export const doc = (more: object = {}) => ({ client_id: DOC, client_name: 'Claude', redirect_uris: [BACK, 'http://localhost/callback'], token_endpoint_auth_method: 'none', ...more })
export const b64 = (bytes: Buffer) => bytes.toString('base64url')
export async function shop(rules: AppRules | null = ON, more: Partial<Held> = {}, serving: Partial<Serving> = {}, docs: Record<string, object> = { [DOC]: doc() }) {
  const asked: string[] = []
  const os = await open(undefined, { first: () => { const held = team(); return { ...held, house: held.house!.map((one) => ({ ...one, lang: 'en' as const, ...(rules ? { apps: rules } : {}) })), table: [GOODS], row: [TEA], ...more } }, hands: (request, who, box) => hands(request, who, box, sees), address: AT,
    reach: async (address) => { asked.push(address); const one = docs[address]; if (!one) throw new Error('nothing there'); return { bytes: new TextEncoder().encode(JSON.stringify(one)), type: 'application/json', at: address } }, ...serving })
  return Object.assign(os, { asked })
}
/** An AI app, as one would write it from the standard. */
export class Client {
  readonly os: Os; id: string; back: string; from: string; proof = b64(randomBytes(32)); state = b64(randomBytes(9)); key = ''; next = ''; readonly at: string
  constructor(os: Os, { id = DOC, back = BACK, from = '10.9.9.9', at = AT } = {}) { this.os = os; this.id = id; this.back = back; this.from = from; this.at = at }
  get(address: string) { return this.os.fetch(new Request(address, { redirect: 'manual' }), this.from) }
  async rpc(method: string, params: object = {}, key = this.key) { return this.os.fetch(new Request(`${this.at}/mcp`, { method: 'POST', headers: { 'content-type': 'application/json', ...(key ? { authorization: `Bearer ${key}` } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) }), this.from) }
  async tool(name: string, given: object = {}) { const answer = await this.rpc('tools/call', { name, arguments: given }); if (answer.status !== 200) return { status: answer.status, text: '', wrong: true }; const { result } = (await answer.json()) as { result: { content: { text: string }[]; isError?: boolean } }; return { status: 200, text: result.content[0]!.text, wrong: !!result.isError } }
  /** From the 401 to where the browser is sent, with nothing known beforehand but the address. */
  async found() {
    const closed = await this.rpc('initialize', {}, ''), where = /resource_metadata="([^"]+)"/.exec(closed.headers.get('www-authenticate') ?? '')![1]!
    const resource = (await (await this.get(where)).json()) as { resource: string; authorization_servers: string[] }
    const server = (await (await this.get(`${resource.authorization_servers[0]}/.well-known/oauth-authorization-server`)).json()) as { issuer: string; authorization_endpoint: string; token_endpoint: string; code_challenge_methods_supported: string[] }
    return { closed, resource, server }
  }
  begin(more: Record<string, string | null> = {}) {
    const said = new URLSearchParams({ response_type: 'code', client_id: this.id, redirect_uri: this.back, code_challenge: createHash('sha256').update(this.proof).digest('base64url'), code_challenge_method: 'S256', state: this.state, resource: `${this.at}/mcp`, scope: 'read write' })
    for (const [key, one] of Object.entries(more)) if (one === null) said.delete(key); else said.set(key, one)
    return this.get(`${this.at}/letin/authorize?${said}`)
  }
  form(path: string, said: Record<string, string>, from = this.from) { return this.os.fetch(new Request(`${this.at}/letin/${path}`, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(said).toString() }), from) }
  async take(code: string, more: Record<string, string> = {}) { const answer = await this.form('token', { grant_type: 'authorization_code', code, client_id: this.id, redirect_uri: this.back, code_verifier: this.proof, resource: `${this.at}/mcp`, ...more }); return this.keep(answer) }
  async renew(next = this.next, more: Record<string, string> = {}) { return this.keep(await this.form('token', { grant_type: 'refresh_token', refresh_token: next, client_id: this.id, ...more })) }
  private async keep(answer: Response) { const said = (await answer.json()) as { access_token?: string; refresh_token?: string; error?: string; scope?: string }; if (said.access_token) { this.key = said.access_token; this.next = said.refresh_token! } return { status: answer.status, headers: answer.headers, ...said } }
}
export const askIn = (answer: Response) => /#\/settings\/apps\/ask\/([\w-]{43})$/.exec(answer.headers.get('location') ?? '')?.[1] ?? ''
/** The browser of a person says yes, and we are back at the app with a code. */
export async function letIn(client: Client, person: Browser, reads = false, more: Record<string, string | null> = {}) {
  const id = askIn(await client.begin(more)); expect(id).not.toBe('')
  const what = await person.say<LetIn>('GET', `/api/apps/ask/${id}`); expect(what.status).toBe(200)
  const { to } = await person.say<{ to: string }>('POST', `/api/apps/ask/${id}`, { yes: true, reads }), back = new URL(to)
  return { id, what, back, code: back.searchParams.get('code') ?? '' }
}
export async function connected(os: Os, person: Browser, reads = false, given = {}) { const client = new Client(os, given), { code } = await letIn(client, person, reads); expect((await client.take(code)).status).toBe(200); return client }
export const deedsOf = (os: Os, who: string) => os.box.all('deed').filter((one) => one.by === who).sort((a, z) => a.at - z.at)
export const yesTo = (os: Os, who: string, deed: Deed) => os.write(who, [...deed.changes.map((one) => ({ ...one, id: `${one.id}y`, by: who, at: Date.now() })), edit('deed', deed, { ...deed, state: 'done', said: { by: who, at: Date.now() } })])
/** The page of a person, as far as it is needed to press yes there: what they agree to goes through the server like all they do. */
export async function presses(os: Os, who: string, deed: Deed) {
  const box = await Box.open({ read: async () => structuredClone(Object.fromEntries(KINDS.map((of) => [of, os.box.all(of)]))) as Held, write: async (changes) => { await os.write(who, changes) } }, () => { throw new Error('it is there') })
  box.me = who; const said = agree(box, box.one('deed', deed.id)!); await box.settled(); return said
}
