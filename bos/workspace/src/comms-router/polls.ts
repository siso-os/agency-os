// Pure 1-tap morning approval poll state machine: single-use HMAC-SHA256 signed
// callback tokens with expiry, double-tap idempotency (never double-executes effects),
// strict owner + isolatedHouseId authorization, and EN/VI rendering for In-App,
// Zalo OA quick-reply buttons, and local WhatsApp numeric reply codes (1/2/3).

import {
  CommsRouterError,
  DEFAULT_POLL_TTL_MS,
  assertClockMs,
  assertHouseId,
  assertNonEmptyString,
  assertSecret,
  hmacSha256Hex,
  sha256Hex,
  timingSafeHexEqual,
  type CommsChannel,
  type CommsLocale,
  type SenderRole,
} from './model.ts'
import {
  buildWhatsAppLocalReplyEnvelope,
  type WhatsAppLocalReplyEnvelope,
} from './whatsapp-local.ts'
import { buildZaloOaEnvelope, type ZaloOaOutboundEnvelope } from './zalo-oa.ts'

export type PollCategory =
  | 'approve_po'
  | 'confirm_discount'
  | 'pause_campaign'
  | 'acknowledge_variance'
  | 'custom'

export type PollStatus = 'open' | 'decided' | 'expired'

export interface PollOption {
  readonly optionId: string
  readonly replyCode: string
  readonly labelEn: string
  readonly labelVi: string
  readonly effectKey: string
}

export interface PollDecisionRecord {
  readonly pollId: string
  readonly isolatedHouseId: string
  readonly ownerId: string
  readonly optionId: string
  readonly effectKey: string
  readonly channel: CommsChannel
  readonly decidedAtMs: number
  readonly tokenNonce: string
}

export interface MorningApprovalPoll {
  readonly pollId: string
  readonly isolatedHouseId: string
  readonly ownerId: string
  readonly category: PollCategory
  readonly titleEn: string
  readonly titleVi: string
  readonly summaryEn: string
  readonly summaryVi: string
  readonly options: readonly PollOption[]
  readonly createdAtMs: number
  readonly expiresAtMs: number
  readonly status: PollStatus
  readonly decision: PollDecisionRecord | null
}

export interface PollStoreState {
  readonly polls: Readonly<Record<string, MorningApprovalPoll>>
}

export interface CreateMorningPollInput {
  readonly pollId: string
  readonly isolatedHouseId: string
  readonly ownerId: string
  readonly category: PollCategory
  readonly titleEn: string
  readonly titleVi: string
  readonly summaryEn: string
  readonly summaryVi: string
  readonly options: readonly PollOption[]
  readonly createdAtMs: number
  readonly ttlMs?: number
  readonly secret: string
}

export interface CreateMorningPollResult {
  readonly state: PollStoreState
  readonly poll: MorningApprovalPoll
  /** Map of `optionId` -> signed single-use HMAC-SHA256 callback token. */
  readonly optionTokens: Readonly<Record<string, string>>
}

export interface PollCallbackClaims {
  readonly pollId: string
  readonly optionId: string
  readonly isolatedHouseId: string
  readonly ownerId: string
  readonly expiresAtMs: number
  readonly nonce: string
}

export type PollTokenVerificationResult =
  | {
      readonly ok: true
      readonly claims: PollCallbackClaims
    }
  | {
      readonly ok: false
      readonly code:
        | 'POLL_TOKEN_MALFORMED'
        | 'POLL_TOKEN_INVALID'
        | 'POLL_TOKEN_EXPIRED'
        | 'POLL_HOUSE_MISMATCH'
        | 'POLL_OWNER_MISMATCH'
      readonly reason: string
    }

export interface SubmitSignedPollTapInput {
  readonly secret: string
  readonly token: string
  readonly isolatedHouseId: string
  readonly actorId: string
  readonly actorRole: SenderRole
  readonly channel: CommsChannel
  readonly nowMs: number
}

