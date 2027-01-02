#!/usr/bin/env node
// origin: siso build. Declarative script-to-video guide recorder for Agency OS.
// Turns a declarative guide JSON script into written steps (steps.md), WebVTT captions (captions.vtt),
// and a narrated audio/video timeline (timeline.json + per-step audio segments) using commercial-safe TTS engines.
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { assertCommercialSafeTts, createTtsAdapter } from './tts-adapter.mjs'

const SELF = fileURLToPath(import.meta.url)

export function formatVttTimestamp(ms) {
  const clamped = Math.max(0, Math.round(ms))
  const hours = Math.floor(clamped / 3_600_000)
  const minutes = Math.floor((clamped % 3_600_000) / 60_000)
  const seconds = Math.floor((clamped % 60_000) / 1_000)
  const millis = clamped % 1_000
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${String(millis).padStart(3, '0')}`
}

export function collectScriptReferences(script) {
  const routes = new Set()
  const selectors = new Set()
  if (typeof script.route === 'string' && script.route.trim()) routes.add(script.route.trim())
  for (const step of script.steps ?? []) {
    if (typeof step.route === 'string' && step.route.trim()) routes.add(step.route.trim())
    if (typeof step.selector === 'string' && step.selector.trim()) selectors.add(step.selector.trim())
    if (Array.isArray(step.selectors)) {
      for (const s of step.selectors) {
        if (typeof s === 'string' && s.trim()) selectors.add(s.trim())
      }
    }
  }
  return {
    routes: [...routes].sort(),
    selectors: [...selectors].sort(),
  }
}

export function fingerprintReferences(refs) {
  return createHash('sha256')
    .update(JSON.stringify({ routes: [...refs.routes].sort(), selectors: [...refs.selectors].sort() }))
    .digest('hex')
    .slice(0, 16)
}

/** Validate a declarative guide script and enforce commercial-safe TTS licence checks up front. */
export function validateGuideScript(script) {
  if (!script || typeof script !== 'object') throw new Error('Guide script must be a JSON object')
  if (!script.id || typeof script.id !== 'string') throw new Error('Guide script requires string "id"')
  if (!script.title || typeof script.title !== 'string') throw new Error('Guide script requires string "title"')
  if (!Array.isArray(script.steps) || script.steps.length === 0) {
    throw new Error('Guide script requires a non-empty "steps" array')
  }

  const tts = assertCommercialSafeTts(script.tts ?? {})

  for (const [idx, step] of script.steps.entries()) {
    if (!step || typeof step !== 'object') throw new Error(`Step ${idx + 1} must be an object`)
    if (!step.id || typeof step.id !== 'string') throw new Error(`Step ${idx + 1} requires string "id"`)
    if (!step.narration || typeof step.narration !== 'string' || !step.narration.trim()) {
      throw new Error(`Step "${step.id}" requires non-empty "narration"`)
    }
    if (!step.action || typeof step.action !== 'string') {
      throw new Error(`Step "${step.id}" requires string "action"`)
    }
    if (step.voice) {
      assertCommercialSafeTts({ engine: tts.engine, voice: step.voice, license: tts.license })
    }
  }

  return { tts, references: collectScriptReferences(script) }
}

/** Render a WebVTT captions file from timeline segments. */
export function buildWebVtt(segments) {
  const lines = ['WEBVTT', '']
  for (const seg of segments) {
    lines.push(String(seg.index))
    lines.push(`${formatVttTimestamp(seg.startMs)} --> ${formatVttTimestamp(seg.endMs)}`)
    lines.push(seg.caption)
    lines.push('')
  }
  return lines.join('\n')
}

/** Render a written Markdown walkthrough from the guide script and generated timeline. */
export function buildWrittenStepsMarkdown(script, timeline) {
  const lines = [
    `# ${script.title}`,
    '',
    `- **Guide ID:** \`${script.id}\``,
    `- **Language:** \`${script.lang ?? 'en'}\``,
    `- **Narrator:** ${timeline.tts.engine} (${timeline.tts.license}) — voice \`${timeline.tts.voice}\``,
    `- **Duration:** ${formatVttTimestamp(timeline.totalDurationMs)}`,
    '',
    '## Steps',
    '',
  ]
  for (const seg of timeline.segments) {
    const loc = seg.route ? ` on \`${seg.route}\`` : ''
    const sel = seg.selectors.length ? ` (${seg.selectors.map((s) => `\`${s}\``).join(', ')})` : ''
    lines.push(`${seg.index}. **[${formatVttTimestamp(seg.startMs)}]** ${seg.action}${loc}${sel}`)
    lines.push(`   ${seg.narration}`)
    lines.push('')
  }
  return lines.join('\n')
}

/**
 * Compile a declarative guide script into written steps, WebVTT captions, audio assets, and a video timeline.
 */
export async function recordGuide(script, opts = {}) {
  const { tts: verifiedTts, references } = validateGuideScript(script)
  const adapter =
    opts.adapter ??
    createTtsAdapter({
      engine: verifiedTts.engine,
      voice: verifiedTts.voice,
      license: verifiedTts.license,
      mode: opts.mode ?? 'dry-run',
      synthesizeFn: opts.synthesizeFn,
    })

  // Re-verify adapter identity even if caller injected a custom adapter object.
  const checkedAdapter = assertCommercialSafeTts({
    engine: adapter.engine,
    voice: adapter.voice,
    license: adapter.license,
  })

  const segments = []
  const audioAssets = []
  let cursorMs = 0

  for (const [idx, step] of script.steps.entries()) {
    const audio = await adapter.synthesize({
      text: step.narration,
      voice: step.voice ?? checkedAdapter.voice,
      lang: script.lang ?? 'en',
      rate: step.rate ?? script.rate ?? 1.0,
    })
    const pauseMs = Number.isFinite(step.pauseMs) && step.pauseMs >= 0 ? Math.round(step.pauseMs) : 400
    const startMs = cursorMs
    const endMs = startMs + audio.durationMs
    cursorMs = endMs + pauseMs

    const stepSelectors = [
      ...(typeof step.selector === 'string' && step.selector.trim() ? [step.selector.trim()] : []),
      ...(Array.isArray(step.selectors) ? step.selectors.map((s) => String(s).trim()).filter(Boolean) : []),
    ]
    const audioFile = `audio/${String(idx + 1).padStart(2, '0')}-${step.id}.${audio.format}`
    audioAssets.push({ file: audioFile, bytes: audio.audioBytes })

    segments.push({
      index: idx + 1,
      id: step.id,
      route: step.route ?? script.route ?? '',
      selectors: stepSelectors,
      action: step.action,
      narration: step.narration.trim(),
      caption: (step.caption ?? step.narration).trim(),
      startMs,
      endMs,
      durationMs: audio.durationMs,
      pauseMs,
      audioFile,
      audioSha256: audio.sha256,
    })
  }

  const timeline = {
    version: 1,
    guideId: script.id,
    title: script.title,
    lang: script.lang ?? 'en',
    tts: {
      engine: checkedAdapter.engine,
      voice: checkedAdapter.voice,
      license: checkedAdapter.license,
    },
    totalDurationMs: cursorMs,
    references,
    referenceFingerprint: fingerprintReferences(references),
    segments,
  }

  const captionsVtt = buildWebVtt(segments)
  const stepsMarkdown = buildWrittenStepsMarkdown(script, timeline)

  if (opts.outDir) {
    mkdirSync(join(opts.outDir, 'audio'), { recursive: true })
    writeFileSync(join(opts.outDir, 'steps.md'), stepsMarkdown, 'utf8')
    writeFileSync(join(opts.outDir, 'captions.vtt'), captionsVtt, 'utf8')
    writeFileSync(join(opts.outDir, 'timeline.json'), JSON.stringify(timeline, null, 2) + '\n', 'utf8')
    for (const asset of audioAssets) {
      writeFileSync(join(opts.outDir, asset.file), asset.bytes)
    }
  }

  return { timeline, captionsVtt, stepsMarkdown, audioAssets }
}

async function main(argv) {
  const getArg = (flag) => {
    const i = argv.indexOf(flag)
    return i >= 0 ? argv[i + 1] : undefined
  }
  const scriptPath = getArg('--script')
  const outDir = getArg('--out')
  const live = argv.includes('--live')
  if (!scriptPath) {
    console.error('Usage: node record.mjs --script <guide.json> [--out <dir>] [--live]')
    process.exit(2)
  }
  const script = JSON.parse(readFileSync(scriptPath, 'utf8'))
  const result = await recordGuide(script, { outDir, mode: live ? 'live' : 'dry-run' })
  console.log(
    `guide-recorder: recorded "${result.timeline.guideId}" (${result.timeline.segments.length} steps, ${formatVttTimestamp(result.timeline.totalDurationMs)}, engine=${result.timeline.tts.engine}/${result.timeline.tts.license})`,
  )
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(SELF)) {
  main(process.argv.slice(2)).catch((err) => {
    console.error(`FAIL guide-recorder: ${err.message}`)
    process.exit(1)
  })
}
