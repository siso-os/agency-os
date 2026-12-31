// origin: siso build. Unit tests for the optional live-video sidecar helpers.
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_GRACE_MS,
  DEFAULT_SLATE_CAP_MS,
  FAILURE_MODES,
  HUNG_TIMEOUT_MS,
  PORT_REFUSED_TIMEOUT_MS,
  activePublisherCount,
  applySdpBitrate,
  buildCopySlateArgs,
  buildHealthProbeArgs,
  classifyContentHealth,
  createRelayPair,
  createSlateState,
  createWatchdog,
  evaluateWatchdog,
  markRelayStatus,
  noteProgress,
  openLadder,
  parseHealthEvents,
  readVideoMaxKbps,
  reconcileRelayPair,
  remainingSlateMs,
  sanitizeDiagnostic,
  scanForLeaks,
  slowDelayForAttempt,
  stepLadder,
  stepSlate,
} from '../src/index.ts'

describe('sdp-bitrate', () => {
  it('rewrites video bandwidth caps and fmtp bitrate hints', () => {
    const sample = [
      'v=0',
      'm=video 9 UDP/TLS/RTP/SAVPF 96',
      'c=IN IP4 0.0.0.0',
      'b=AS:8000',
      'a=fmtp:96 level-asymmetry-allowed=1;profile-level-id=42e01f',
      'm=audio 9 UDP/TLS/RTP/SAVPF 111',
      'c=IN IP4 0.0.0.0',
      'a=fmtp:111 minptime=10',
    ].join('\r\n')

    const next = applySdpBitrate(sample, { maxKbps: 2500, minKbps: 600, startKbps: 1200, audioMaxKbps: 128 })
    expect(readVideoMaxKbps(next)).toBe(2500)
    expect(next).toContain('b=TIAS:2500000')
    expect(next).toContain('x-google-max-bitrate=2500')
    expect(next).toContain('x-google-min-bitrate=600')
    expect(next).toContain('x-google-start-bitrate=1200')
    expect(next).toContain('maxaveragebitrate=128000')
  })
})

describe('brb-slate', () => {
  it('transitions live -> grace -> slate -> stopped and returns to live on recovery', () => {
    let s = createSlateState(0)
    s = stepSlate(s, { type: 'camera-down', at: 1_000 })
    expect(s.phase).toBe('grace')
    expect(stepSlate(s, { type: 'tick', at: 1_000 + DEFAULT_GRACE_MS - 1 }).phase).toBe('grace')
    s = stepSlate(s, { type: 'tick', at: 1_000 + DEFAULT_GRACE_MS })
    expect(s.phase).toBe('slate')
    expect(remainingSlateMs(s, 1_000 + DEFAULT_GRACE_MS + 10_000)).toBe(DEFAULT_SLATE_CAP_MS - 10_000)
    s = stepSlate(s, { type: 'tick', at: 1_000 + DEFAULT_GRACE_MS + DEFAULT_SLATE_CAP_MS })
    expect(s.phase).toBe('stopped')
    s = stepSlate(s, { type: 'camera-up', at: 90_000 })
    expect(s.phase).toBe('live')
  })

  it('builds zero-re-encode copy args', () => {
    const args = buildCopySlateArgs('/var/slate.flv', 'rtmp://example.invalid/live/key')
    expect(args).toContain('copy')
    expect(args.filter((a) => a === 'copy')).toHaveLength(2)
  })
})

describe('content-health', () => {
  it('distinguishes black, frozen, silent, no-input, unknown, and healthy', () => {
    const now = 100_000
    expect(classifyContentHealth(undefined, now).state).toBe('unknown')
    expect(classifyContentHealth({ at: now - 40_000, bytesPerSec: 1200 }, now).state).toBe('unknown')
    expect(classifyContentHealth({ at: now, bytesPerSec: 0 }, now).state).toBe('no-input')
    expect(classifyContentHealth({ at: now, bytesPerSec: 500, black: true }, now).state).toBe('black')
    expect(classifyContentHealth({ at: now, bytesPerSec: 500, frozen: true }, now).state).toBe('frozen')
    expect(classifyContentHealth({ at: now, bytesPerSec: 500, silent: true }, now).state).toBe('silent')
    expect(classifyContentHealth({ at: now, bytesPerSec: 500 }, now).state).toBe('healthy')
  })

  it('parses ffmpeg detect events and builds low-CPU probe args', () => {
    const parsed = parseHealthEvents([
      '[blackdetect] black_start:1.2',
      '[freezedetect] lavfi.freezedetect.freeze_start:2.0',
      '[freezedetect] lavfi.freezedetect.freeze_end:4.0',
      '[silencedetect] silence_start:3.5',
    ])
    expect(parsed).toEqual({ black: true, frozen: false, silent: true })
    const args = buildHealthProbeArgs('rtmp://example.invalid/live/probe')
    expect(args).toContain('1')
    expect(args.some((one) => one.includes('scale=160:-2'))).toBe(true)
  })
})

