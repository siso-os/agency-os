import assert from 'node:assert/strict'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, it } from 'node:test'
import { recordGuide } from './record.mjs'
import { checkGuideStaleness } from './stale.mjs'
import { assertCommercialSafeTts, createTtsAdapter, ForbiddenVoiceLicenseError } from './tts-adapter.mjs'

function sampleGuide(overrides = {}) {
  return {
    id: 'create-invoice',
    title: 'Create and Send an Invoice',
    lang: 'en',
    route: '/money/invoices',
    tts: { engine: 'kokoro', voice: 'af_heart' },
    steps: [
      {
        id: 'open-invoices',
        route: '/money/invoices',
        selector: '[data-testid="new-invoice-btn"]',
        action: 'Click New Invoice',
        narration: 'Open the Money tab and click New Invoice to start a draft.',
        pauseMs: 300,
      },
      {
        id: 'save-send',
        route: '/money/invoices',
        selector: '[data-testid="send-invoice-btn"]',
        action: 'Click Send Invoice',
        narration: 'Verify the line totals and click Send Invoice to issue it.',
        pauseMs: 500,
      },
    ],
    ...overrides,
  }
}

describe('Apache-2.0 / commercial-safe TTS licence guard', () => {
  it('accepts approved commercial-safe engines (VieNeu-TTS Apache-2.0, Kokoro Apache-2.0, Piper MIT, ElevenLabs)', () => {
    assert.equal(assertCommercialSafeTts({ engine: 'vieneu-tts', voice: 'vieneu-neutral-vi' }).license, 'Apache-2.0')
    assert.equal(assertCommercialSafeTts({ engine: 'kokoro', voice: 'af_heart' }).license, 'Apache-2.0')
    assert.equal(assertCommercialSafeTts({ engine: 'piper', voice: 'en_US-lessac-medium' }).license, 'MIT')
    assert.equal(assertCommercialSafeTts({ engine: 'elevenlabs', voice: 'studio-narrator' }).license, 'Commercial-API')
  })

  it('PLANTED FAULT: explicitly refuses macOS say and personal-use-only OS system voices (Linh, Samantha, Siri, etc.)', async () => {
    const forbiddenCases = [
      { engine: 'say', voice: 'Samantha' },
      { engine: 'macos-say', voice: 'Linh' },
      { engine: '/usr/bin/say', voice: 'Alex' },
      { engine: 'apple-tts', voice: 'Linh' },
      { engine: 'windows-tts', voice: 'Microsoft Zira' },
      // Smuggling a personal-use OS voice name into an approved engine must still fail closed!
      { engine: 'kokoro', voice: 'Samantha' },
      { engine: 'vieneu-tts', voice: 'Linh' },
      { engine: 'piper', voice: 'Siri' },
      { engine: 'kokoro', voice: 'com.apple.voice.compact.vi-VN.Linh' },
      // Unknown / unapproved engine or non-commercial licence must fail closed!
      { engine: 'mystery-local-tts', voice: 'narrator' },
      { engine: 'kokoro', voice: 'af_heart', license: 'CC-BY-NC-4.0' },
      { engine: 'kokoro', voice: 'af_heart', license: 'AGPL-3.0' },
      { engine: '', voice: 'af_heart' },
    ]

    for (const bad of forbiddenCases) {
      assert.throws(
        () => assertCommercialSafeTts(bad),
        (err) => err instanceof ForbiddenVoiceLicenseError && err.code === 'FORBIDDEN_VOICE_LICENSE',
        `Expected refusal for ${JSON.stringify(bad)}`,
      )
      assert.throws(
        () => createTtsAdapter(bad),
        ForbiddenVoiceLicenseError,
      )
      await assert.rejects(
        () => recordGuide(sampleGuide({ tts: bad })),
        ForbiddenVoiceLicenseError,
      )
    }
  })
})

