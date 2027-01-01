// origin: siso build. What was said, drawn: words, pictures, a voice note as bars, a place as a small map, a card, a file with its type.
// The talk and the drawn phone use the same drawings, each from its own side.
import { useState, type ReactNode, type MouseEvent } from 'react'
import { Camera, Check, CheckCheck, CircleAlert, Clock, Contact, FileText, Globe, Heart, Image, Mail, MapPin, MessageCircle, MessageSquare, PartyPopper, Pause, Play, Smartphone, ThumbsDown, ThumbsUp } from 'lucide-react'
import { useBox, useHouse, useOne } from '../base/box.ts'
import { FirmLogo } from '../base/firm.tsx'
import type { Kept, Turn, Wire } from '../base/model.ts'
import { clock, words } from '../base/words.ts'
import { sizeWords, useKept } from '../files/use-kept.ts'
import { shown } from '../base/phones.ts'
import { useVoice } from './use-inbox.ts'
import { laidOut, MailFrame } from './mail-frame.tsx'
import { reason } from './failed.ts'
import './inbox.css'

const useT = words(
  { sending: 'On its way', sent: 'Sent', delivered: 'Arrived', read: 'Read', failed: 'Did not go out', play: 'Play', pause: 'Pause', voice: 'Voice note', jump: 'Where in the voice note', map: 'Open the map', coming: 'Still coming', quoted: 'Quoted message', showPics: 'Show outside pictures', mail: 'Their email', auto: 'Auto-reply', unsure: 'This may not really be from them' },
  { sending: 'Đang gửi', sent: 'Đã gửi', delivered: 'Đã đến', read: 'Đã xem', failed: 'Không gửi được', play: 'Nghe', pause: 'Dừng', voice: 'Tin nhắn thoại', jump: 'Vị trí trong tin nhắn thoại', map: 'Mở bản đồ', coming: 'Đang tải', quoted: 'Phần trích dẫn', showPics: 'Hiện ảnh bên ngoài', mail: 'Thư của họ', auto: 'Thư tự động', unsure: 'Có thể không phải do họ gửi' },
)
const WIRES: Record<Wire, typeof MessageCircle> = { whatsapp: MessageCircle, messenger: MessageSquare, instagram: Camera, email: Mail, web: Globe, pretend: Smartphone }
/** The small mark of the wire, on the corner of a face or beside a word. */
export function WireMark({ wire }: { wire: Wire }) { const Icon = WIRES[wire]; if (wire === 'whatsapp') return <i className="ws-wire" data-wire={wire} aria-hidden="true"><FirmLogo name="WhatsApp" size={18} else={<Icon />} /></i>; return <i className="ws-wire" data-wire={wire} aria-hidden="true"><Icon /></i> }

export function Ticks({ state }: { state: Turn['state'] }) {
  const t = useT()
  if (!state) return null
  const Icon = state === 'sending' ? Clock : state === 'failed' ? CircleAlert : state === 'sent' ? Check : CheckCheck
  return <Icon className="ws-ticks" data-state={state} role="img" aria-label={t[state]} />
}
const minutes = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`
function Voice({ url, name }: { url: string | null; name: string }) {
  const t = useT(), { bars, long, at, on, turn, jump } = useVoice(url), go = (event: MouseEvent<HTMLElement>) => { const box = event.currentTarget.getBoundingClientRect(); jump((event.clientX - box.left) / box.width) }
  return (
    <div className="ws-voice" aria-label={name || t.voice} role="group">
      <button type="button" aria-label={on ? t.pause : t.play} disabled={!url} onClick={turn}>{on ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}</button>
      <span onClick={go} role="slider" tabIndex={0} aria-label={t.jump} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(at * 100)} onKeyDown={(event) => { const step = event.key === 'ArrowRight' ? .1 : event.key === 'ArrowLeft' ? -.1 : 0; if (step) { event.preventDefault(); jump(Math.max(0, at + step)) } }}>
        {(bars ?? Array.from({ length: 42 }, () => .12)).map((one, n, all) => <i key={n} data-on={n / all.length < at || undefined} style={{ blockSize: `${Math.max(9, one * 100)}%` }} />)}
      </span>
      <small>{long ? minutes(on || at ? at * long : long) : ''}</small>
    </div>
  )
}
/** The same throw of the dice for the same place: the streets of a place never move. */
const dice = (seed: string) => { let n = 2166136261; for (const letter of seed) n = Math.imul(n ^ letter.charCodeAt(0), 16777619); return () => { n = Math.imul(n ^ (n >>> 15), 2246822507); n ^= n >>> 13; return (n >>> 0) / 4294967296 } }
function Place({ place }: { place: NonNullable<Turn['place']> }) {
  const t = useT(), throwing = dice(`${place.lat.toFixed(3)} ${place.lng.toFixed(3)}`), some = (many: number) => Array.from({ length: many }, throwing), tilt = throwing() * 26 - 13, water = 118 + throwing() * 26
  const across = some(5).map((one, n) => n * 38 - 26 + one * 16), down = some(8).map((one, n) => n * 46 - 40 + one * 20)
  return (
    <a className="ws-place" href={`https://www.openstreetmap.org/?mlat=${place.lat}&mlon=${place.lng}#map=16/${place.lat}/${place.lng}`} target="_blank" rel="noreferrer" title={t.map}>
      <svg viewBox="0 0 280 150" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
        <g transform={`rotate(${tilt} 140 75)`}>
          {across.map((y, n) => <path key={`a${n}`} d={`M-60 ${y}H340`} data-wide={n === 2 || undefined} />)}{down.map((x, n) => <path key={`d${n}`} d={`M${x} -60V220`} data-wide={n === 4 || undefined} />)}
          <rect x={down[2]! + 8} y={across[1]! + 7} width={34} height={22} rx="5" data-green="" /><rect x={down[5]! + 8} y={across[2]! + 9} width={30} height={24} rx="5" data-green="" />
          <path d={`M-60 ${water}q70 -20 140 -4t130 -6t150 2V260H-60z`} data-water="" />
        </g>
      </svg>
      <MapPin aria-hidden="true" />
      <span><b>{place.name ?? `${place.lat.toFixed(4)}, ${place.lng.toFixed(4)}`}</b>{place.address ? <small>{place.address}</small> : null}</span>
    </a>
  )
}
function One({ file }: { file: Kept }) {
  const t = useT(), url = useKept(file, file.size > 0 || !!file.url), kind = file.type.split('/')[0]
  if (kind === 'image') return url ? <a className="ws-seen-pic" href={url} target="_blank" rel="noreferrer"><img src={url} alt={file.name} loading="lazy" /></a> : <span className="ws-seen-pic" data-coming="" aria-label={t.coming} />
  if (kind === 'audio') return <Voice url={url} name={file.name} />
  if (kind === 'video') return url ? <video className="ws-seen-pic" src={url} controls preload="metadata" aria-label={file.name} /> : <span className="ws-seen-pic" data-coming="" aria-label={t.coming} />
  return <a className="ws-a-file" href={url ?? undefined} download={file.name} aria-disabled={!url}><i aria-hidden="true"><FileText /><b>{(file.name.split('.').at(-1) ?? '').slice(0, 4)}</b></i><span><b>{file.name}</b><small>{file.size ? sizeWords(file.size) : t.coming}</small></span></a>
}
function File({ id }: { id: string }) { const file = useOne('file', id); return file && !file.bin ? <One file={file} /> : null }