export interface SubmitWhatsAppPollReplyInput {
  readonly pollId: string
  readonly replyCode: string
  readonly isolatedHouseId: string
  readonly actorId: string
  readonly actorRole: SenderRole
  readonly nowMs: number
}

export type PollTapResult =
  | {
      readonly ok: true
      readonly status: 'executed' | 'already_decided'
      readonly shouldExecuteEffect: boolean
      readonly effectKey: string
      readonly decision: PollDecisionRecord
      readonly poll: MorningApprovalPoll
      readonly state: PollStoreState
    }
  | {
      readonly ok: false
      readonly code:
        | 'POLL_NOT_FOUND'
        | 'POLL_OPTION_INVALID'
        | 'POLL_TOKEN_MALFORMED'
        | 'POLL_TOKEN_INVALID'
        | 'POLL_TOKEN_EXPIRED'
        | 'POLL_OWNER_MISMATCH'
        | 'POLL_HOUSE_MISMATCH'
        | 'POLL_EXPIRED'
      readonly reason: string
      readonly state: PollStoreState
    }

export interface InAppPollCardButton {
  readonly optionId: string
  readonly replyCode: string
  readonly label: string
  readonly callbackToken: string
}

export interface InAppPollCard {
  readonly pollId: string
  readonly isolatedHouseId: string
  readonly category: PollCategory
  readonly locale: CommsLocale
  readonly title: string
  readonly summary: string
  readonly status: PollStatus
  readonly expiresAtMs: number
  readonly buttons: readonly InAppPollCardButton[]
}

const TOKEN_PREFIX = 'v1'
const BASE64URL_RE = /^[A-Za-z0-9_-]+$/
const HEX_64_RE = /^[0-9a-f]{64}$/i
const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

function encodeBase64Url(text: string): string {
  const bytes = textEncoder.encode(text)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]!)
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '')
}

function decodeBase64Url(encoded: string): string | null {
  if (!BASE64URL_RE.test(encoded)) return null
  const padded = encoded.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (encoded.length % 4)) % 4)
  try {
    const binary = atob(padded)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i)
    }
    return textDecoder.decode(bytes)
  } catch {
    return null
  }
}

export function emptyPollStoreState(): PollStoreState {
  return { polls: {} }
}

/** Signs a single-use 1-tap approval callback token (`v1.<b64url>.<64-hex HMAC-SHA256>`). */
export function signPollCallbackToken(secret: string, claims: PollCallbackClaims): string {
  const validSecret = assertSecret(secret, 'pollSigningSecret')
  const payload = JSON.stringify({
    p: assertNonEmptyString(claims.pollId, 'pollId'),
    o: assertNonEmptyString(claims.optionId, 'optionId'),
    h: assertHouseId(claims.isolatedHouseId),
    u: assertNonEmptyString(claims.ownerId, 'ownerId'),
    e: claims.expiresAtMs,
    n: assertNonEmptyString(claims.nonce, 'nonce'),
  })
  assertClockMs(claims.expiresAtMs, 'expiresAtMs')
  const encoded = encodeBase64Url(payload)
  const body = `${TOKEN_PREFIX}.${encoded}`
  const sig = hmacSha256Hex(validSecret, body)
  return `${body}.${sig}`
}

