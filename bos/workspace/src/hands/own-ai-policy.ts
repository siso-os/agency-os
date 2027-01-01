// origin: siso build. Exact policy allowlists for staff personal AI access at `/mcp`.
// Pure rules: zero I/O, zero UI, zero partner names. A tool not named in OWN_AI_OPEN_TOOLS
// is closed by default with MSG_LAM_TREN_APP.
import type { App, OwnAiRules } from './mcp.ts'
import type { Lang } from '../base/kind.ts'
import type { Person } from '../base/model.ts'

/** Write tools a deputy's own AI key may execute directly (undoable for 7 days). */
export const PHO_CEO_TRUC_TIEP_CONG_CU: ReadonlySet<string> = Object.freeze(new Set([
  'price.change',
  'supplier_match.approve',
  'product.edit',
  'product.flag_issue',
  'supplier_match.refuse',
  'supplier_match.propose',
  'product.create_proposal',
  'content.article_done',
]))

/** Full allowlist of tools a deputy's own AI key may ever see or call. Do not widen without owner sign-off. */
export const PHO_CEO_AI_MO: ReadonlySet<string> = Object.freeze(new Set([
  'product.facts', 'product.profile', 'product.search', 'know.selling_notes', 'price.sku', 'price.change',
  'stock.find', 'stock.alternatives', 'stock.sku', 'product.edit', 'product.flag_issue',
  'supplier_match.queue', 'supplier_match.compare', 'supplier_match.propose', 'supplier_match.approve', 'supplier_match.refuse',
  'supplier_lines.unmatched_in_stock', 'product.create_proposal',
  'content.describe', 'content.script', 'content.history', 'content.submit', 'content.article_queue', 'content.article_done', 'content.publish_haravan',
  'skill.list', 'skill.get', 'skill.export', 'skill.feedback', 'skill.propose', 'workflow.get', 'social.draft', 'mkt.banner',
]))

/** Tools reserved strictly for the app UI (never through an outside AI). */
export const CONG_CU_LAM_TREN_APP: ReadonlySet<string> = Object.freeze(new Set([
  'customer.find', 'customer.balance', 'customer.note', 'debt.overdue', 'debt.promises', 'stock.movements', 'stock.cost', 'stock.adjust',
  'stock.low', 'reorder.suggestions', 'reorder.plans', 'reorder.plan', 'quote.open', 'quote.detail', 'quote.create', 'sales.today',
  'cash.position', 'bank.unmatched', 'supplier.compare_prices', 'purchase.waiting_from_supplier', 'purchase.buy_to_sell',
  'shipment.in_transit', 'shipment.detail', 'warranty.claims', 'sales.top', 'sales.overview', 'preorder.create', 'order.draft',
  'ads.roas_by_group', 'ads.budget_suggestions', 'ads.tired_ads', 'ads.today_actions', 'mkt.me_re', 'compet.search_board',
]))

/** Subset of PHO_CEO_AI_MO implemented at `/mcp` right now, plus `undo`. Every other tool fails closed. */
export const OWN_AI_OPEN_TOOLS: ReadonlySet<string> = Object.freeze(new Set([
  'supplier_lines.unmatched_in_stock',
  'supplier_match.queue',
  'supplier_match.compare',
  'product.search',
  'product.facts',
  'product.profile',
  'price.sku',
  'stock.find',
  'stock.sku',
  'stock.alternatives',
  'know.selling_notes',
  'content.article_queue',
  'content.history',
  'content.submit',
  'workflow.get',
  'supplier_match.propose',
  'supplier_match.approve',
  'supplier_match.refuse',
  'product.create_proposal',
  'product.edit',
  'product.flag_issue',
  'content.article_done',
  'price.change',
  'undo',
]))

/** Closed-door refusal text for tools that stay on the app (or are not in PHO_CEO_AI_MO). */
export const MSG_LAM_TREN_APP: Readonly<Record<Lang, string>> = Object.freeze({
  vi: 'Việc này làm trên app, không làm qua AI.',
  en: 'This is done in the app, not through AI.',
})

/** Message for tools permitted by PHO_CEO_AI_MO that are not built in the new version yet. */
export const MSG_CHUA_CO: Readonly<Record<Lang, string>> = Object.freeze({
  vi: 'Chưa có trong bản mới.',
  en: 'Not yet available in the new version.',
})

export const closedMessage = (lang: Lang): string => MSG_LAM_TREN_APP[lang] ?? MSG_LAM_TREN_APP.en
export const unavailableMessage = (name: string, lang: Lang): string =>
  PHO_CEO_AI_MO.has(name) && !CONG_CU_LAM_TREN_APP.has(name) && !OWN_AI_OPEN_TOOLS.has(name)
    ? (MSG_CHUA_CO[lang] ?? MSG_CHUA_CO.en)
    : closedMessage(lang)
