// origin: siso build. The dispensary pack for the Agency OS core, declared against `@agency-os/sdk` and built apart (`node packs/build.mjs packs/dispensary/extension.ts
// <folder>`, then OWN_BUNDLES=<folder>). pack.json stays the one list of what the pack holds; nothing in it is written here a second time.
// It is a function of the SDK, so it imports nothing that runs: not the core, and not the SDK either.
import type { ExtensionDefinition, Json, PageContext, RouteContext, Sdk } from '../../bos/workspace/packages/sdk/index.ts'
import pack from './pack.json' with { type: 'json' }

type Action = keyof typeof pack.capabilities
type Stage = (typeof pack.objects.lot.stages)[number]
const ACTIONS = Object.keys(pack.capabilities) as Action[], ROLES = Object.entries(pack.roles)
const DAY = /^\d{4}-\d\d-\d\d$/
const isDay = (value: string) => { const at = new Date(`${value}T00:00:00Z`); return DAY.test(value) && !Number.isNaN(at.getTime()) && at.toISOString().startsWith(value) }
const answer = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } })
const covers = (grants: readonly string[], action: string) => grants.includes(action) || grants.includes(`${pack.id}.*`)
const safe = (text: string) => text.replace(/[&<>"']/g, (sign) => `&#${sign.charCodeAt(0)};`)

/** Which roles of the shop may do this. */
export const rolesFor = (action: Action) => ROLES.filter(([, role]) => covers(role.grants, action)).map(([id, { name }]) => ({ id, name }))

export interface Papers { coaPassed: boolean; gacpOnFile: boolean; expiresOn: string; today: string; recalled?: boolean }
/** Where a lot stands by its papers, and what is missing. The till sells only what comes out as `on-sale`. */
export function checkLot({ coaPassed, gacpOnFile, expiresOn, today, recalled }: Papers): { stage: Stage['id']; name: string; missing: string[] } {
  const missing = [...(coaPassed ? [] : ['COA']), ...(gacpOnFile ? [] : ['GACP certificate'])]
  const id = recalled ? 'recalled' : expiresOn < today ? 'expired' : missing.length ? 'on-hold' : 'on-sale'
  return { stage: id, name: pack.objects.lot.stages.find((one) => one.id === id)!.name, missing }
}
/** What was given, read strictly: a paper nobody mentioned is not a paper that is there. Nothing: it is not a question about a lot. */
function papersIn(given: unknown): Papers | undefined {
  if (!given || typeof given !== 'object' || Array.isArray(given)) return undefined
  const { coaPassed, gacpOnFile, expiresOn, today, recalled, ...strange } = given as Record<string, unknown>
  if (Object.keys(strange).length || typeof coaPassed !== 'boolean' || typeof gacpOnFile !== 'boolean' || (recalled !== undefined && typeof recalled !== 'boolean')) return undefined
  if (typeof expiresOn !== 'string' || typeof today !== 'string' || !isDay(expiresOn) || !isDay(today)) return undefined
  return { coaPassed, gacpOnFile, expiresOn, today, ...(recalled === undefined ? {} : { recalled }) }
}
/** The core asks this before anybody gets here. It is asked again, so a route stays shut by itself wherever it is mounted. */
const requireMember = ({ caller }: Pick<RouteContext, 'caller'>) => (!caller?.id ? answer({ why: 'Sign in first.' }, 401) : caller.access === 'guest' ? answer({ why: 'That is not open to you.' }, 403) : undefined)
const WRONG = 'Say coaPassed and gacpOnFile (true or false), and expiresOn and today like 2027-01-31.'

function team({ house }: PageContext): string {
  const head = ROLES.map(([, { name }]) => `<th>${safe(name)}</th>`).join('')
  const rows = ACTIONS.map((action) => `<tr><th>${safe(pack.capabilities[action])}</th>${ROLES.map(([, { grants }]) => `<td>${covers(grants, action) ? 'Yes' : ''}</td>`).join('')}</tr>`).join('')
  return `<h1>${safe(house.name)}: who may do what</h1><table><thead><tr><th>Action</th>${head}</tr></thead><tbody>${rows}</tbody></table>`
}

export default ({ contract, defineExtension }: Sdk): ExtensionDefinition => defineExtension({
  contract, id: pack.id, version: pack.version, name: { en: pack.name }, when: { currency: pack.currency },
  routes: [
    { method: 'GET', path: '/may/:action', handle: (_request, context) => {
      const action = ACTIONS.find((one) => one === `${pack.id}.${context.params.action}`)
      return requireMember(context) ?? (action ? answer({ action, about: pack.capabilities[action], roles: rolesFor(action) }) : answer({ why: 'There is no such action.' }, 404))
    } },
    { method: 'POST', path: '/lots/check', handle: async (request, context) => {
      const no = requireMember(context); if (no) return no
      const papers = papersIn(await request.json().catch(() => undefined))
      return papers ? answer(checkLot(papers)) : answer({ why: WRONG }, 400)
    } },
  ],
  tools: [{
    name: 'lot_check', about: 'Says whether a lot may be sold by its papers, and which are missing: the COA, the GACP certificate or both. It changes nothing.',
    input: {
      properties: {
        coaPassed: { type: 'boolean', description: 'The certificate of analysis is there and passed' }, gacpOnFile: { type: 'boolean', description: 'The farm\'s GACP certificate is there' },
        expiresOn: { type: 'string', description: 'Sell by, like 2027-01-31' }, today: { type: 'string', description: 'Today where the shop is, like 2027-01-31' }, recalled: { type: 'boolean' },
      },
      required: ['coaPassed', 'gacpOnFile', 'expiresOn', 'today'],
    },
    run: (input): Json => { const papers = papersIn(input); return papers ? { ...checkLot(papers) } : { why: WRONG } },
  }],
  pages: [{ id: 'team', label: { en: pack.pages.find((one) => one.id === 'team')!.title }, icon: 'Users', render: team }],
})