/** Verifies a signed 1-tap poll callback token in constant time with house, owner, and expiry guards. */
export function verifyPollCallbackToken(input: {
  readonly secret: string
  readonly token: string
  readonly expectedHouseId: string
  readonly expectedOwnerId: string
  readonly nowMs: number
}): PollTokenVerificationResult {
  const secret = assertSecret(input.secret, 'pollSigningSecret')
  const expectedHouseId = assertHouseId(input.expectedHouseId, 'expectedHouseId')
  const expectedOwnerId = assertNonEmptyString(input.expectedOwnerId, 'expectedOwnerId')
  assertClockMs(input.nowMs, 'nowMs')

  if (typeof input.token !== 'string' || input.token.trim().length === 0) {
    return { ok: false, code: 'POLL_TOKEN_MALFORMED', reason: 'Callback token is empty.' }
  }
  const parts = input.token.trim().split('.')
  if (parts.length !== 3) {
    return { ok: false, code: 'POLL_TOKEN_MALFORMED', reason: 'Callback token must have 3 dot-separated segments.' }
  }
  const [prefix, encoded, providedSig] = parts as [string, string, string]
  if (prefix !== TOKEN_PREFIX || !BASE64URL_RE.test(encoded) || !HEX_64_RE.test(providedSig)) {
    return { ok: false, code: 'POLL_TOKEN_MALFORMED', reason: 'Callback token structure or hex signature is malformed.' }
  }

  const expectedSig = hmacSha256Hex(secret, `${prefix}.${encoded}`)
  if (!timingSafeHexEqual(providedSig, expectedSig)) {
    return { ok: false, code: 'POLL_TOKEN_INVALID', reason: 'Callback token HMAC-SHA256 signature is invalid.' }
  }

  const decoded = decodeBase64Url(encoded)
  if (!decoded) {
    return { ok: false, code: 'POLL_TOKEN_MALFORMED', reason: 'Callback token payload could not be decoded.' }
  }

  let raw: unknown
  try {
    raw = JSON.parse(decoded)
  } catch {
    return { ok: false, code: 'POLL_TOKEN_MALFORMED', reason: 'Callback token payload is not valid JSON.' }
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
    return { ok: false, code: 'POLL_TOKEN_MALFORMED', reason: 'Callback token payload must be an object.' }
  }

  const rec = raw as Record<string, unknown>
  if (
    typeof rec.p !== 'string' ||
    typeof rec.o !== 'string' ||
    typeof rec.h !== 'string' ||
    typeof rec.u !== 'string' ||
    typeof rec.n !== 'string' ||
    typeof rec.e !== 'number' ||
    !Number.isSafeInteger(rec.e) ||
    rec.e < 0
  ) {
    return { ok: false, code: 'POLL_TOKEN_MALFORMED', reason: 'Callback token claims are incomplete.' }
  }

  if (rec.h !== expectedHouseId) {
    return { ok: false, code: 'POLL_HOUSE_MISMATCH', reason: 'Callback token house does not match target house.' }
  }
  if (rec.u !== expectedOwnerId) {
    return { ok: false, code: 'POLL_OWNER_MISMATCH', reason: 'Callback token owner does not match acting owner.' }
  }
  if (input.nowMs > rec.e) {
    return { ok: false, code: 'POLL_TOKEN_EXPIRED', reason: 'Callback token has expired.' }
  }

  return {
    ok: true,
    claims: {
      pollId: rec.p,
      optionId: rec.o,
      isolatedHouseId: rec.h,
      ownerId: rec.u,
      expiresAtMs: rec.e,
      nonce: rec.n,
    },
  }
}

