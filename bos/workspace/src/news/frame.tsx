// origin: siso build. The letter exactly as it leaves: the mail itself, in a frame that runs nothing and goes nowhere.
import { useRef } from 'react'
import { useFrameHeight } from '../inbox/use-frame-height.ts'

export function LetterFrame({ html, title }: { html: string; title: string }) {
  const frame = useRef<HTMLIFrameElement>(null), page = html.replace('<head>', `<head><meta http-equiv="content-security-policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src 'self' blob: data: https:; base-uri 'none'; form-action 'none'"><base target="_blank">`), height = useFrameHeight(frame, 4_000, page)
  return <iframe ref={frame} className="nl-mail" title={title} sandbox="allow-same-origin" srcDoc={page} style={{ blockSize: height }} />
}
