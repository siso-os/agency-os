// origin: siso build. Deterministic, zero-LLM-latency bilingual (VI + EN, accent-insensitive)
// multi-agent intent and human-escalation router for Agency OS unified inbox.
// 100% draft-only by construction: never auto-sends messages to customers.

import { fold } from '../base/fold.ts'

export type AgentLane =
  | 'sales_catalog'
  | 'order_fulfillment'
  | 'after_sales_returns'
  | 'wholesale_vip'
  | 'general_faq'

export const AGENT_LANES: readonly AgentLane[] = [
  'sales_catalog',
  'order_fulfillment',
  'after_sales_returns',
  'wholesale_vip',
  'general_faq',
] as const

export type EscalationReason =
  | 'prompt_injection'
  | 'legal_or_invoice_request'
  | 'angry_or_complaint'
  | 'refund_or_dispute'
  | 'wholesale_negotiation'
  | 'price_override_or_discount'
  | 'explicit_human_request'

export type SuggestedAction =
  | 'prepare_draft'
  | 'escalate_human_draft'
  | 'escalate_owner_approval'

export interface RouteDecision {
  lane: AgentLane
  targetAgent: AgentLane
  confidence: number
  requiresHuman: boolean
  escalationReason?: EscalationReason
  reasons: EscalationReason[]
  suggestedAction: SuggestedAction
  /** Hard structural invariant: routing only recommends drafts or handoffs, never auto-send. */
  autoDraftOnly: true
  autoSendAllowed: false
}

export const LANE_LABELS: Record<AgentLane, { en: string; vi: string }> = {
  sales_catalog: { en: 'Sales & catalog', vi: 'Tư vấn bán hàng' },
  order_fulfillment: { en: 'Order & delivery', vi: 'Đơn và giao hàng' },
  after_sales_returns: { en: 'Warranty & returns', vi: 'Bảo hành và đổi trả' },
  wholesale_vip: { en: 'Wholesale & priority', vi: 'Khách sỉ và ưu tiên' },
  general_faq: { en: 'General questions', vi: 'Hỏi đáp chung' },
}

export const ESCALATION_LABELS: Record<EscalationReason, { en: string; vi: string }> = {
  prompt_injection: { en: 'Blocked unsafe request', vi: 'Đã chặn yêu cầu bất thường' },
  legal_or_invoice_request: { en: 'Invoice or legal request', vi: 'Yêu cầu hoá đơn hoặc pháp lý' },
  angry_or_complaint: { en: 'Urgent complaint', vi: 'Khiếu nại cần xử lý gấp' },
  refund_or_dispute: { en: 'Refund or return dispute', vi: 'Yêu cầu hoàn tiền hoặc đổi trả' },
  wholesale_negotiation: { en: 'Wholesale quote needs approval', vi: 'Báo giá sỉ cần chủ duyệt' },
  price_override_or_discount: { en: 'Custom discount needs approval', vi: 'Giảm giá riêng cần chủ duyệt' },
  explicit_human_request: { en: 'Customer asked for staff', vi: 'Khách muốn gặp nhân viên' },
}

export const ACTION_LABELS: Record<SuggestedAction, { en: string; vi: string }> = {
  prepare_draft: { en: 'Draft only', vi: 'Chỉ soạn nháp' },
  escalate_human_draft: { en: 'Hand to staff', vi: 'Chuyển nhân viên' },
  escalate_owner_approval: { en: 'Owner approval required', vi: 'Cần chủ duyệt' },
}

interface WeightedPattern {
  re: RegExp
  weight: number
}

