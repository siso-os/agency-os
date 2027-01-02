// origin: siso build. Commercial-safe pluggable TTS adapter for Agency OS guide-recorder.
// Allows ONLY vetted commercial-safe engines (VieNeu-TTS Apache-2.0, Kokoro Apache-2.0, Piper MIT, ElevenLabs Commercial API)
// and FAILS CLOSED on personal-use-only OS system voices (macOS say, Linh, Samantha, Siri, SAPI, etc.).
import { createHash } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

/** Registry of approved commercial-safe TTS engines. */
export const APPROVED_TTS_ENGINES = Object.freeze({
  'vieneu-tts': Object.freeze({
    id: 'vieneu-tts',
    name: 'VieNeu-TTS',
    license: 'Apache-2.0',
    commercialAllowed: true,
    languages: ['vi', 'en'],
    defaultVoice: 'vieneu-neutral-vi',
  }),
  kokoro: Object.freeze({
    id: 'kokoro',
    name: 'Kokoro-82M',
    license: 'Apache-2.0',
    commercialAllowed: true,
    languages: ['en', 'ja', 'zh', 'es', 'fr'],
    defaultVoice: 'af_heart',
  }),
  piper: Object.freeze({
    id: 'piper',
    name: 'Piper TTS',
    license: 'MIT',
    commercialAllowed: true,
    languages: ['en', 'vi', 'de', 'fr', 'es'],
    defaultVoice: 'en_US-lessac-medium',
  }),
  elevenlabs: Object.freeze({
    id: 'elevenlabs',
    name: 'ElevenLabs Commercial API',
    license: 'Commercial-API',
    commercialAllowed: true,
    languages: ['en', 'vi', 'multi'],
    defaultVoice: 'studio-narrator',
  }),
})

/** Explicitly forbidden OS/personal-use TTS engines (fail-closed). */
export const FORBIDDEN_OS_ENGINES = Object.freeze(
  new Set([
    'say',
    'macos-say',
    'macos_say',
    'mac-say',
    '/usr/bin/say',
    'apple-tts',
    'apple-speech',
    'avspeech',
    'nsspeechsynthesizer',
    'os-tts',
    'system-tts',
    'sapi',
    'windows-tts',
    'win-tts',
    'speech-dispatcher',
    'spd-say',
  ]),
)

/** Explicitly forbidden personal-use-only OS system voices (macOS / Apple / Windows built-in voices). */
export const FORBIDDEN_OS_VOICES = Object.freeze(
  new Set([
    'linh',
    'samantha',
    'alex',
    'victoria',
    'karen',
    'daniel',
    'moira',
    'tessa',
    'siri',
    'fred',
    'whisper',
    'allison',
    'ava',
    'zoe',
    'nicky',
    'aaron',
    'microsoft zira',
    'microsoft david',
    'microsoft mark',
    'microsoft an',
    'microsoft aria',
    'apple linh',
    'apple samantha',
    'com.apple.speech',
    'com.apple.voice',
  ]),
)

const ALLOWED_LICENSES = new Set(['apache-2.0', 'mit', 'bsd-2-clause', 'bsd-3-clause', 'commercial-api'])
const FORBIDDEN_LICENSE_RE = /(?:personal|non[- ]?commercial|cc-by-nc|proprietary[- ]?os|gpl|agpl|lgpl|unknown)/i

export class ForbiddenVoiceLicenseError extends Error {
  constructor(message, details = {}) {
    super(message)
    this.name = 'ForbiddenVoiceLicenseError'
    this.code = 'FORBIDDEN_VOICE_LICENSE'
    this.details = details
  }
}

function normalizeToken(value) {
  return String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
}

/**
 * Fail-closed licence guard.
 * Refuses personal-use OS engines (`macOS say`, `sapi`, etc.), personal-use OS voices (`Linh`, `Samantha`, `Siri`, etc.),
 * unapproved/unknown engines, and non-commercial or copyleft licences.
 */
