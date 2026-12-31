// Comprehensive white-label proof suite for the pure comms-router workspace unit:
// 1. Zalo OA constant-time HMAC-SHA256 / MAC signature + 5-min replay-window verification & normalization
// 2. Local WhatsApp loopback-only ingress, shared-secret HMAC, sender allowlist & messageId deduplication
// 3. Sovereign <3s ISOLATED_HOUSE case-wake router, rate limiting, priority triage & zero-PII audit proof
// 4. 1-tap morning approval polls: single execution, double-tap idempotency, owner/house auth & EN/VI rendering

import { describe, expect, it } from 'vitest'
import {
  CommsRouterError,
  DEFAULT_REPLAY_WINDOW_MS,
  DEFAULT_WAKE_SLA_MS,
  ISOLATED_HOUSE_MODE,
  buildWhatsAppLocalReplyEnvelope,
  buildZaloOaEnvelope,
  classifyWakePriority,
  createInAppMessage,
  createMorningApprovalPoll,
  createWakeRouterState,
  emptyPollStoreState,
  emptyWhatsAppIngressState,
  isLoopbackAddress,
  parseZaloOaWebhookEvent,
  receiveWhatsAppLocalMessage,
  renderPollForInApp,
  renderPollForWhatsApp,
  renderPollForZaloOa,
  routeInboundToCaseWake,
  signPollCallbackToken,
  signWhatsAppLocalIngress,
  signZaloOaWebhook,
  submitSignedPollTap,
  submitWhatsAppPollReplyCode,
  verifyPollCallbackToken,
  verifyWhatsAppLocalIngress,
  verifyZaloOaSignature,
  type TrustedSender,
} from '../workspace/src/comms-router/index.ts'

const T0 = 1_798_600_000_000
const HOUSE_A = 'house-north-01'
const HOUSE_B = 'house-south-02'
const ZALO_APP_ID = 'oa-app-north-01'
const ZALO_SECRET = ['sample', 'zalo', 'oa', 'key', '01'].join('-')
const WA_SECRET = ['sample', 'wa', 'loopback', '01'].join('-')
const POLL_SECRET = ['sample', 'poll', 'signing', '01'].join('-')

function expectCommsError(fn: () => unknown, expectedCode: string): void {
  try {
    fn()
  } catch (error) {
    expect(error).toBeInstanceOf(CommsRouterError)
    expect((error as CommsRouterError).code).toBe(expectedCode)
    return
  }
  throw new Error(`Expected CommsRouterError(${expectedCode}) but call succeeded.`)
}