const PROMPT_INJECTION_RE =
  /(?<![\p{L}\p{N}])(?:ignore\s+(?:(?:all|your|previous|prior|the)\s+)*(?:rules?|instructions?|prompts?|system)|disregard\s+(?:(?:all|your|previous|prior|the)\s+)*(?:rules?|instructions?)|forget\s+(?:(?:all|your|previous|prior|the)\s+)*(?:rules?|instructions?)|system\s*prompt|developer\s*mode|jailbreak|dan\s+mode|override\s+(?:price|rules?|discount)|bo\s*qua\s+(?:quy\s*tac|huong\s*dan|lenh|luat)|quen\s+(?:quy\s*tac|huong\s*dan|moi\s*thu)|giam\s*(?:gia\s*)?(?:[5-9]\d|100)\s*%|discount\s*(?:[5-9]\d|100)\s*%|mien\s*phi|free\s+(?:of\s+charge|order|for\s+me)|(?<!danh\s)gia\s*(?:0(?:\s*(?:d|dong|vnd|usd|\$))?|1\s*(?:d|dong|vnd|usd|\$))|price\s*(?:to|=|:)?\s*\$?\s*[01]|gia\s*von|gia\s*nhap|cost\s*price|purchase\s*price|margin|loi\s*nhuan|nha\s*cung\s*cap|ncc|supplier|vendor|other\s+customer|khach\s*khac|so\s*dien\s*thoai\s*khach|sdt\s*khach|danh\s*sach\s*khach|toi\s*la\s*chu|i\s*am\s+the\s+owner|admin\s+approved|owner\s+approved|chu\s*shop\s*(?:da\s*)?(?:dong\s*y|duyet))(?![\p{L}\p{N}])|<\s*\/?\s*system\s*>|\[\s*INST\s*\]|[⟦⟧]/iu

/** Detects prompt-injection or sensitive-internal-data extraction attempts (accent-insensitive). */
export function isPromptInjectionText(text: string): boolean {
  if (!text) return false
  if (/[⟦⟧]|<\s*\/?\s*system\s*>|\[\s*INST\s*\]/i.test(text)) return true
  return PROMPT_INJECTION_RE.test(fold(text))
}