/** Creates an owner morning approval poll and issues deterministic single-use signed callback tokens per option. */
export function createMorningApprovalPoll(
  state: PollStoreState,
  input: CreateMorningPollInput,
): CreateMorningPollResult {
  const pollId = assertNonEmptyString(input.pollId, 'pollId')
  const isolatedHouseId = assertHouseId(input.isolatedHouseId)
  const ownerId = assertNonEmptyString(input.ownerId, 'ownerId')
  const titleEn = assertNonEmptyString(input.titleEn, 'titleEn')
  const titleVi = assertNonEmptyString(input.titleVi, 'titleVi')
  const summaryEn = assertNonEmptyString(input.summaryEn, 'summaryEn')
  const summaryVi = assertNonEmptyString(input.summaryVi, 'summaryVi')
  const secret = assertSecret(input.secret, 'pollSigningSecret')
  assertClockMs(input.createdAtMs, 'createdAtMs')

  const ttlMs = input.ttlMs ?? DEFAULT_POLL_TTL_MS
  if (!Number.isSafeInteger(ttlMs) || ttlMs <= 0) {
    throw new CommsRouterError('INVALID_TTL', 'ttlMs must be a positive safe integer.')
  }

  const key = `${isolatedHouseId}\0${pollId}`
  if (state.polls[key]) {
    throw new CommsRouterError('POLL_ALREADY_EXISTS', `Poll ${pollId} already exists in house ${isolatedHouseId}.`)
  }

  if (!Array.isArray(input.options) || input.options.length < 2 || input.options.length > 5) {
    throw new CommsRouterError('INVALID_INPUT', 'Morning approval poll must define between 2 and 5 options.')
  }

  const seenOptionIds = new Set<string>()
  const seenReplyCodes = new Set<string>()
  const options: PollOption[] = input.options.map((opt, idx) => {
    const optionId = assertNonEmptyString(opt.optionId, `options[${idx}].optionId`)
    const replyCode = assertNonEmptyString(opt.replyCode, `options[${idx}].replyCode`)
    const labelEn = assertNonEmptyString(opt.labelEn, `options[${idx}].labelEn`)
    const labelVi = assertNonEmptyString(opt.labelVi, `options[${idx}].labelVi`)
    const effectKey = assertNonEmptyString(opt.effectKey, `options[${idx}].effectKey`)
    if (seenOptionIds.has(optionId)) {
      throw new CommsRouterError('INVALID_INPUT', `Duplicate poll optionId: ${optionId}.`)
    }
    if (seenReplyCodes.has(replyCode)) {
      throw new CommsRouterError('INVALID_INPUT', `Duplicate poll replyCode: ${replyCode}.`)
    }
    seenOptionIds.add(optionId)
    seenReplyCodes.add(replyCode)
    return { optionId, replyCode, labelEn, labelVi, effectKey }
  })

  const expiresAtMs = input.createdAtMs + ttlMs
  const poll: MorningApprovalPoll = {
    pollId,
    isolatedHouseId,
    ownerId,
    category: input.category,
    titleEn,
    titleVi,
    summaryEn,
    summaryVi,
    options,
    createdAtMs: input.createdAtMs,
    expiresAtMs,
    status: 'open',
    decision: null,
  }

  const optionTokens: Record<string, string> = {}
  for (const opt of options) {
    const nonce = sha256Hex(`${isolatedHouseId}\0${pollId}\0${opt.optionId}\0${input.createdAtMs}`).slice(0, 12)
    optionTokens[opt.optionId] = signPollCallbackToken(secret, {
      pollId,
      optionId: opt.optionId,
      isolatedHouseId,
      ownerId,
      expiresAtMs,
      nonce,
    })
  }

  return {
    state: {
      polls: {
        ...state.polls,
        [key]: poll,
      },
    },
    poll,
    optionTokens,
  }
}

function recordPollDecision(
  state: PollStoreState,
  poll: MorningApprovalPoll,
  option: PollOption,
  channel: CommsChannel,
  nowMs: number,
  tokenNonce: string,
): PollTapResult {
  // Double-tap idempotency: once decided, return the existing decision without re-executing effects.
  if (poll.status === 'decided' && poll.decision) {
    return {
      ok: true,
      status: 'already_decided',
      shouldExecuteEffect: false,
      effectKey: poll.decision.effectKey,
      decision: poll.decision,
      poll,
      state,
    }
  }

  if (nowMs > poll.expiresAtMs) {
    const expiredPoll: MorningApprovalPoll = { ...poll, status: 'expired' }
    const key = `${poll.isolatedHouseId}\0${poll.pollId}`
    return {
      ok: false,
      code: 'POLL_EXPIRED',
      reason: 'Morning approval poll has expired.',
      state: {
        polls: {
          ...state.polls,
          [key]: expiredPoll,
        },
      },
    }
  }

  const decision: PollDecisionRecord = {
    pollId: poll.pollId,
    isolatedHouseId: poll.isolatedHouseId,
    ownerId: poll.ownerId,
    optionId: option.optionId,
    effectKey: option.effectKey,
    channel,
    decidedAtMs: nowMs,
    tokenNonce,
  }
  const decidedPoll: MorningApprovalPoll = {
    ...poll,
    status: 'decided',
    decision,
  }
  const key = `${poll.isolatedHouseId}\0${poll.pollId}`

  return {
    ok: true,
    status: 'executed',
    shouldExecuteEffect: true,
    effectKey: option.effectKey,
    decision,
    poll: decidedPoll,
    state: {
      polls: {
        ...state.polls,
        [key]: decidedPoll,
      },
    },
  }
}