describe('pair', () => {
  it('keeps at most one active publisher across port-refused and hung failovers', () => {
    let pair = createRelayPair(0, 'a')
    expect(activePublisherCount(pair)).toBe(1)

    pair = markRelayStatus(pair, 'a', 'refused', PORT_REFUSED_TIMEOUT_MS)
    expect(pair.active).toBe('b')
    expect(pair.term).toBe(2)
    expect(pair.switchReason).toBe('port-refused')
    expect(activePublisherCount(pair)).toBe(1)

    pair = reconcileRelayPair(pair, PORT_REFUSED_TIMEOUT_MS + HUNG_TIMEOUT_MS)
    expect(pair.active).toBeNull()
    expect(activePublisherCount(pair)).toBe(0)
  })
})

describe('ladder', () => {
  it('covers 11 failure modes, fast/slow retries, one-shot escalation, and settle window', () => {
    expect(FAILURE_MODES).toHaveLength(11)
    let entry = openLadder('show-1', 'no-input', 0, { fastRetries: 2, fastDelayMs: 1_000, deadlineMs: 5_000, settleMs: 2_000 })
    const r1 = stepLadder(entry, 0, false, { fastRetries: 2, fastDelayMs: 1_000 })
    expect(r1.action).toBe('retry-fast')
    entry = r1.entry

    const esc = stepLadder(entry, 6_000, false, { fastRetries: 2, fastDelayMs: 1_000 })
    expect(esc.action).toBe('tell-agent')
    expect(esc.entry.escalated).toBe(true)
    expect(slowDelayForAttempt(3)).toBe(60_000)
    expect(slowDelayForAttempt(4)).toBe(120_000)
    expect(slowDelayForAttempt(9)).toBe(300_000)

    const wait = stepLadder(esc.entry, 7_000, true)
    expect(wait.action).toBe('wait')
    const settled = stepLadder(wait.entry, 9_500, true)
    expect(settled.action).toBe('settled')
  })
})

describe('leak-gate', () => {
  it('redacts rtmp URLs, credentials, bearer tokens, stream keys, and private IPs', () => {
    const raw = 'push rtmp://example.invalid/live/secret Authorization: Bearer abcdef123456 stream_key=supersecret123 host 192.168.1.44'
    const res = scanForLeaks(raw)
    expect(res.safe).toBe(false)
    expect(res.findings).toContain('rtmp-url')
    expect(res.findings).toContain('bearer')
    expect(res.findings).toContain('stream-key')
    expect(res.findings).toContain('private-ip')
    expect(res.redacted).not.toContain('supersecret123')
    expect(res.redacted).not.toContain('192.168.1.44')

    const clean = sanitizeDiagnostic({ token: 'xyz', note: 'ok', url: 'https://user:pass@example.invalid/x' })
    expect(clean.token).toBe('[redacted]')
    expect(clean.note).toBe('ok')
    expect(String(clean.url)).toContain('[redacted:url-creds]')
  })
})

describe('watchdog', () => {
  it('backs off on stalls and opens circuit after max restarts', () => {
    let w = createWatchdog(0)
    expect(evaluateWatchdog(w, 5_000).action).toBe('ok')
    w = noteProgress(w, 8_000)
    expect(evaluateWatchdog(w, 15_000).action).toBe('ok')

    const r1 = evaluateWatchdog(w, 25_000, { stallMs: 10_000, baseBackoffMs: 1_000, maxRestarts: 2 })
    expect(r1.action).toBe('restart')
    expect(r1.delayMs).toBe(1_000)
    const r2 = evaluateWatchdog(r1.state, 40_000, { stallMs: 10_000, baseBackoffMs: 1_000, maxRestarts: 2 })
    expect(r2.action).toBe('restart')
    expect(r2.delayMs).toBe(2_000)
    const r3 = evaluateWatchdog(r2.state, 55_000, { stallMs: 10_000, baseBackoffMs: 1_000, maxRestarts: 2 })
    expect(r3.action).toBe('open-circuit')
  })
})