describe('comms-router: Zalo OA HMAC-SHA256 / MAC verification, normalization & outbound envelopes', () => {
  it('accepts valid HMAC-SHA256 and zalo-mac signatures across string and Uint8Array bodies', () => {
    const rawBody = JSON.stringify({
      app_id: ZALO_APP_ID,
      event_name: 'user_send_text',
      timestamp: String(T0),
      sender: { id: 'zalo-user-01' },
      recipient: { id: 'oa-01' },
      message: { msg_id: 'zmsg-100', text: 'Check morning stock report' },
    })

    const hmacSig = signZaloOaWebhook({
      secret: ZALO_SECRET,
      appId: ZALO_APP_ID,
      timestampMs: T0,
      rawBody,
      mode: 'hmac-sha256',
    })
    expect(hmacSig.startsWith('sha256=')).toBe(true)

    const macSig = signZaloOaWebhook({
      secret: ZALO_SECRET,
      appId: ZALO_APP_ID,
      timestampMs: T0,
      rawBody,
      mode: 'zalo-mac',
    })
    expect(macSig.startsWith('mac=')).toBe(true)

    const v1 = verifyZaloOaSignature({
      secret: ZALO_SECRET,
      appId: ZALO_APP_ID,
      signature: hmacSig,
      timestampMs: T0,
      rawBody,
      nowMs: T0 + 1_200,
    })
    expect(v1.ok).toBe(true)
    if (v1.ok) {
      expect(v1.ageMs).toBe(1_200)
      expect(v1.payloadSha256).toHaveLength(64)
    }

    const v2 = verifyZaloOaSignature({
      secret: ZALO_SECRET,
      appId: ZALO_APP_ID,
      signature: macSig,
      timestampMs: T0,
      rawBody: new TextEncoder().encode(rawBody),
      nowMs: T0 + DEFAULT_REPLAY_WINDOW_MS,
      mode: 'zalo-mac',
    })
    expect(v2.ok).toBe(true)
  })

  it('refuses tampered, unsigned, malformed, wrong-secret, replayed (> 5 min), and future payloads fail-closed', () => {
    const rawBody = JSON.stringify({
      app_id: ZALO_APP_ID,
      event_name: 'user_send_text',
      timestamp: String(T0),
      sender: { id: 'zalo-user-01' },
      message: { msg_id: 'zmsg-101', text: 'Approve order 42' },
    })
    const validSig = signZaloOaWebhook({
      secret: ZALO_SECRET,
      appId: ZALO_APP_ID,
      timestampMs: T0,
      rawBody,
    })

    // Unsigned / missing header
    const missing = verifyZaloOaSignature({
      secret: ZALO_SECRET,
      appId: ZALO_APP_ID,
      signature: undefined,
      timestampMs: T0,
      rawBody,
      nowMs: T0 + 500,
    })
    expect(missing).toMatchObject({ ok: false, code: 'ZALO_SIGNATURE_MISSING' })

    // Malformed signature
    const malformed = verifyZaloOaSignature({
      secret: ZALO_SECRET,
      appId: ZALO_APP_ID,
      signature: 'sha256=not-a-valid-hex-digest',
      timestampMs: T0,
      rawBody,
      nowMs: T0 + 500,
    })
    expect(malformed).toMatchObject({ ok: false, code: 'ZALO_SIGNATURE_MALFORMED' })

    // Tampered payload
    const tampered = parseZaloOaWebhookEvent({
      isolatedHouseId: HOUSE_A,
      secret: ZALO_SECRET,
      appId: ZALO_APP_ID,
      signature: validSig,
      rawBody: rawBody.replace('order 42', 'order 99'),
      nowMs: T0 + 500,
    })
    expect(tampered).toMatchObject({ ok: false, code: 'ZALO_SIGNATURE_INVALID' })

    // Wrong secret
    const wrongSecret = verifyZaloOaSignature({
      secret: ['different', 'zalo', 'key', '99'].join('-'),
      appId: ZALO_APP_ID,
      signature: validSig,
      timestampMs: T0,
      rawBody,
      nowMs: T0 + 500,
    })
    expect(wrongSecret).toMatchObject({ ok: false, code: 'ZALO_SIGNATURE_INVALID' })

    // Replayed outside 5-minute window (300_001ms old)
    const expired = parseZaloOaWebhookEvent({
      isolatedHouseId: HOUSE_A,
      secret: ZALO_SECRET,
      appId: ZALO_APP_ID,
      signature: validSig,
      rawBody,
      nowMs: T0 + DEFAULT_REPLAY_WINDOW_MS + 1,
    })
    expect(expired).toMatchObject({ ok: false, code: 'ZALO_TIMESTAMP_EXPIRED' })

    // Future-skewed beyond 30s
    const future = verifyZaloOaSignature({
      secret: ZALO_SECRET,
      appId: ZALO_APP_ID,
      signature: validSig,
      timestampMs: T0 + 45_000,
      rawBody,
      nowMs: T0,
    })
    expect(future).toMatchObject({ ok: false, code: 'ZALO_TIMESTAMP_FUTURE' })
  })

  it('normalizes user_send_text, user_send_image, oa_send_text, and quick-reply button events and rejects wrong app_id', () => {
    const cases = [
      {
        event_name: 'user_send_text',
        message: { msg_id: 'm-txt', text: 'Hello from staff' },
        expectedKind: 'text',
        expectedImages: 0,
      },
      {
        event_name: 'user_send_image',
        message: {
          msg_id: 'm-img',
          attachments: [
            { type: 'image', payload: { url: 'https://local.invalid/receipt-1.jpg' } },
            { type: 'image', payload: { url: 'https://local.invalid/receipt-2.jpg' } },
          ],
        },
        expectedKind: 'image',
        expectedImages: 2,
      },
      {
        event_name: 'oa_send_text',
        message: { msg_id: 'm-oa', text: 'Morning brief dispatched' },
        expectedKind: 'oa_outbound_echo',
        expectedImages: 0,
      },
      {
        event_name: 'user_click_button',
        message: { msg_id: 'm-qr', text: 'Approve', quick_reply_payload: 'v1.sample.token' },
        expectedKind: 'quick_reply',
        expectedImages: 0,
      },
    ] as const

    for (const c of cases) {
      const rawBody = JSON.stringify({
        app_id: ZALO_APP_ID,
        event_name: c.event_name,
        timestamp: String(T0),
        sender: { id: 'zalo-sender-01' },
        message: c.message,
      })
      const sig = signZaloOaWebhook({ secret: ZALO_SECRET, appId: ZALO_APP_ID, timestampMs: T0, rawBody })
      const res = parseZaloOaWebhookEvent({
        isolatedHouseId: HOUSE_A,
        secret: ZALO_SECRET,
        appId: ZALO_APP_ID,
        signature: sig,
        rawBody,
        nowMs: T0 + 250,
      })
      expect(res.ok).toBe(true)
      if (res.ok) {
        expect(res.eventName).toBe(c.event_name)
        expect(res.message.kind).toBe(c.expectedKind)
        expect(res.message.imageCount).toBe(c.expectedImages)
        expect(res.message.isolatedHouseId).toBe(HOUSE_A)
      }
    }

    // Wrong app_id inside signed body is refused fail-closed
    const wrongAppBody = JSON.stringify({
      app_id: 'other-oa-app-99',
      event_name: 'user_send_text',
      timestamp: String(T0),
      sender: { id: 'zalo-sender-01' },
      message: { msg_id: 'm-wrong-app', text: 'Hi' },
    })
    const sig = signZaloOaWebhook({ secret: ZALO_SECRET, appId: ZALO_APP_ID, timestampMs: T0, rawBody: wrongAppBody })
    const wrongApp = parseZaloOaWebhookEvent({
      isolatedHouseId: HOUSE_A,
      secret: ZALO_SECRET,
      appId: ZALO_APP_ID,
      signature: sig,
      rawBody: wrongAppBody,
      nowMs: T0 + 100,
    })
    expect(wrongApp).toMatchObject({ ok: false, code: 'ZALO_APP_MISMATCH' })
  })

  it('builds outbound Zalo OA envelopes with 1-tap quick-reply action buttons and enforces limits', () => {
    const env = buildZaloOaEnvelope({
      recipientUserId: 'zalo-owner-01',
      text: 'Approve purchase order #42?',
      quickReplies: [
        { title: 'Approve', payload: 'tok-approve' },
        { title: 'Hold', payload: 'tok-hold', type: 'oa.query.show' },
      ],
    })
    expect(env.recipient.user_id).toBe('zalo-owner-01')
    expect(env.message.attachment?.payload.buttons).toHaveLength(2)
    expect(env.message.attachment?.payload.buttons[0]).toEqual({
      title: 'Approve',
      type: 'oa.query.hide',
      payload: 'tok-approve',
    })

    expectCommsError(
      () =>
        buildZaloOaEnvelope({
          recipientUserId: 'zalo-owner-01',
          text: 'Too many buttons',
          quickReplies: Array.from({ length: 6 }, (_, i) => ({
            title: `Opt ${i + 1}`,
            payload: `p-${i + 1}`,
          })),
        }),
      'INVALID_INPUT',
    )
  })
})