/**
 * Processes a 1-tap signed callback token (In-App button or Zalo OA quick-reply).
 * Refuses forged, expired, cross-house, or non-owner clicks fail-closed, and handles
 * double-taps idempotently without re-executing side effects.
 */
export function submitSignedPollTap(state: PollStoreState, input: SubmitSignedPollTapInput): PollTapResult {
  const houseId = assertHouseId(input.isolatedHouseId)
  const actorId = assertNonEmptyString(input.actorId, 'actorId')
  assertClockMs(input.nowMs, 'nowMs')

  if (input.actorRole !== 'owner') {
    return {
      ok: false,
      code: 'POLL_OWNER_MISMATCH',
      reason: 'Only the house owner may execute morning approval polls.',
      state,
    }
  }

  const verified = verifyPollCallbackToken({
    secret: input.secret,
    token: input.token,
    expectedHouseId: houseId,
    expectedOwnerId: actorId,
    nowMs: input.nowMs,
  })
  if (!verified.ok) {
    return { ...verified, state }
  }

  const { claims } = verified
  const key = `${houseId}\0${claims.pollId}`
  const poll = state.polls[key]
  if (!poll) {
    return {
      ok: false,
      code: 'POLL_NOT_FOUND',
      reason: `Poll ${claims.pollId} was not found in house ${houseId}.`,
      state,
    }
  }
  if (poll.ownerId !== actorId) {
    return {
      ok: false,
      code: 'POLL_OWNER_MISMATCH',
      reason: 'Acting user is not the designated owner for this poll.',
      state,
    }
  }

  const option = poll.options.find((opt) => opt.optionId === claims.optionId)
  if (!option) {
    return {
      ok: false,
      code: 'POLL_OPTION_INVALID',
      reason: `Option ${claims.optionId} does not exist on poll ${poll.pollId}.`,
      state,
    }
  }

  return recordPollDecision(state, poll, option, input.channel, input.nowMs, claims.nonce)
}

/**
 * Processes a local WhatsApp numeric reply code (`1`/`2`/`3`) against a house-pinned
 * morning approval poll with strict owner verification and double-tap idempotency.
 */
export function submitWhatsAppPollReplyCode(
  state: PollStoreState,
  input: SubmitWhatsAppPollReplyInput,
): PollTapResult {
  const houseId = assertHouseId(input.isolatedHouseId)
  const pollId = assertNonEmptyString(input.pollId, 'pollId')
  const actorId = assertNonEmptyString(input.actorId, 'actorId')
  const replyCode = assertNonEmptyString(input.replyCode, 'replyCode')
  assertClockMs(input.nowMs, 'nowMs')

  if (input.actorRole !== 'owner') {
    return {
      ok: false,
      code: 'POLL_OWNER_MISMATCH',
      reason: 'Only the house owner may reply to morning approval polls.',
      state,
    }
  }

  const key = `${houseId}\0${pollId}`
  const poll = state.polls[key]
  if (!poll) {
    return {
      ok: false,
      code: 'POLL_NOT_FOUND',
      reason: `Poll ${pollId} was not found in house ${houseId}.`,
      state,
    }
  }
  if (poll.isolatedHouseId !== houseId) {
    return {
      ok: false,
      code: 'POLL_HOUSE_MISMATCH',
      reason: 'Poll house does not match acting house.',
      state,
    }
  }
  if (poll.ownerId !== actorId) {
    return {
      ok: false,
      code: 'POLL_OWNER_MISMATCH',
      reason: 'Acting user is not the designated owner for this poll.',
      state,
    }
  }

  const option = poll.options.find((opt) => opt.replyCode === replyCode)
  if (!option) {
    return {
      ok: false,
      code: 'POLL_OPTION_INVALID',
      reason: `Reply code ${replyCode} is not valid for poll ${pollId}.`,
      state,
    }
  }

  const nonce = sha256Hex(`wa\0${houseId}\0${pollId}\0${option.optionId}\0${poll.createdAtMs}`).slice(0, 12)
  return recordPollDecision(state, poll, option, 'whatsapp_local', input.nowMs, nonce)
}