export function assertCommercialSafeTts({ engine, voice, license } = {}) {
  const normEngine = normalizeToken(engine)
  const normVoice = normalizeToken(voice)

  if (!normEngine) {
    throw new ForbiddenVoiceLicenseError(
      'TTS engine is required; refusing implicit OS/system voice fallback.',
      { engine, voice },
    )
  }

  if (
    FORBIDDEN_OS_ENGINES.has(normEngine) ||
    /\b(?:macos|apple|darwin|sapi|windows)\b.*\b(?:say|tts|speech|voice)\b/.test(normEngine) ||
    normEngine.endsWith('/say')
  ) {
    throw new ForbiddenVoiceLicenseError(
      `Refusing personal-use OS TTS engine "${engine}". Use an approved commercial-safe engine (${Object.keys(APPROVED_TTS_ENGINES).join(', ')}).`,
      { engine, voice, reason: 'forbidden_os_engine' },
    )
  }

  if (normVoice) {
    for (const forbidden of FORBIDDEN_OS_VOICES) {
      if (
        normVoice === forbidden ||
        normVoice.startsWith(`${forbidden} (`) ||
        normVoice.startsWith(`${forbidden}:`) ||
        normVoice.includes(`com.apple.voice`) ||
        normVoice.includes(`com.apple.speech`)
      ) {
        throw new ForbiddenVoiceLicenseError(
          `Refusing personal-use OS system voice "${voice}". System voices are forbidden for commercial guides.`,
          { engine, voice, reason: 'forbidden_os_voice' },
        )
      }
    }
  }

  const spec = APPROVED_TTS_ENGINES[normEngine]
  if (!spec) {
    throw new ForbiddenVoiceLicenseError(
      `Unapproved TTS engine "${engine}". Approved commercial-safe engines: ${Object.keys(APPROVED_TTS_ENGINES).join(', ')}.`,
      { engine, voice, reason: 'unapproved_engine' },
    )
  }

  const effectiveLicense = license ? String(license).trim() : spec.license
  if (FORBIDDEN_LICENSE_RE.test(effectiveLicense) || !ALLOWED_LICENSES.has(normalizeToken(effectiveLicense))) {
    throw new ForbiddenVoiceLicenseError(
      `Refusing non-commercial or unapproved TTS licence "${effectiveLicense}" for engine "${engine}".`,
      { engine, voice, license: effectiveLicense, reason: 'forbidden_license' },
    )
  }

  return {
    engine: spec.id,
    name: spec.name,
    license: spec.license,
    voice: String(voice ?? '').trim() || spec.defaultVoice,
  }
}

/** Generate a valid minimal PCM WAV buffer of `durationMs` silence for deterministic dry-run / CI runs. */
export function buildSilentWav(durationMs, sampleRate = 16_000) {
  const numSamples = Math.max(1, Math.round((durationMs / 1000) * sampleRate))
  const dataBytes = numSamples * 2 // 16-bit mono PCM
  const buf = Buffer.alloc(44 + dataBytes)
  buf.write('RIFF', 0)
  buf.writeUInt32LE(36 + dataBytes, 4)
  buf.write('WAVE', 8)
  buf.write('fmt ', 12)
  buf.writeUInt32LE(16, 16) // PCM fmt chunk size
  buf.writeUInt16LE(1, 20) // PCM format
  buf.writeUInt16LE(1, 22) // mono
  buf.writeUInt32LE(sampleRate, 24)
  buf.writeUInt32LE(sampleRate * 2, 28) // byte rate
  buf.writeUInt16LE(2, 32) // block align
  buf.writeUInt16LE(16, 34) // bits per sample
  buf.write('data', 36)
  buf.writeUInt32LE(dataBytes, 40)
  return buf
}

/** Estimate spoken narration duration in ms (~150 wpm, minimum 1200ms). */
export function estimateSpeechDurationMs(text, rate = 1.0) {
  const words = String(text ?? '').trim().split(/\s+/).filter(Boolean).length
  const safeRate = Number.isFinite(rate) && rate > 0.25 && rate <= 3 ? rate : 1
  const raw = Math.round(((words / 150) * 60_000) / safeRate)
  return Math.max(1_200, raw)
}