/** A heart they put on it is drawn as ours; what we have no drawing for stays what they chose. */
const MARKS: [RegExp, typeof Heart, string][] = [[/^(❤|♥|💙|💚|🧡|💛|💜|😍|🥰)/u, Heart, 'crit'], [/^👍/u, ThumbsUp, 'action'], [/^👎/u, ThumbsDown, 'warn'], [/^(🎉|🥳)/u, PartyPopper, 'warn']]
function Mark({ mark }: { mark: string }) { const found = MARKS.find(([test]) => test.test(mark)), Icon = found?.[1]; return <i className="ws-put" style={{ color: found ? `var(--sys-${found[2]}-ink, var(--sys-action))` : undefined }} role="img" aria-label={mark}>{Icon ? <Icon aria-hidden="true" /> : mark}</i> }
const linked = (text: string): ReactNode[] => text.split(/(https?:\/\/[^\s]+)/).map((one, n) => (/^https?:\/\//.test(one) ? <a key={n} href={one} target="_blank" rel="noreferrer">{one.replace(/^https?:\/\/(www\.)?/, '')}</a> : one))

/** `side` is where it stands: `mine` for whoever looks. `answers` is what it answers, in a line. */
export function Bubble({ turn, side, first, last, answers, says, state, children }: { turn: Turn; side: 'mine' | 'theirs' | 'note'; first?: boolean; last?: boolean; answers?: string; /** Words with names in them, already drawn. */ says?: ReactNode; state?: Turn['state']; children?: ReactNode }) {
  const box = useBox(), { lang } = useHouse(), t = useT(), [picsOn, setPicsOn] = useState(false), bare = !turn.words && !turn.card && (turn.files?.length === 1 || !!turn.place)
  const htmlShown = !turn.html || !laidOut(turn.html) ? undefined : picsOn ? turn.html.replace(/data-blocked-src="([^"]+)"\s*src=""/g, 'src="$1"') : turn.html
  return (
    <div className="ws-bubble" data-side={side} data-first={first || undefined} data-last={last || undefined} data-bare={bare || undefined} data-failed={turn.state === 'failed' || undefined}>
      {answers ? <blockquote>{answers}</blockquote> : null}
      {turn.unsure ? <small className="ws-mail-unsure" role="note">{t.unsure}</small> : null}
      {turn.auto ? <small className="ws-mail-auto">{t.auto}</small> : null}
      {turn.files?.map((id) => <File key={id} id={id} />)}
      {turn.place ? <Place place={turn.place} /> : null}
      {turn.card?.map((one) => <span key={`${one.name}${one.phone}`} className="ws-card-of"><Contact aria-hidden="true" /><span><b>{one.name}</b>{one.phone ? <a href={`tel:+${one.phone}`}>{shown(one.phone)}</a> : null}</span></span>)}
      {turn.brief ? says : htmlShown ? <MailFrame html={htmlShown} pictures={picsOn} title={t.mail} /> : turn.words ? <p>{says ?? linked(turn.words)}</p> : null}
      {turn.remoteImages && !picsOn ? <button type="button" className="ws-mail-pics" onClick={() => setPicsOn(true)}><Image aria-hidden="true" />{t.showPics} ({turn.remoteImages})</button> : null}
      {turn.quoted ? <details className="ws-mail-quote"><summary>{t.quoted}</summary><p>{turn.quoted}</p></details> : null}
      <time dateTime={new Date(turn.at).toISOString()}>{clock(turn.at)}<Ticks state={state} /></time>
      {turn.mark ? <Mark mark={turn.mark} /> : null}
      {turn.state === 'failed' && side === 'mine' ? <small className="ws-not-gone">{reason(turn, box.one('thread', turn.thread), lang)}{children}</small> : null}
    </div>
  )
}