describe('declarative script-to-video guide recorder', () => {
  it('compiles a declarative script into written steps, valid WebVTT captions, timeline JSON, and WAV audio', async () => {
    const outDir = mkdtempSync(join(tmpdir(), 'guide-rec-'))
    try {
      const guide = sampleGuide({
        id: 'tao-hoa-don',
        title: 'Tạo hóa đơn bán hàng',
        lang: 'vi',
        tts: { engine: 'vieneu-tts', voice: 'vieneu-neutral-vi' },
      })
      const result = await recordGuide(guide, { outDir, mode: 'dry-run' })

      assert.equal(result.timeline.tts.engine, 'vieneu-tts')
      assert.equal(result.timeline.tts.license, 'Apache-2.0')
      assert.equal(result.timeline.segments.length, 2)
      assert.ok(result.timeline.totalDurationMs > 2_000)

      // Files written cleanly
      assert.ok(existsSync(join(outDir, 'steps.md')))
      assert.ok(existsSync(join(outDir, 'captions.vtt')))
      assert.ok(existsSync(join(outDir, 'timeline.json')))
      assert.ok(existsSync(join(outDir, result.timeline.segments[0].audioFile)))

      // WebVTT structure
      const vtt = readFileSync(join(outDir, 'captions.vtt'), 'utf8')
      assert.match(vtt, /^WEBVTT\n/)
      assert.match(vtt, /\d{2}:\d{2}:\d{2}\.\d{3} --> \d{2}:\d{2}:\d{2}\.\d{3}/)
      assert.match(vtt, /Open the Money tab/)

      // Written steps Markdown
      const md = readFileSync(join(outDir, 'steps.md'), 'utf8')
      assert.match(md, /# Tạo hóa đơn bán hàng/)
      assert.match(md, /Apache-2\.0/)
      assert.match(md, /new-invoice-btn/)

      // Valid RIFF/WAVE header on synthesized dry-run audio
      const wav = readFileSync(join(outDir, result.timeline.segments[0].audioFile))
      assert.equal(wav.subarray(0, 4).toString('ascii'), 'RIFF')
      assert.equal(wav.subarray(8, 12).toString('ascii'), 'WAVE')
    } finally {
      rmSync(outDir, { recursive: true, force: true })
    }
  })
})

describe('CI guide staleness gate', () => {
  it('passes when all referenced routes and UI selectors exist, and FAILS when a selector or route drifts', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'guide-stale-'))
    try {
      const uiDir = join(tmp, 'src')
      mkdirSync(uiDir, { recursive: true })
      const pageFile = join(uiDir, 'invoices.tsx')
      writeFileSync(
        pageFile,
        `export const ROUTE = '/money/invoices'
export function InvoicesPage() {
  return (
    <div>
      <button data-testid="new-invoice-btn">New Invoice</button>
      <button data-testid="send-invoice-btn">Send Invoice</button>
    </div>
  )
}\n`,
      )

      const guide = sampleGuide()
      const { timeline } = await recordGuide(guide, { mode: 'dry-run' })

      const fresh = checkGuideStaleness({
        guides: [guide],
        sourceRoot: uiDir,
        timelinesByGuideId: { [guide.id]: timeline },
      })
      assert.equal(fresh.ok, true)
      assert.equal(fresh.stale.length, 0)

      // PLANTED UI DRIFT 1: developer renames a button's data-testid without updating the guide.
      writeFileSync(
        pageFile,
        `export const ROUTE = '/money/invoices'
export function InvoicesPage() {
  return (
    <div>
      <button data-testid="create-invoice-cta">New Invoice</button>
      <button data-testid="send-invoice-btn">Send Invoice</button>
    </div>
  )
}\n`,
      )

      const staleSelector = checkGuideStaleness({ guides: [guide], sourceRoot: uiDir })
      assert.equal(staleSelector.ok, false)
      assert.deepEqual(staleSelector.stale[0].missingSelectors, ['[data-testid="new-invoice-btn"]'])
      assert.deepEqual(staleSelector.stale[0].missingRoutes, [])

      // PLANTED UI DRIFT 2: developer renames the route without updating the guide.
      writeFileSync(
        pageFile,
        `export const ROUTE = '/billing/invoices'
export function InvoicesPage() {
  return (
    <div>
      <button data-testid="new-invoice-btn">New Invoice</button>
      <button data-testid="send-invoice-btn">Send Invoice</button>
    </div>
  )
}\n`,
      )

      const staleRoute = checkGuideStaleness({ guides: [guide], sourceRoot: uiDir })
      assert.equal(staleRoute.ok, false)
      assert.deepEqual(staleRoute.stale[0].missingRoutes, ['/money/invoices'])
    } finally {
      rmSync(tmp, { recursive: true, force: true })
    }
  })
})