/**
 * Create a commercial-safe TTS adapter.
 * Validates engine/voice/licence fail-closed on creation AND on every synthesize call.
 */
export function createTtsAdapter({
  engine,
  voice,
  license,
  mode = 'dry-run',
  synthesizeFn,
  commandRunner = execFileAsync,
  apiKey,
  endpoint,
} = {}) {
  const verified = assertCommercialSafeTts({ engine, voice, license })

  return {
    engine: verified.engine,
    voice: verified.voice,
    license: verified.license,
    async synthesize({ text, voice: stepVoice, lang = 'en', rate = 1.0 } = {}) {
      const checked = assertCommercialSafeTts({
        engine: verified.engine,
        voice: stepVoice ?? verified.voice,
        license: verified.license,
      })
      const cleanText = String(text ?? '').trim()
      if (!cleanText) throw new Error('Narration text must be non-empty')

      if (typeof synthesizeFn === 'function') {
        const custom = await synthesizeFn({
          engine: checked.engine,
          voice: checked.voice,
          license: checked.license,
          text: cleanText,
          lang,
          rate,
        })
        const bytes = Buffer.isBuffer(custom.audioBytes) ? custom.audioBytes : Buffer.from(custom.audioBytes ?? [])
        return {
          engine: checked.engine,
          voice: checked.voice,
          license: checked.license,
          format: custom.format ?? 'wav',
          durationMs: custom.durationMs ?? estimateSpeechDurationMs(cleanText, rate),
          audioBytes: bytes,
          sha256: createHash('sha256').update(bytes).digest('hex'),
        }
      }

      if (mode === 'dry-run') {
        const durationMs = estimateSpeechDurationMs(cleanText, rate)
        const bytes = buildSilentWav(durationMs)
        return {
          engine: checked.engine,
          voice: checked.voice,
          license: checked.license,
          format: 'wav',
          durationMs,
          audioBytes: bytes,
          sha256: createHash('sha256').update(bytes).digest('hex'),
        }
      }

      if (checked.engine === 'elevenlabs') {
        const key = apiKey ?? process.env.ELEVENLABS_API_KEY
        if (!key) throw new Error('ELEVENLABS_API_KEY is required for live elevenlabs synthesis')
        const base = (endpoint ?? 'https://api.elevenlabs.io/v1').replace(/\/$/, '')
        const res = await fetch(`${base}/text-to-speech/${encodeURIComponent(checked.voice)}`, {
          method: 'POST',
          headers: { 'xi-api-key': key, 'content-type': 'application/json', accept: 'audio/mpeg' },
          body: JSON.stringify({ text: cleanText, model_id: 'eleven_multilingual_v2' }),
        })
        if (!res.ok) throw new Error(`ElevenLabs synthesis failed with HTTP ${res.status}`)
        const bytes = Buffer.from(await res.arrayBuffer())
        return {
          engine: checked.engine,
          voice: checked.voice,
          license: checked.license,
          format: 'mp3',
          durationMs: estimateSpeechDurationMs(cleanText, rate),
          audioBytes: bytes,
          sha256: createHash('sha256').update(bytes).digest('hex'),
        }
      }

      // Open-source local CLI engines: kokoro, vieneu-tts, piper
      const cliBin = checked.engine === 'vieneu-tts' ? 'vieneu-tts' : checked.engine === 'kokoro' ? 'kokoro-tts' : 'piper'
      const { stdout } = await commandRunner(cliBin, ['--voice', checked.voice, '--lang', lang, '--text', cleanText], {
        encoding: 'buffer',
        maxBuffer: 25 * 1024 * 1024,
      })
      const bytes = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout)
      return {
        engine: checked.engine,
        voice: checked.voice,
        license: checked.license,
        format: 'wav',
        durationMs: estimateSpeechDurationMs(cleanText, rate),
        audioBytes: bytes,
        sha256: createHash('sha256').update(bytes).digest('hex'),
      }
    },
  }
}