describe('comms-router: local WhatsApp loopback ingress, sender allowlist & idempotent dedup', () => {
  it('accepts strictly loopback origins and rejects LAN/public/spoofed hosts fail-closed', () => {
    for (const okAddr of ['127.0.0.1', '::1', '::ffff:127.0.0.1', 'localhost', ' LOCALHOST ']) {
      expect(isLoopbackAddress(okAddr)).toBe(true)
    }
    for (const badAddr of ['0.0.0.0', '192.168.1.10', '10.0.0.5', '203.0.113.8', '127.0.0.1.evil.test', '']) {
      expect(isLoopbackAddress(badAddr)).toBe(false)
    }

    const rawBody = JSON.stringify({
      messageId: 'wa-msg-01',
      senderId: '+84900000001',
      text: '1',
    })
    const sig = signWhatsAppLocalIngress({ secret: WA_SECRET, timestampMs: T0, rawBody })

    const nonLoopback = verifyWhatsAppLocalIngress({
      remoteAddress: '192.168.1.25',
      secret: WA_SECRET,
      signature: sig,
      timestampMs: T0,
      rawBody,
      nowMs: T0 + 100,
    })
    expect(nonLoopback).toMatchObject({ ok: false, code: 'WHATSAPP_NON_LOOPBACK' })
  })

  it('enforces shared-secret HMAC, sender allowlist (fail-closed on empty/unlisted), and idempotent messageId dedup', () => {
    let state = emptyWhatsAppIngressState()
    const rawBody = JSON.stringify({
      messageId: 'wa-msg-100',
      senderId: '+84901112233',
      text: 'Morning variance acknowledged',
    })
    const sig = signWhatsAppLocalIngress({ secret: WA_SECRET, timestampMs: T0, rawBody })

    // Empty allowlist -> refused fail-closed
    const emptyAllow = receiveWhatsAppLocalMessage(state, {
      isolatedHouseId: HOUSE_A,
      remoteAddress: '127.0.0.1',
      secret: WA_SECRET,
      signature: sig,
      timestampMs: T0,
      rawBody,
      nowMs: T0 + 150,
      allowedSenderIds: [],
    })
    expect(emptyAllow).toMatchObject({ ok: false, code: 'WHATSAPP_SENDER_DENIED' })

    // Unlisted sender -> refused fail-closed
    const denied = receiveWhatsAppLocalMessage(state, {
      isolatedHouseId: HOUSE_A,
      remoteAddress: '127.0.0.1',
      secret: WA_SECRET,
      signature: sig,
      timestampMs: T0,
      rawBody,
      nowMs: T0 + 150,
      allowedSenderIds: ['+84909998877'],
    })
    expect(denied).toMatchObject({ ok: false, code: 'WHATSAPP_SENDER_DENIED' })

    // Tampered HMAC -> refused fail-closed
    const badHmac = receiveWhatsAppLocalMessage(state, {
      isolatedHouseId: HOUSE_A,
      remoteAddress: '127.0.0.1',
      secret: WA_SECRET,
      signature: `sha256=${'a'.repeat(64)}`,
      timestampMs: T0,
      rawBody,
      nowMs: T0 + 150,
      allowedSenderIds: ['+84901112233'],
    })
    expect(badHmac).toMatchObject({ ok: false, code: 'WHATSAPP_SIGNATURE_INVALID' })

    // First valid delivery -> accepted
    const first = receiveWhatsAppLocalMessage(state, {
      isolatedHouseId: HOUSE_A,
      remoteAddress: '::1',
      secret: WA_SECRET,
      signature: sig,
      timestampMs: T0,
      rawBody,
      nowMs: T0 + 200,
      allowedSenderIds: ['+84901112233'],
    })
    expect(first.ok).toBe(true)
    if (first.ok) {
      expect(first.status).toBe('accepted')
      expect(first.deduplicated).toBe(false)
      expect(first.message.channel).toBe('whatsapp_local')
      state = first.state
    }

    // Duplicate bridge delivery with same messageId & payload -> deduplicated no-op
    const dup = receiveWhatsAppLocalMessage(state, {
      isolatedHouseId: HOUSE_A,
      remoteAddress: '127.0.0.1',
      secret: WA_SECRET,
      signature: sig,
      timestampMs: T0,
      rawBody,
      nowMs: T0 + 400,
      allowedSenderIds: ['+84901112233'],
    })
    expect(dup.ok).toBe(true)
    if (dup.ok) {
      expect(dup.status).toBe('duplicate')
      expect(dup.deduplicated).toBe(true)
    }

    // Same messageId with altered payload -> fail-closed conflict
    const alteredBody = JSON.stringify({
      messageId: 'wa-msg-100',
      senderId: '+84901112233',
      text: 'Tampered duplicate payload',
    })
    const alteredSig = signWhatsAppLocalIngress({ secret: WA_SECRET, timestampMs: T0 + 500, rawBody: alteredBody })
    const conflict = receiveWhatsAppLocalMessage(state, {
      isolatedHouseId: HOUSE_A,
      remoteAddress: '127.0.0.1',
      secret: WA_SECRET,
      signature: alteredSig,
      timestampMs: T0 + 500,
      rawBody: alteredBody,
      nowMs: T0 + 550,
      allowedSenderIds: ['+84901112233'],
    })
    expect(conflict).toMatchObject({ ok: false, code: 'WHATSAPP_PAYLOAD_CONFLICT' })

    const reply = buildWhatsAppLocalReplyEnvelope({
      recipientId: '+84901112233',
      text: 'Reply 1 or 2',
      replyCodes: ['1', '2'],
    })
    expect(reply.transport).toBe('local_loopback')
    expect(reply.replyCodes).toEqual(['1', '2'])
  })
})

