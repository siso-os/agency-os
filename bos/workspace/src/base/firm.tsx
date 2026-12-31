// origin: siso build. The real logo of a firm somebody has an account, a channel or a parcel with, on white. Where we have none, what stood there before.
import { useEffect, useState, type ReactNode } from 'react'
import './firm.css'

/** A name of theirs, and whose logo it wears. */
const SAME: Readonly<Record<string, string>> = { chatgpt: 'openai', codex: 'openai', anthropic: 'claude', claudecode: 'claude', microsoft365: 'microsoft', office365: 'microsoft', microsoftoutlook: 'outlook', microsoftteams: 'teams', twitter: 'x', googlemail: 'gmail', metaads: 'meta', metabusiness: 'meta', zalooa: 'zalo', fb: 'facebook', ig: 'instagram', tiktokshop: 'tiktok', youtubestudio: 'youtube', googledocs: 'googledrive', googleworkspace: 'google', googlecloudplatform: 'googlecloud' }
/** Also everyday words. "Apple Orchard" and "Line dancing" are no firm of theirs, so these count only alone. */
const WORDS_TOO = new Set(['apple', 'line', 'x', 'notion', 'slack', 'stripe', 'meta', 'zoom', 'teams', 'outlook', 'canva', 'claude', 'gemini', 'discord', 'messenger'])
/** Sites whose first word is not the firm. */
const SITES: Readonly<Record<string, string>> = { 'mail.google.com': 'gmail', 'calendar.google.com': 'googlecalendar', 'drive.google.com': 'googledrive', 'ads.google.com': 'googleads', 'analytics.google.com': 'googleanalytics', 'console.cloud.google.com': 'googlecloud', 'meet.google.com': 'googlemeet', 'studio.youtube.com': 'youtube', 'chatgpt.com': 'openai', 'claude.ai': 'claude', 'frame.io': 'frameio', 'business.facebook.com': 'meta', 'zalo.me': 'zalo' }

const siteOf = (url?: string) => { try { return url ? new URL(/^[a-z]+:/i.test(url) ? url : `https://${url}`).hostname.replace(/^www\./, '') : '' } catch { return '' } }
/** Whose logo this is, by its web address or else its name: "Google Ads, Paper Moon" is Google Ads. */
export function firmOf(name: string, has: (id: string) => boolean, url?: string): string | undefined {
  const site = siteOf(url), known = (id: string | undefined) => (id && has(SAME[id] ?? id) ? SAME[id] ?? id : undefined), at = site.split('.')
  const by = SITES[site] ?? (at.length > 1 && !site.endsWith('.example') ? at[at.length - (at.at(-2)!.length < 4 && at.length > 2 ? 3 : 2)] : undefined)
  if (known(by)) return known(by)
  const words = name.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean)
  for (let n = words.length; n > 0; n--) { const id = words.slice(0, n).join(''); if (known(id) && (n === words.length || !WORDS_TOO.has(id))) return known(id) }
}

let had: Readonly<Record<string, string>> | undefined
const fetchAll = () => import('./firm-logos.ts').then((one) => (had = one.LOGOS))
/** `else`: what stands here for a firm without a logo of ours, such as a key or the first letter. */
export function FirmLogo({ name, url, size = 40, else: other = null }: { name: string; url?: string; size?: number; else?: ReactNode }) {
  const [all, setAll] = useState(had)
  useEffect(() => { if (!all) { let here = true; void fetchAll().then((got) => { if (here) setAll(got) }, () => { if (here) setAll({}) }); return () => { here = false } } }, [all])
  const id = all && firmOf(name, (one) => one in all, url)
  if (all && !id) return other
  return <i className="ws-firm" style={{ inlineSize: size, blockSize: size }} aria-hidden="true">{id ? <img src={`data:image/svg+xml,${encodeURIComponent(all[id]!)}`} alt="" draggable={false} /> : null}</i>
}