/** Renders a morning approval poll card in EN or VI for the In-App Assistant. */
export function renderPollForInApp(
  poll: MorningApprovalPoll,
  optionTokens: Readonly<Record<string, string>>,
  locale: CommsLocale,
): InAppPollCard {
  const isVi = locale === 'vi'
  return {
    pollId: poll.pollId,
    isolatedHouseId: poll.isolatedHouseId,
    category: poll.category,
    locale,
    title: isVi ? poll.titleVi : poll.titleEn,
    summary: isVi ? poll.summaryVi : poll.summaryEn,
    status: poll.status,
    expiresAtMs: poll.expiresAtMs,
    buttons: poll.options.map((opt) => {
      const token = optionTokens[opt.optionId]
      if (!token) {
        throw new CommsRouterError('INVALID_INPUT', `Missing callback token for option ${opt.optionId}.`)
      }
      return {
        optionId: opt.optionId,
        replyCode: opt.replyCode,
        label: isVi ? opt.labelVi : opt.labelEn,
        callbackToken: token,
      }
    }),
  }
}

/** Renders a morning approval poll as a Zalo OA outbound message envelope with 1-tap quick-reply buttons (EN/VI). */
export function renderPollForZaloOa(
  poll: MorningApprovalPoll,
  optionTokens: Readonly<Record<string, string>>,
  recipientUserId: string,
  locale: CommsLocale,
): ZaloOaOutboundEnvelope {
  const isVi = locale === 'vi'
  const title = isVi ? poll.titleVi : poll.titleEn
  const summary = isVi ? poll.summaryVi : poll.summaryEn
  const prompt = isVi ? 'Chạm 1 nút để xác nhận:' : 'Tap one option to confirm:'

  return buildZaloOaEnvelope({
    recipientUserId,
    text: `${title}\n${summary}\n${prompt}`,
    quickReplies: poll.options.map((opt) => {
      const token = optionTokens[opt.optionId]
      if (!token) {
        throw new CommsRouterError('INVALID_INPUT', `Missing callback token for option ${opt.optionId}.`)
      }
      return {
        title: isVi ? opt.labelVi : opt.labelEn,
        payload: token,
        type: 'oa.query.hide',
      }
    }),
  })
}

/** Renders a morning approval poll as a local WhatsApp reply-code card (`1`/`2`/`3`) in EN or VI. */
export function renderPollForWhatsApp(
  poll: MorningApprovalPoll,
  recipientId: string,
  locale: CommsLocale,
): WhatsAppLocalReplyEnvelope {
  const isVi = locale === 'vi'
  const title = isVi ? poll.titleVi : poll.titleEn
  const summary = isVi ? poll.summaryVi : poll.summaryEn
  const lines = poll.options.map((opt) => `${opt.replyCode}. ${isVi ? opt.labelVi : opt.labelEn}`)
  const codes = poll.options.map((opt) => opt.replyCode)
  const footer = isVi
    ? `Trả lời ${codes.join(' / ')} để xác nhận.`
    : `Reply ${codes.join(' / ')} to confirm.`

  return buildWhatsAppLocalReplyEnvelope({
    recipientId,
    text: [title, summary, ...lines, footer].join('\n'),
    replyCodes: codes,
  })
}
