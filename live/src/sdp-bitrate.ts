// origin: siso build. SDP bitrate cap/floor rewriter for WebRTC/WHIP ingest streams (zero runtime deps).

export interface SdpBitrateOptions {
  /** Target video bitrate in kbps (e.g., 2500). */
  maxKbps: number
  /** Optional minimum video bitrate hint in kbps. */
  minKbps?: number
  /** Optional starting bitrate hint in kbps. */
  startKbps?: number
  /** Optional audio bitrate cap in kbps. */
  audioMaxKbps?: number
}

function clampKbps(value: number, fallback: number): number {
  if (!Number.isFinite(value) || value <= 0) return fallback
  return Math.max(64, Math.min(50_000, Math.round(value)))
}

function upsertFmtpParams(line: string, additions: Record<string, number>): string {
  const match = /^a=fmtp:(\d+)\s*(.*)$/.exec(line)
  if (!match) return line
  const pt = match[1]!
  const raw = match[2]!.trim()
  const parts = raw ? raw.split(';').map((one) => one.trim()).filter(Boolean) : []
  const map = new Map<string, string>()
  for (const part of parts) {
    const eq = part.indexOf('=')
    if (eq < 0) map.set(part, '')
    else map.set(part.slice(0, eq).trim(), part.slice(eq + 1).trim())
  }
  for (const [key, val] of Object.entries(additions)) map.set(key, String(val))
  const joined = [...map.entries()].map(([k, v]) => (v === '' ? k : `${k}=${v}`)).join(';')
  return `a=fmtp:${pt} ${joined}`
}

/** Rewrite an SDP string with explicit video/audio bandwidth caps and codec bitrate hints. */
export function applySdpBitrate(sdp: string, options: SdpBitrateOptions): string {
  const eol = sdp.includes('\r\n') ? '\r\n' : '\n'
  const maxKbps = clampKbps(options.maxKbps, 2500)
  const minKbps = options.minKbps !== undefined ? Math.min(maxKbps, clampKbps(options.minKbps, 300)) : undefined
  const startKbps = options.startKbps !== undefined ? Math.min(maxKbps, Math.max(minKbps ?? 64, clampKbps(options.startKbps, maxKbps))) : undefined
  const audioMaxKbps = options.audioMaxKbps !== undefined ? Math.max(16, Math.min(512, Math.round(options.audioMaxKbps))) : undefined

  const lines = sdp.split(/\r?\n/)
  const out: string[] = []
  let section: 'none' | 'video' | 'audio' | 'other' = 'none'
  let videoBWritten = false
  let audioBWritten = false

  const flushVideoBandwidth = () => {
    if (section === 'video' && !videoBWritten) {
      out.push(`b=AS:${maxKbps}`)
      out.push(`b=TIAS:${maxKbps * 1000}`)
      videoBWritten = true
    }
    if (section === 'audio' && audioMaxKbps !== undefined && !audioBWritten) {
      out.push(`b=AS:${audioMaxKbps}`)
      audioBWritten = true
    }
  }

  for (const line of lines) {
    if (line.startsWith('m=')) {
      flushVideoBandwidth()
      if (line.startsWith('m=video')) {
        section = 'video'
        videoBWritten = false
      } else if (line.startsWith('m=audio')) {
        section = 'audio'
        audioBWritten = false
      } else {
        section = 'other'
      }
      out.push(line)
      continue
    }

    if (section === 'video' && (line.startsWith('b=AS:') || line.startsWith('b=TIAS:'))) {
      continue
    }
    if (section === 'audio' && audioMaxKbps !== undefined && line.startsWith('b=AS:')) {
      continue
    }

    if (section === 'video' && line.startsWith('c=')) {
      out.push(line)
      flushVideoBandwidth()
      continue
    }
    if (section === 'audio' && audioMaxKbps !== undefined && line.startsWith('c=')) {
      out.push(line)
      flushVideoBandwidth()
      continue
    }

    if (section === 'video' && line.startsWith('a=fmtp:')) {
      const hints: Record<string, number> = { 'x-google-max-bitrate': maxKbps }
      if (minKbps !== undefined) hints['x-google-min-bitrate'] = minKbps
      if (startKbps !== undefined) hints['x-google-start-bitrate'] = startKbps
      out.push(upsertFmtpParams(line, hints))
      continue
    }

    if (section === 'audio' && audioMaxKbps !== undefined && line.startsWith('a=fmtp:')) {
      out.push(upsertFmtpParams(line, { maxaveragebitrate: audioMaxKbps * 1000 }))
      continue
    }

    out.push(line)
  }

  flushVideoBandwidth()
  return out.join(eol)
}

/** Read the configured video `b=AS:` cap in kbps from an SDP string, if present. */
export function readVideoMaxKbps(sdp: string): number | null {
  let inVideo = false
  for (const line of sdp.split(/\r?\n/)) {
    if (line.startsWith('m=')) {
      inVideo = line.startsWith('m=video')
      continue
    }
    if (inVideo && line.startsWith('b=AS:')) {
      const parsed = Number(line.slice(5).trim())
      return Number.isFinite(parsed) && parsed > 0 ? parsed : null
    }
  }
  return null
}