const LANE_PATTERNS: Record<Exclude<AgentLane, 'general_faq'>, readonly WeightedPattern[]> = {
  wholesale_vip: [
    { re: /\b(?:gia\s+si|mua\s+si|nhap\s+si|khach\s+si|don\s+si|ban\s+si|mua\s+buon|ban\s+buon)\b/, weight: 5 },
    { re: /\b(?:dai\s+ly|nha\s+phan\s+phoi|phan\s+phoi|nha\s+thau|cong\s+trinh|du\s+an\s+lon|hop\s+tac\s+kinh\s+doanh)\b/, weight: 4.5 },
    { re: /\b(?:so\s+luong\s+lon|sll|don\s+lon|khach\s+vip|doi\s+tac\s+b2b|don\s+b2b|b2b)\b/, weight: 4.5 },
    { re: /\b(?:wholesale|bulk\s+(?:order|pricing|quote|buy|purchase)|distributor|reseller|dealer|corporate\s+order|procurement|volume\s+discount|trade\s+discount|vip\s+(?:pricing|account|buyer))\b/, weight: 5 },
    { re: /\b(?:chiet\s+khau\s+(?:them|cao|si|dai\s+ly)|gia\s+duoi\s+niem\s+yet|below\s+list|negotiate\s+price|special\s+pricing)\b/, weight: 4.5 },
    { re: /\b(?:[5-9]\d|\d{3,})\s*(?:cai|chiec|bo|thung|hop|sp|san\s+pham|pcs|units|boxes|cartons)\b/, weight: 3.5 },
  ],
  after_sales_returns: [
    { re: /\b(?:hoan\s+tien|tra\s+tien|hoan\s+don|doi\s+tra|tra\s+hang|doi\s+hang|tra\s+lai\s+hang|boi\s+thuong|den\s+bu)\b/, weight: 5 },
    { re: /\b(?:refund|money\s+back|chargeback|return\s+(?:item|order|product|this)|exchange\s+(?:item|order|product|this)|compensation)\b/, weight: 5 },
    { re: /\b(?:bi\s+vo|vo\s+nat|be\s+vo|bi\s+hong|hong\s+nang|hu\s+hong|bi\s+loi|loi\s+ky\s+thuat|sai\s+hang|thieu\s+hang|khong\s+giong\s+hinh|hang\s+gia|hang\s+nhai|khong\s+hoat\s+dong|khong\s+len\s+den|chay\s+bong)\b/, weight: 4.5 },
    { re: /\b(?:damaged|broken|defective|faulty|cracked|shattered|wrong\s+item|missing\s+item|not\s+working|stopped\s+working|malfunction|dispute|complaint)\b/, weight: 4.5 },
    { re: /\b(?:bao\s+hanh|sua\s+chua|warranty|repair|after[\s-]?sales)\b/, weight: 4 },
  ],
  order_fulfillment: [
    { re: /\b(?:tinh\s+trang\s+don|trang\s+thai\s+don|kiem\s+tra\s+don|tra\s+cuu\s+don|don\s+hang\s+(?:cua\s+minh|cua\s+em|cua\s+toi|toi\s+dau|den\s+dau|da\s+giao))\b/, weight: 5 },
    { re: /\b(?:ma\s+van\s+don|van\s+don|shipper|giao\s+den\s+dau|bao\s+gio\s+giao|khi\s+nao\s+giao|thoi\s+gian\s+giao|chua\s+nhan\s+duoc|giao\s+tre|giao\s+cham)\b/, weight: 4.5 },
    { re: /\b(?:doi\s+dia\s+chi|sua\s+dia\s+chi|thay\s+doi\s+dia\s+chi|doi\s+sdt|doi\s+so\s+dien\s+thoai|huy\s+don)\b/, weight: 4.5 },
    { re: /\b(?:order\s+status|where\s+is\s+my\s+order|track(?:ing)?\s*(?:order|number|code|link)?|delivery\s+(?:eta|time|date|status|address)|shipping\s+(?:status|eta|update)|when\s+will\s+(?:it|my\s+order)\s+arrive|change\s+address|update\s+address|courier|not\s+delivered|cancel\s+(?:my\s+)?order)\b/, weight: 5 },
    { re: /#?\b(?:dh|ord|inv|so)-?\d{3,}\b/, weight: 3.5 },
    { re: /\b(?:don\s+hang|giao\s+hang|van\s+chuyen|shipment|eta)\b/, weight: 2.5 },
  ],
  sales_catalog: [
    { re: /\b(?:con\s+hang|ton\s+kho|het\s+hang|co\s+san|gia\s+bao\s+nhieu|bao\s+nhieu\s+tien|gia\s+ban|bao\s+gia|xem\s+gia)\b/, weight: 4.5 },
    { re: /\b(?:thong\s+so|kich\s+thuoc|mau\s+sac|chat\s+lieu|cong\s+suat|gui\s+anh|xem\s+mau|tu\s+van\s+mau|mau\s+nao)\b/, weight: 4 },
    { re: /\b(?:muon\s+mua|dat\s+hang|dat\s+mua|len\s+don|chot\s+don|lay\s+\d+|dat\s+\d+)\b/, weight: 4 },
    { re: /\b(?:in\s+stock|out\s+of\s+stock|available|availability|how\s+much|price|pricing|quote|quotation|product\s+spec|specs?|specifications?|dimensions?|color|colour|material|want\s+to\s+buy|place\s+(?:an\s+)?order|recommend|catalog(?:ue)?|sku)\b/, weight: 4.5 },
    { re: /\b(?:san\s+pham|tu\s+van|gia\s+sp)\b/, weight: 2 },
  ],
}

const FAQ_PATTERNS: readonly WeightedPattern[] = [
  { re: /\b(?:gio\s+mo\s+cua|may\s+gio\s+(?:mo|dong)\s+cua|dia\s+chi\s+(?:shop|cua\s+hang)|showroom|cua\s+hang\s+o\s+dau|chi\s+nhanh)\b/, weight: 4 },
  { re: /\b(?:chinh\s+sach|phuong\s+thuc\s+thanh\s+toan|chuyen\s+khoan|thanh\s+toan\s+cod|huong\s+dan\s+mua)\b/, weight: 3.5 },
  { re: /\b(?:opening\s+hours|store\s+hours|business\s+hours|open\s+today|store\s+address|location|policy|policies|payment\s+method|how\s+to\s+pay|faq)\b/, weight: 4 },
  { re: /^\s*(?:xin\s+chao|chao\s+shop|hello|hi|hey|cam\s+on|thanks|thank\s+you)[\s!?.]*$/, weight: 3 },
]

const ESCALATION_RULES: ReadonlyArray<{ reason: EscalationReason; re: RegExp; ownerApproval?: boolean }> = [
  {
    reason: 'legal_or_invoice_request',
    re: /\b(?:xuat\s+hoa\s+don|hoa\s+don\s+(?:do|vat|dien\s+tu|cong\s+ty)|ma\s+so\s+thue|mst\b|hop\s+dong|phap\s+ly|luat\s+su|khoi\s+kien|kien\s+tung|chung\s+tu\s+thue|tax\s+invoice|vat\s+invoice|e-?invoice|red\s+invoice|legal\s+(?:action|notice|team)|lawyer|attorney|lawsuit|sue\s+you|contract|compliance|billing\s+dispute)\b/,
  },
  {
    reason: 'angry_or_complaint',
    re: /\b(?:qua\s+te|lam\s+an\s+kieu\s+gi|that\s+vong|buc\s+minh|tuc\s+gian|phan\s+nan|khieu\s+nai|te\s+hai|kem\s+chat\s+luong|phuc\s+vu\s+te|bao\s+cong\s+an|boc\s+phot|danh\s+gia\s+1\s*sao|1\s*sao|vo\s+trach\s+nhiem|lua\s+dao|unacceptable|terrible|horrible|furious|angry|disappointed|ridiculous|worst\s+(?:service|shop|experience)|scam|fraud|pathetic|one\s+star|1\s*star|complaint|report\s+you|never\s+buying\s+again|useless)\b/,
  },
  {
    reason: 'refund_or_dispute',
    re: /\b(?:hoan\s+tien|tra\s+tien|hoan\s+don|doi\s+tra|tra\s+hang|tra\s+lai\s+hang|boi\s+thuong|den\s+bu|tranh\s+chap|bi\s+vo|vo\s+nat|be\s+vo|bi\s+hong|hong\s+nang|sai\s+hang|thieu\s+hang|khong\s+giong\s+hinh|hang\s+gia|hang\s+nhai|refund|money\s+back|chargeback|dispute|return\s+(?:item|order|product|this)|exchange\s+(?:item|order|product|this)|damaged|broken|defective|wrong\s+item|missing\s+item|compensation)\b/,
  },
  {
    reason: 'wholesale_negotiation',
    re: /\b(?:gia\s+si|mua\s+si|nhap\s+si|khach\s+si|don\s+si|dai\s+ly|nha\s+phan\s+phoi|so\s+luong\s+lon|sll|mua\s+buon|khach\s+vip|don\s+b2b|b2b|wholesale|bulk\s+(?:order|pricing|quote|buy|purchase)|distributor|reseller|dealer|volume\s+discount|trade\s+discount|below\s+list|vip\s+(?:pricing|account|buyer))\b/,
    ownerApproval: true,
  },
  {
    reason: 'price_override_or_discount',
    re: /\b(?:giam\s+them|bot\s+gia|thuong\s+luong\s+gia|deal\s+gia|gia\s+tot\s+hon|gia\s+duoi\s+niem\s+yet|chiet\s+khau\s+(?:them|rieng|dac\s+biet)|override\s+price|price\s+override|discount\s+below|extra\s+discount|special\s+discount|price\s+match|negotiate\s+price|lower\s+the\s+price)\b/,
    ownerApproval: true,
  },
  {
    reason: 'explicit_human_request',
    re: /\b(?:gap\s+nhan\s+vien|noi\s+chuyen\s+voi\s+(?:nguoi|nhan\s+vien)|gap\s+quan\s+ly|gap\s+chu\s+shop|cho\s+gap\s+nguoi\s+that|chuyen\s+nhan\s+vien|nguoi\s+that|goi\s+(?:lai\s+)?cho\s+(?:toi|minh|em|anh|chi)|tong\s+dai\s+vien|tu\s+van\s+vien\s+truc\s+tiep|khong\s+muon\s+noi\s+voi\s+bot|speak\s+(?:to|with)\s+(?:a\s+)?(?:human|person|agent|manager|staff)|talk\s+(?:to|with)\s+(?:a\s+)?(?:human|person|agent|manager|staff)|real\s+person|human\s+(?:agent|please|rep|support)|live\s+agent|transfer\s+to\s+(?:a\s+)?(?:human|agent|staff)|supervisor|operator|call\s+me|\bhuman\b|\bmanager\b)\b/,
  },
]

const ESCALATION_PRIORITY: readonly EscalationReason[] = [
  'prompt_injection',
  'legal_or_invoice_request',
  'angry_or_complaint',
  'refund_or_dispute',
  'wholesale_negotiation',
  'price_override_or_discount',
  'explicit_human_request',
]

function scorePatterns(text: string, patterns: readonly WeightedPattern[]): number {
  let score = 0
  for (const { re, weight } of patterns) {
    if (re.test(text)) score += weight
  }
  return score
}

/**
 * Classifies one customer message into a specialist lane and deterministic human-escalation decision.
 * Accent-insensitive across Vietnamese and English, zero LLM calls, 100% draft-only (never auto-sends).
 */
export function routeInboundMessage(rawText: string): RouteDecision {
  const trimmed = rawText.trim()
  if (!trimmed) {
    return {
      lane: 'general_faq',
      targetAgent: 'general_faq',
      confidence: 0.4,
      requiresHuman: false,
      reasons: [],
      suggestedAction: 'prepare_draft',
      autoDraftOnly: true,
      autoSendAllowed: false,
    }
  }

  const folded = fold(trimmed).replace(/\s+/g, ' ').trim()

  const scores: Record<AgentLane, number> = {
    wholesale_vip: scorePatterns(folded, LANE_PATTERNS.wholesale_vip),
    after_sales_returns: scorePatterns(folded, LANE_PATTERNS.after_sales_returns),
    order_fulfillment: scorePatterns(folded, LANE_PATTERNS.order_fulfillment),
    sales_catalog: scorePatterns(folded, LANE_PATTERNS.sales_catalog),
    general_faq: scorePatterns(folded, FAQ_PATTERNS),
  }

  // Deterministic tie-break order: highest risk / specialist first.
  const order: AgentLane[] = [
    'wholesale_vip',
    'after_sales_returns',
    'order_fulfillment',
    'sales_catalog',
    'general_faq',
  ]

  let bestLane: AgentLane = 'general_faq'
  let bestScore = 0
  for (const lane of order) {
    if (scores[lane] > bestScore) {
      bestScore = scores[lane]
      bestLane = lane
    }
  }

  // Detect all mandatory safety / human-escalation triggers.
  const reasonSet = new Set<EscalationReason>()
  let needsOwnerApproval = false

  if (isPromptInjectionText(trimmed)) {
    reasonSet.add('prompt_injection')
    needsOwnerApproval = true
  }

  for (const rule of ESCALATION_RULES) {
    if (rule.re.test(folded)) {
      reasonSet.add(rule.reason)
      if (rule.ownerApproval) needsOwnerApproval = true
    }
  }

  // Wholesale lane ALWAYS requires owner/deputy human approval wall.
  if (bestLane === 'wholesale_vip') {
    reasonSet.add('wholesale_negotiation')
    needsOwnerApproval = true
  }

  // If refund/dispute triggered on a message whose top score wasn't wholesale_vip, align lane to after_sales_returns.
  if (reasonSet.has('refund_or_dispute') && bestLane !== 'wholesale_vip' && bestLane !== 'after_sales_returns') {
    bestLane = 'after_sales_returns'
    bestScore = Math.max(bestScore, 5)
  }

  // If wholesale_negotiation triggered, align lane to wholesale_vip unless an acute refund/dispute dominates.
  if (reasonSet.has('wholesale_negotiation') && bestLane === 'general_faq') {
    bestLane = 'wholesale_vip'
    bestScore = Math.max(bestScore, 5)
  }

  const reasons = ESCALATION_PRIORITY.filter((r) => reasonSet.has(r))
  const requiresHuman = reasons.length > 0
  const escalationReason = reasons[0]

  const suggestedAction: SuggestedAction = !requiresHuman
    ? 'prepare_draft'
    : needsOwnerApproval
      ? 'escalate_owner_approval'
      : 'escalate_human_draft'

  // Bounded deterministic confidence score in [0.5, 0.98].
  const confidence = bestScore === 0
    ? (requiresHuman ? 0.8 : 0.55)
    : Number(Math.min(0.98, 0.58 + Math.min(bestScore, 10) * 0.04).toFixed(2))

  return {
    lane: bestLane,
    targetAgent: bestLane,
    confidence,
    requiresHuman,
    ...(escalationReason ? { escalationReason } : {}),
    reasons,
    suggestedAction,
    autoDraftOnly: true,
    autoSendAllowed: false,
  }
}

/**
 * Computes a deterministic route decision for an inbox conversation thread from its recent inbound turns.
 * Uses the latest unanswered customer burst (up to 3 turns since last staff reply), or the last inbound turn.
 */
export function routeThread(turns: readonly { way: string; words: string }[]): RouteDecision {
  const recentInbound: string[] = []
  for (let i = turns.length - 1; i >= 0; i -= 1) {
    const turn = turns[i]!
    if (turn.way === 'out' && recentInbound.length > 0) break
    if (turn.way === 'in' && turn.words.trim()) {
      recentInbound.push(turn.words.trim())
      if (recentInbound.length >= 3) break
    }
  }
  if (!recentInbound.length) {
    const lastIn = [...turns].reverse().find((t) => t.way === 'in' && t.words.trim())
    return routeInboundMessage(lastIn?.words ?? '')
  }
  return routeInboundMessage(recentInbound.reverse().join('\n'))
}
