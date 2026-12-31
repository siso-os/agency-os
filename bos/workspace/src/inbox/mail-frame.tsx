// origin: siso build. A mail as its sender laid it out, sealed off: whoever wrote it is a stranger, and this page is signed in. The frame may run
// no script, send no form and go nowhere; its own rules let nothing in but its styles, and pictures from outside only once somebody asked for
// them, because loading one tells the sender that the mail was read. Links open in a window that knows nothing of this one.
import { useRef } from 'react'
import { useFrameHeight } from './use-frame-height.ts'

/** Words alone read better as words, in our own letters and in the dark. */
export const laidOut = (html: string) => /<(?:table|img|a|ul|ol|h[1-6]|b|strong)\b/i.test(html)

export function MailFrame({ html, pictures, title }: { html: string; pictures: boolean; title: string }) {
  const frame = useRef<HTMLIFrameElement>(null), rules = `default-src 'none'; style-src 'unsafe-inline'; img-src data:${pictures ? ' https:' : ''}; base-uri 'none'; form-action 'none'`
  const page = `<!doctype html><html><head><meta http-equiv="content-security-policy" content="${rules}"><meta name="referrer" content="no-referrer"><base target="_blank"><style>html{color-scheme:light;background:#fff;height:auto}body{margin:0;padding:12px;height:auto;box-sizing:border-box;font:14px/1.5 system-ui,sans-serif;color:#1c1c1e;overflow-wrap:anywhere;overflow-x:auto}table{max-width:100%;border-collapse:collapse}td,th{padding:4px 8px;vertical-align:top}img{max-width:100%;height:auto}img[src=""]{display:none}</style></head><body>${html}</body></html>`
  const height = useFrameHeight(frame, 560, page)
  return <iframe ref={frame} className="ws-mail-html" title={title} sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox" srcDoc={page} style={{ blockSize: height }} />
}