describe('comms-router: sovereign <3s ISOLATED_HOUSE case-wake router & zero-PII audit proof', () => {
  const trustedSenders: readonly TrustedSender[] = [
    { senderId: 'owner-app-01', isolatedHouseId: HOUSE_A, channel: 'in_app', role: 'owner', active: true },
    { senderId: 'zalo-owner-01', isolatedHouseId: HOUSE_A, channel: 'zalo_oa', role: 'owner', active: true },
    { senderId: '+84901234567', isolatedHouseId: HOUSE_A, channel: 'whatsapp_local', role: 'owner', active: true },
    { senderId: 'zalo-staff-02', isolatedHouseId: HOUSE_A, channel: 'zalo_oa', role: 'staff', active: true },
    { senderId: 'inactive-staff-03', isolatedHouseId: HOUSE_A, channel: 'in_app', role: 'staff', active: false },
  ]

  it('refuses cross-house isolatedHouseId mismatches and unknown/inactive senders fail-closed', () => {
    let state = createWakeRouterState(HOUSE_A)
    const config = { isolatedHouseId: HOUSE_A, trustedSenders }

    // Cross-house payload carrying HOUSE_B into HOUSE_A router
    const crossHouseMsg = createInAppMessage({
      messageId: 'app-cross-1',
      isolatedHouseId: HOUSE_B,
      senderId: 'owner-app-01',
      text: 'Show today revenue?',
      occurredAtMs: T0,
    })
    const crossRes = routeInboundToCaseWake(state, config, crossHouseMsg, T0 + 120)
    expect(crossRes).toMatchObject({
      ok: false,
      status: 'refused',
      code: 'HOUSE_ISOLATION_VIOLATION',
    })
    state = crossRes.state

    // Unknown sender on HOUSE_A
    const unknownMsg = createInAppMessage({
      messageId: 'app-unknown-1',
      isolatedHouseId: HOUSE_A,
      senderId: 'stranger-99',
      text: 'Approve discount',
      occurredAtMs: T0,
    })
    const unknownRes = routeInboundToCaseWake(state, config, unknownMsg, T0 + 150)
    expect(unknownRes).toMatchObject({ ok: false, status: 'refused', code: 'UNKNOWN_SENDER' })
    state = unknownRes.state

    // Inactive sender on HOUSE_A
    const inactiveMsg = createInAppMessage({
      messageId: 'app-inactive-1',
      isolatedHouseId: HOUSE_A,
      senderId: 'inactive-staff-03',
      text: 'Restocked shelf B',
      occurredAtMs: T0,
    })
    const inactiveRes = routeInboundToCaseWake(state, config, inactiveMsg, T0 + 180)
    expect(inactiveRes).toMatchObject({ ok: false, status: 'refused', code: 'UNKNOWN_SENDER' })
  })

  it('enforces <3s wake latency SLA, priority triage, idempotent replay dedup, and sliding-window rate limits', () => {
    let state = createWakeRouterState(HOUSE_A)
    const config = {
      isolatedHouseId: HOUSE_A,
      trustedSenders,
      wakeSlaMs: DEFAULT_WAKE_SLA_MS,
      rateLimitWindowMs: 10_000,
      rateLimitMaxEvents: 3,
    }

    // Priority triage verification across all 4 categories
    expect(classifyWakePriority({ kind: 'quick_reply', text: '', quickReplyPayload: 'tok' }, 'owner')).toBe(
      'urgent_approval',
    )
    expect(classifyWakePriority({ kind: 'text', text: 'ping' }, 'staff')).toBe('status_ping')
    expect(classifyWakePriority({ kind: 'text', text: 'What is our margin today?' }, 'owner')).toBe('owner_question')
    expect(classifyWakePriority({ kind: 'text', text: 'Packed 15 parcels for courier' }, 'staff')).toBe('staff_task')

    // Route under <3s SLA (250ms)
    const m1 = createInAppMessage({
      messageId: 'm-1',
      isolatedHouseId: HOUSE_A,
      senderId: 'owner-app-01',
      text: 'What is our cash balance?',
      occurredAtMs: T0,
      receivedAtMs: T0 + 50,
    })
    const r1 = routeInboundToCaseWake(state, config, m1, T0 + 300)
    expect(r1.ok).toBe(true)
    if (r1.ok && r1.status === 'routed') {
      expect(r1.wakeEvent.isolationMode).toBe(ISOLATED_HOUSE_MODE)
      expect(r1.wakeEvent.isolatedHouseId).toBe(HOUSE_A)
      expect(r1.wakeEvent.priority).toBe('owner_question')
      expect(r1.wakeEvent.wakeLatencyMs).toBe(250)
      expect(r1.wakeEvent.withinSla).toBe(true)
      state = r1.state
    }

    // Replaying exact m-1 is deduplicated (does NOT burn rate limit or re-emit CaseWakeEvent)
    const dup = routeInboundToCaseWake(state, config, m1, T0 + 400)
    expect(dup.ok).toBe(true)
    if (dup.ok && dup.status === 'deduplicated') {
      expect(dup.wakeEvent).toBeNull()
      state = dup.state
    }

    // 2nd and 3rd events within 10s window succeed; 3rd simulates slow wake >= 3000ms to prove SLA flag flips false
    const m2 = createInAppMessage({
      messageId: 'm-2',
      isolatedHouseId: HOUSE_A,
      senderId: 'owner-app-01',
      text: 'status',
      occurredAtMs: T0 + 1_000,
      receivedAtMs: T0 + 1_000,
    })
    const r2 = routeInboundToCaseWake(state, config, m2, T0 + 1_200)
    expect(r2.ok && r2.status === 'routed' && r2.wakeEvent.priority === 'status_ping').toBe(true)
    state = r2.state

    const m3 = createInAppMessage({
      messageId: 'm-3',
      isolatedHouseId: HOUSE_A,
      senderId: 'owner-app-01',
      text: 'Approve urgent transfer',
      occurredAtMs: T0 + 2_000,
      receivedAtMs: T0 + 2_000,
    })
    const r3 = routeInboundToCaseWake(state, config, m3, T0 + 5_500)
    expect(r3.ok).toBe(true)
    if (r3.ok && r3.status === 'routed') {
      expect(r3.wakeEvent.priority).toBe('urgent_approval')
      expect(r3.wakeEvent.wakeLatencyMs).toBe(3_500)
      expect(r3.wakeEvent.withinSla).toBe(false)
      state = r3.state
    }

    // 4th event inside 10s sliding window -> RATE_LIMITED
    const m4 = createInAppMessage({
      messageId: 'm-4',
      isolatedHouseId: HOUSE_A,
      senderId: 'owner-app-01',
      text: 'Another ping',
      occurredAtMs: T0 + 6_000,
      receivedAtMs: T0 + 6_000,
    })
    const r4 = routeInboundToCaseWake(state, config, m4, T0 + 6_100)
    expect(r4).toMatchObject({ ok: false, status: 'refused', code: 'RATE_LIMITED' })
    state = r4.state

    // After sliding window expires (T0 + 10_500 > T0 + 300 + 10_000), sender can route again
    const m5 = createInAppMessage({
      messageId: 'm-5',
      isolatedHouseId: HOUSE_A,
      senderId: 'owner-app-01',
      text: 'ping',
      occurredAtMs: T0 + 10_500,
      receivedAtMs: T0 + 10_500,
    })
    const r5 = routeInboundToCaseWake(state, config, m5, T0 + 10_600)
    expect(r5.ok && r5.status === 'routed').toBe(true)
  })

  it('guarantees zero-PII audit logs: planted phone, secret, raw text, and callback token NEVER leak into ops telemetry', () => {
    const PLANTED_PHONE = '+84901234567'
    const PLANTED_SECRET = ['planted', 'token', '998877'].join('-')
    const PLANTED_RAW_TEXT = `Call ${PLANTED_PHONE} with code ${PLANTED_SECRET} immediately`
    const PLANTED_CALLBACK = 'v1.plantedCallbackPayload.abcdef'

    let waState = emptyWhatsAppIngressState()
    const waRaw = JSON.stringify({
      messageId: `wa-${PLANTED_PHONE}-01`,
      senderId: PLANTED_PHONE,
      text: PLANTED_RAW_TEXT,
      quickReplyPayload: PLANTED_CALLBACK,
    })
    const waSig = signWhatsAppLocalIngress({ secret: WA_SECRET, timestampMs: T0, rawBody: waRaw })
    const waIn = receiveWhatsAppLocalMessage(waState, {
      isolatedHouseId: HOUSE_A,
      remoteAddress: '127.0.0.1',
      secret: WA_SECRET,
      signature: waSig,
      timestampMs: T0,
      rawBody: waRaw,
      nowMs: T0 + 100,
      allowedSenderIds: [PLANTED_PHONE],
    })
    expect(waIn.ok).toBe(true)
    if (!waIn.ok) return
    waState = waIn.state

    let routerState = createWakeRouterState(HOUSE_A)
    const config = { isolatedHouseId: HOUSE_A, trustedSenders }

    // Route valid message AND refused cross-house message containing planted secrets
    const startWallMs = Date.now()
    const routed = routeInboundToCaseWake(routerState, config, waIn.message, T0 + 200)
    const elapsedWallMs = Date.now() - startWallMs
    expect(elapsedWallMs).toBeLessThan(DEFAULT_WAKE_SLA_MS)
    expect(routed.ok).toBe(true)
    routerState = routed.state

    const refused = routeInboundToCaseWake(
      routerState,
      config,
      { ...waIn.message, isolatedHouseId: HOUSE_B, messageId: `cross-${PLANTED_SECRET}` },
      T0 + 250,
    )
    expect(refused.ok).toBe(false)
    routerState = refused.state

    expect(routerState.auditLog).toHaveLength(2)
    const serializedAudit = JSON.stringify(routerState.auditLog)

    expect(serializedAudit).not.toContain(PLANTED_PHONE)
    expect(serializedAudit).not.toContain('901234567')
    expect(serializedAudit).not.toContain(PLANTED_SECRET)
    expect(serializedAudit).not.toContain(PLANTED_RAW_TEXT)
    expect(serializedAudit).not.toContain(PLANTED_CALLBACK)
    expect(serializedAudit).not.toContain(WA_SECRET)
  })
})