export const isClosedOwnAiTool = (name: string): boolean => !OWN_AI_OPEN_TOOLS.has(name) || CONG_CU_LAM_TREN_APP.has(name) || (name !== 'undo' && !PHO_CEO_AI_MO.has(name))

/** Deputy role check: never an owner, never an agent, never someone who left. */
export function isOwnAiDeputy(me: Person | undefined, rules: OwnAiRules | undefined): boolean {
  if (!rules?.on || !me || me.left || me.agent || me.access === 'owner' || me.access === 'guest') return false
  return (me.roles ?? []).some((id) => rules.deputyRoles.includes(id))
}

/** Direct deputy execution is enabled unless the owner pulled the brake (`deputyDirect === false`). */
export const deputyDirectOn = (me: Person | undefined, rules: OwnAiRules | undefined): boolean =>
  isOwnAiDeputy(me, rules) && rules?.deputyDirect !== false

/** Content staff (product or marketing role) may execute content edits directly and undo for 24 h. */
export function isOwnAiContentStaff(me: Person | undefined, rules: OwnAiRules | undefined): boolean {
  if (!rules?.on || !me || me.left || me.agent || me.access === 'guest') return false
  return (me.roles ?? []).some((id) => rules.contentRoles.includes(id))
}

/** Single uniform message returned for every `price.change` refusal or 24-hour lock so no answer reveals why. */
export const MSG_PRICE_ASKS: Readonly<Record<Lang, string>> = Object.freeze({
  vi: 'Chờ người duyệt thay đổi giá cho sản phẩm này.',
  en: 'Waiting for a person to approve this price change.',
})
export const priceAskMessage = (lang: Lang): string => MSG_PRICE_ASKS[lang] ?? MSG_PRICE_ASKS.en

export const OWN_AI_CONTENT_DIRECT = new Set(['product.edit', 'product.flag_issue', 'content.article_done'])

/** Checks whether a content staff member may run a specific direct content tool (respects `agent_bac0_cua` / `agent_bac0_cong_cu` when exported). */
export function mayContentToolDirect(me: Person | undefined, rules: OwnAiRules | undefined, toolName: string): boolean {
  if (!isOwnAiContentStaff(me, rules)) return false
  if (rules?.contentTools !== undefined) return rules.contentTools.includes(toolName)
  return OWN_AI_CONTENT_DIRECT.has(toolName)
}

/** Enforces key/OAuth scope (`app.may`) on own-AI tools. Reads stay open; writes require the matching scope. */
export function appAllowsOwnAiTool(app: App, toolName: string, isWrite: boolean): boolean {
  if (!isWrite) return true
  if (app.reads) return false
  if (toolName === 'undo') return true
  if (app.may.rows !== 'alone') return false
  if (toolName === 'price.change') return app.may.money !== 'never' && !app.goods
  if (OWN_AI_SUPPLIER_TOOLS.has(toolName)) return !app.goods
  if (toolName === 'content.article_done' || toolName === 'content.submit') return app.may.pages !== 'never'
  return true
}

export const OWN_AI_SUPPLIER_TOOLS = new Set([
  'supplier_lines.unmatched_in_stock',
  'supplier_match.queue',
  'supplier_match.compare',
  'supplier_match.propose',
  'supplier_match.approve',
  'supplier_match.refuse',
  'product.create_proposal',
])
/** Marketing own-AI access: product texts, pictures and posts only. No cost, no supplier, no stock, no price edits, no customers. */
export const OWN_AI_MARKETING_TOOLS: ReadonlySet<string> = Object.freeze(new Set([
  'product.search',
  'product.facts',
  'product.profile',
  'know.selling_notes',
  'content.article_queue',
  'product.edit',
  'product.flag_issue',
  'content.article_done',
  'content.submit',
  'undo',
]))
/** True for content staff whose role is marketing only (not deputy, not product role). */
export function isOwnAiMarketingOnly(me: Person | undefined, rules: OwnAiRules | undefined): boolean {
  if (!isOwnAiContentStaff(me, rules) || isOwnAiDeputy(me, rules)) return false
  const roles = me?.roles ?? []
  return roles.includes('r-marketing') && !roles.includes('r-product')
}
export const OWN_AI_UNDO_MS = 86_400_000
/** Deputy AI actions are undoable for 7 days; other staff keep the 24-hour window. */
export const DEPUTY_AI_UNDO_MS = 7 * 86_400_000
/** Price-change refusal lock and anchor band remain strictly 24 hours so probing cannot reveal cost. */
export const PRICE_LOCK_MS = 86_400_000
export const OWN_AI_WRITE_TOOLS = new Set([
  ...PHO_CEO_TRUC_TIEP_CONG_CU,
  'content.submit',
  'undo',
])
