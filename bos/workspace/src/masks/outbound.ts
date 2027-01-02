// origin: siso build. Single fail-closed allowlist for record kinds exposed to the assistant model.
// A kind that has no outbound capture test is CLOSED to `/api/ask` by default.
// `test/workspace-outbound-masks.test.ts` fails if any `openIt` case or workspace `Kind` is missing from this registry.

/** Kinds opened by `hands/tools.ts` (`openIt`) that have an outbound PII capture test. */
export const OUTBOUND_TESTED_OPEN_KINDS = new Set<string>([
  'row', 'table', 'doc', 'room', 'person', 'bill', 'order', 'job', 'thread', 'day',
  'list', 'round', 'deed', 'card', 'goal', 'panel', 'screen', 'rule', 'score',
  'digest', 'alarm', 'quest', 'file', 'duty', 'offer', 'visit', 'site',
  'slip', 'make', 'drawer',
])

/** Special non-item views allowed in `openIt` (already covered by outbound PII tests). */
export const OUTBOUND_SPECIAL_VIEWS = new Set<string>([
  'checks', 'calls', 'till', 'debts', 'making',
])

/** Alias prefixes rewritten to a canonical kind by `addressOf`. */
const OPEN_ALIAS: Record<string, string> = {
  page: 'doc',
  event: 'day',
  message: 'room',
  turn: 'thread',
}

/** True only when `kind` has an explicit outbound PII test and is allowed for the assistant model. */
export function isOpenForAsk(kind: string): boolean {
  const canonical = OPEN_ALIAS[kind] ?? kind
  return OUTBOUND_TESTED_OPEN_KINDS.has(canonical)
}

/** Internal/non-assistant record kinds explicitly kept closed to `openIt` for the model. */
export const OUTBOUND_CLOSED_KINDS = new Set<string>([
  'house', 'remark', 'message', 'notice', 'later', 'snag', 'gate', 'role', 'outlet', 'pitch', 'advert', 'copy',
  'letter', 'stay', 'login', 'hatch', 'route', 'department', 'accounts', 'claim', 'care', 'errand', 'siteCheck',
  'returnRequest', 'account', 'statement', 'entry', 'habit', 'commission', 'board', 'newspick', 'newsstory',
  'newsgot', 'newsread', 'supplierBank', 'supplierCredit', 'shipment', 'buy', 'invoice', 'rate', 'agenda',
  'resource', 'feed', 'guard', 'incident', 'saleclaim', 'driveitem', 'drivemark', 'rubric', 'focus', 'practice',
  'desk', 'cover', 'handover', 'tierPlan', 'memberTier', 'contactKey', 'buyer', 'accord', 'offset', 'triOffset',
  'call', 'coupon', 'daily', 'transit', 'odd', 'openingDebt', 'deck', 'parcel', 'report', 'codBatch', 'codDispute', 'vehicle', 'fleetTrip',
  'fleetCost', 'past', 'kitchenpin', 'folder', 'consent', 'flow', 'case', 'phrase', 'moved', 'leaf', 'heading',
  'productRun', 'priceRun', 'factOffer', 'factNight', 'haul', 'scan', 'rival', 'tag', 'stall', 'wait', 'helpshelf', 'helppage',
  'helpmiss', 'opening', 'hopeful', 'turn', 'saying', 'adNames', 'adBatch', 'stint', 'payment', 'payee', 'reader',
  'newsletter', 'evening', 'priceException', 'productProposal', 'eodReport', 'known', 'kit', 'query', 'wage',
  'terms', 'share', 'payrun', 'viewaccount', 'viewsnap', 'cost', 'budget', 'closing', 'transfer', 'journal',
  'asset', 'handed', 'plan', 'saleCheck', 'prepaid', 'questdone', 'questswap', 'treat', 'chase', 'reach',
  'optout', 'repeat', 'deal', 'sharesale', 'fxrate', 'shareinvoice', 'clientroom', 'roomrule', 'roomrun', 'post',
  'ran', 'part', 'show', 'shelfBin', 'batch', 'piece', 'trip', 'stores', 'storeRun', 'clip', 'supply', 'pair',
  'night', 'sellAsk', 'talent', 'booking', 'shortlist', 'tstatement', 'posttarget', 'clientpost', 'tradeIn', 'shift', 'leave',
  'week', 'traintrack', 'trainlesson', 'trainattempt', 'amend', 'thanks',
])