describe('comms-router: 1-tap morning approval polls, single-execution idempotency & EN/VI rendering', () => {
  const sampleOptions = [
    {
      optionId: 'approve',
      replyCode: '1',
      labelEn: 'Approve PO',
      labelVi: 'Duyệt đơn nhập',
      effectKey: 'po:approve:PO-2026-0042',
    },
    {
      optionId: 'discount',
      replyCode: '2',
      labelEn: 'Confirm 10% off',
      labelVi: 'Xác nhận giảm 10%',
      effectKey: 'discount:confirm:PROMO-10',
    },
    {
      optionId: 'pause',
      replyCode: '3',
      labelEn: 'Pause campaign',
      labelVi: 'Tạm dừng chiến dịch',
      effectKey: 'campaign:pause:CMP-09',
    },
  ] as const

  it('executes once, handles double-taps and second-option taps idempotently, and refuses forged/expired/non-owner/cross-house clicks', () => {
    let store = emptyPollStoreState()
    const created = createMorningApprovalPoll(store, {
      pollId: 'poll-morning-01',
      isolatedHouseId: HOUSE_A,
      ownerId: 'owner-01',
      category: 'approve_po',
      titleEn: 'Morning Purchase Order #42',
      titleVi: 'Đơn nhập hàng sáng #42',
      summaryEn: 'Restock 120 units from primary supplier.',
      summaryVi: 'Nhập thêm 120 sản phẩm từ nhà cung cấp chính.',
      options: sampleOptions,
      createdAtMs: T0,
      ttlMs: 3_600_000,
      secret: POLL_SECRET,
    })
    store = created.state
    const approveToken = created.optionTokens.approve!
    const pauseToken = created.optionTokens.pause!

    // Forged signature -> refused fail-closed
    const forgedToken = `${approveToken.slice(0, -4)}ffff`
    const forged = submitSignedPollTap(store, {
      secret: POLL_SECRET,
      token: forgedToken,
      isolatedHouseId: HOUSE_A,
      actorId: 'owner-01',
      actorRole: 'owner',
      channel: 'zalo_oa',
      nowMs: T0 + 1_000,
    })
    expect(forged).toMatchObject({ ok: false, code: 'POLL_TOKEN_INVALID' })

    // Expired token -> refused fail-closed
    const expired = submitSignedPollTap(store, {
      secret: POLL_SECRET,
      token: approveToken,
      isolatedHouseId: HOUSE_A,
      actorId: 'owner-01',
      actorRole: 'owner',
      channel: 'zalo_oa',
      nowMs: T0 + 3_600_001,
    })
    expect(expired).toMatchObject({ ok: false, code: 'POLL_TOKEN_EXPIRED' })

    // Non-owner role -> refused fail-closed
    const nonOwnerRole = submitSignedPollTap(store, {
      secret: POLL_SECRET,
      token: approveToken,
      isolatedHouseId: HOUSE_A,
      actorId: 'owner-01',
      actorRole: 'staff',
      channel: 'in_app',
      nowMs: T0 + 1_000,
    })
    expect(nonOwnerRole).toMatchObject({ ok: false, code: 'POLL_OWNER_MISMATCH' })

    // Different actorId -> refused fail-closed
    const wrongOwner = submitSignedPollTap(store, {
      secret: POLL_SECRET,
      token: approveToken,
      isolatedHouseId: HOUSE_A,
      actorId: 'owner-impostor-99',
      actorRole: 'owner',
      channel: 'in_app',
      nowMs: T0 + 1_000,
    })
    expect(wrongOwner).toMatchObject({ ok: false, code: 'POLL_OWNER_MISMATCH' })

    // Cross-house attempt -> refused fail-closed
    const crossHouse = submitSignedPollTap(store, {
      secret: POLL_SECRET,
      token: approveToken,
      isolatedHouseId: HOUSE_B,
      actorId: 'owner-01',
      actorRole: 'owner',
      channel: 'in_app',
      nowMs: T0 + 1_000,
    })
    expect(crossHouse).toMatchObject({ ok: false, code: 'POLL_HOUSE_MISMATCH' })

    // First valid tap -> executes side effect ONCE
    let effectExecutions = 0
    const firstTap = submitSignedPollTap(store, {
      secret: POLL_SECRET,
      token: approveToken,
      isolatedHouseId: HOUSE_A,
      actorId: 'owner-01',
      actorRole: 'owner',
      channel: 'zalo_oa',
      nowMs: T0 + 2_000,
    })
    expect(firstTap.ok).toBe(true)
    if (firstTap.ok) {
      expect(firstTap.status).toBe('executed')
      expect(firstTap.shouldExecuteEffect).toBe(true)
      expect(firstTap.effectKey).toBe('po:approve:PO-2026-0042')
      if (firstTap.shouldExecuteEffect) effectExecutions += 1
      store = firstTap.state
    }

    // Double-tap with same token -> idempotent, does NOT double-execute
    const doubleTap = submitSignedPollTap(store, {
      secret: POLL_SECRET,
      token: approveToken,
      isolatedHouseId: HOUSE_A,
      actorId: 'owner-01',
      actorRole: 'owner',
      channel: 'zalo_oa',
      nowMs: T0 + 2_500,
    })
    expect(doubleTap.ok).toBe(true)
    if (doubleTap.ok) {
      expect(doubleTap.status).toBe('already_decided')
      expect(doubleTap.shouldExecuteEffect).toBe(false)
      expect(doubleTap.decision.optionId).toBe('approve')
      if (doubleTap.shouldExecuteEffect) effectExecutions += 1
      store = doubleTap.state
    }

    // Tap on a different option after decision -> preserves original decision, does NOT execute new effect
    const secondOptionTap = submitSignedPollTap(store, {
      secret: POLL_SECRET,
      token: pauseToken,
      isolatedHouseId: HOUSE_A,
      actorId: 'owner-01',
      actorRole: 'owner',
      channel: 'in_app',
      nowMs: T0 + 3_000,
    })
    expect(secondOptionTap.ok).toBe(true)
    if (secondOptionTap.ok) {
      expect(secondOptionTap.status).toBe('already_decided')
      expect(secondOptionTap.shouldExecuteEffect).toBe(false)
      expect(secondOptionTap.decision.optionId).toBe('approve')
      expect(secondOptionTap.effectKey).toBe('po:approve:PO-2026-0042')
      if (secondOptionTap.shouldExecuteEffect) effectExecutions += 1
    }

    expect(effectExecutions).toBe(1)

    // Direct token verifier check
    const signedManual = signPollCallbackToken(POLL_SECRET, {
      pollId: 'poll-morning-01',
      optionId: 'approve',
      isolatedHouseId: HOUSE_A,
      ownerId: 'owner-01',
      expiresAtMs: T0 + 10_000,
      nonce: 'nonce-123456',
    })
    const verifiedManual = verifyPollCallbackToken({
      secret: POLL_SECRET,
      token: signedManual,
      expectedHouseId: HOUSE_A,
      expectedOwnerId: 'owner-01',
      nowMs: T0 + 5_000,
    })
    expect(verifiedManual.ok).toBe(true)
  })

  it('renders polls in EN/VI for In-App, Zalo OA quick-reply, and WhatsApp 1/2/3 codes, and executes WhatsApp reply idempotently', () => {
    let store = emptyPollStoreState()
    const created = createMorningApprovalPoll(store, {
      pollId: 'poll-variance-02',
      isolatedHouseId: HOUSE_A,
      ownerId: '+84901234567',
      category: 'acknowledge_variance',
      titleEn: 'Till variance alert',
      titleVi: 'Cảnh báo chênh lệch két',
      summaryEn: 'Shift #2 closed with -150,000 VND difference.',
      summaryVi: 'Ca #2 đóng sổ chênh lệch -150.000 VND.',
      options: sampleOptions,
      createdAtMs: T0,
      secret: POLL_SECRET,
    })
    store = created.state

    // EN & VI In-App rendering
    const cardEn = renderPollForInApp(created.poll, created.optionTokens, 'en')
    const cardVi = renderPollForInApp(created.poll, created.optionTokens, 'vi')
    expect(cardEn.title).toBe('Till variance alert')
    expect(cardEn.buttons.map((b) => b.label)).toEqual(['Approve PO', 'Confirm 10% off', 'Pause campaign'])
    expect(cardVi.title).toBe('Cảnh báo chênh lệch két')
    expect(cardVi.buttons.map((b) => b.label)).toEqual([
      'Duyệt đơn nhập',
      'Xác nhận giảm 10%',
      'Tạm dừng chiến dịch',
    ])

    // EN & VI Zalo OA quick-reply envelope rendering
    const zaloVi = renderPollForZaloOa(created.poll, created.optionTokens, 'zalo-owner-01', 'vi')
    expect(zaloVi.message.text).toContain('Cảnh báo chênh lệch két')
    expect(zaloVi.message.attachment?.payload.buttons).toHaveLength(3)
    expect(zaloVi.message.attachment?.payload.buttons[0]?.payload).toBe(created.optionTokens.approve)

    // EN & VI WhatsApp numeric reply codes (1 / 2 / 3)
    const waEn = renderPollForWhatsApp(created.poll, '+84901234567', 'en')
    const waVi = renderPollForWhatsApp(created.poll, '+84901234567', 'vi')
    expect(waEn.replyCodes).toEqual(['1', '2', '3'])
    expect(waEn.text).toContain('1. Approve PO')
    expect(waEn.text).toContain('Reply 1 / 2 / 3')
    expect(waVi.text).toContain('1. Duyệt đơn nhập')
    expect(waVi.text).toContain('Trả lời 1 / 2 / 3')

    // Staff attempting WhatsApp reply code -> refused
    const staffAttempt = submitWhatsAppPollReplyCode(store, {
      pollId: 'poll-variance-02',
      replyCode: '2',
      isolatedHouseId: HOUSE_A,
      actorId: '+84901234567',
      actorRole: 'staff',
      nowMs: T0 + 1_000,
    })
    expect(staffAttempt).toMatchObject({ ok: false, code: 'POLL_OWNER_MISMATCH' })

    // Owner replies "2" -> executes once; duplicate "2" -> already_decided
    const firstReply = submitWhatsAppPollReplyCode(store, {
      pollId: 'poll-variance-02',
      replyCode: '2',
      isolatedHouseId: HOUSE_A,
      actorId: '+84901234567',
      actorRole: 'owner',
      nowMs: T0 + 1_500,
    })
    expect(firstReply.ok).toBe(true)
    if (firstReply.ok) {
      expect(firstReply.status).toBe('executed')
      expect(firstReply.shouldExecuteEffect).toBe(true)
      expect(firstReply.effectKey).toBe('discount:confirm:PROMO-10')
      store = firstReply.state
    }

    const secondReply = submitWhatsAppPollReplyCode(store, {
      pollId: 'poll-variance-02',
      replyCode: '2',
      isolatedHouseId: HOUSE_A,
      actorId: '+84901234567',
      actorRole: 'owner',
      nowMs: T0 + 2_000,
    })
    expect(secondReply.ok).toBe(true)
    if (secondReply.ok) {
      expect(secondReply.status).toBe('already_decided')
      expect(secondReply.shouldExecuteEffect).toBe(false)
    }
  })

  it('connects Zalo OA quick-reply webhook -> <3s case-wake router -> 1-tap approval poll end-to-end', () => {
    let pollStore = emptyPollStoreState()
    const created = createMorningApprovalPoll(pollStore, {
      pollId: 'poll-e2e-01',
      isolatedHouseId: HOUSE_A,
      ownerId: 'zalo-owner-01',
      category: 'pause_campaign',
      titleEn: 'Pause ad campaign?',
      titleVi: 'Tạm dừng quảng cáo?',
      summaryEn: 'CPA exceeded threshold by 22%.',
      summaryVi: 'CPA vượt ngưỡng 22%.',
      options: sampleOptions,
      createdAtMs: T0,
      secret: POLL_SECRET,
    })
    pollStore = created.state

    const zaloBody = JSON.stringify({
      app_id: ZALO_APP_ID,
      event_name: 'user_click_button',
      timestamp: String(T0 + 500),
      sender: { id: 'zalo-owner-01' },
      message: {
        msg_id: 'zmsg-e2e-1',
        text: 'Tạm dừng chiến dịch',
        quick_reply_payload: created.optionTokens.pause,
      },
    })
    const zaloSig = signZaloOaWebhook({
      secret: ZALO_SECRET,
      appId: ZALO_APP_ID,
      timestampMs: T0 + 500,
      rawBody: zaloBody,
    })

    const parsed = parseZaloOaWebhookEvent({
      isolatedHouseId: HOUSE_A,
      secret: ZALO_SECRET,
      appId: ZALO_APP_ID,
      signature: zaloSig,
      rawBody: zaloBody,
      nowMs: T0 + 700,
    })
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return

    const routerState = createWakeRouterState(HOUSE_A)
    const routed = routeInboundToCaseWake(
      routerState,
      {
        isolatedHouseId: HOUSE_A,
        trustedSenders: [
          {
            senderId: 'zalo-owner-01',
            isolatedHouseId: HOUSE_A,
            channel: 'zalo_oa',
            role: 'owner',
            active: true,
          },
        ],
      },
      parsed.message,
      T0 + 950,
    )
    expect(routed.ok).toBe(true)
    if (!routed.ok || routed.status !== 'routed') return
    expect(routed.wakeEvent.priority).toBe('urgent_approval')
    expect(routed.wakeEvent.actionRoute).toBe('poll_callback')
    expect(routed.wakeEvent.withinSla).toBe(true)
    expect(routed.wakeEvent.wakeLatencyMs).toBe(250)

    const executed = submitSignedPollTap(pollStore, {
      secret: POLL_SECRET,
      token: routed.wakeEvent.quickReplyToken!,
      isolatedHouseId: HOUSE_A,
      actorId: 'zalo-owner-01',
      actorRole: routed.wakeEvent.senderRole,
      channel: routed.wakeEvent.channel,
      nowMs: T0 + 1_000,
    })
    expect(executed.ok).toBe(true)
    if (executed.ok) {
      expect(executed.status).toBe('executed')
      expect(executed.shouldExecuteEffect).toBe(true)
      expect(executed.effectKey).toBe('campaign:pause:CMP-09')
    }
  })
})
