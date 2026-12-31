// origin: siso build. A link as a card: the picture, the title and whose site it is. A film plays where it stands.
import { useState, type ReactNode } from 'react'
import { ArrowUpRight, Play, X } from 'lucide-react'
import { words } from '../base/words.ts'
import { endOf, linksIn, siteOf } from './look.ts'
import { useLinked, useRests } from './use-linked.ts'
import './links.css'

const useT = words({ play: 'Play', away: 'No card' }, { play: 'Phát', away: 'Bỏ thẻ' })
/** `small` keeps it to one row. `title` is what somebody called it. Without a card to show it draws nothing, unless it `stays`: on a page,
 *  where only a film stands on top and any other picture beside its words. */
export function LinkCard({ url, title, small, stays, onDrop }: { url: string; title?: string; small?: boolean; stays?: boolean; onDrop?: () => void }) {
  const said = useLinked(url), t = useT(), [plays, setPlays] = useState(false), [bad, setBad] = useState(false), [plain, setPlain] = useState(false)
  if (said === null && !stays) return null
  const site = said?.site ?? siteOf(url), name = title || said?.title || endOf(url), picture = bad ? undefined : said?.picture, wide = !small && !!picture && !!(stays ? said?.plays : said?.wide)
  const away = { href: url, target: '_blank', rel: 'noopener noreferrer', draggable: false } as const
  // A dot for counting visits is no picture.
  const show = (pic: string) => <img src={pic} alt="" loading="lazy" draggable={false} onError={() => setBad(true)} onLoad={(event) => { if (event.currentTarget.naturalWidth < 48) setBad(true) }} />
  return (
    <div className="ws-ln" data-wide={wide || undefined} data-film={(wide && said!.plays) || undefined} data-page={stays || undefined} data-waits={said === undefined || undefined}>
      {wide ? <div className="ws-ln-pic">
        {plays ? <iframe src={said!.plays} title={name} allow="autoplay; fullscreen; encrypted-media; picture-in-picture" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen /> : <a {...away} tabIndex={-1} aria-hidden="true">{show(picture)}</a>}
        {said!.plays && !plays ? <button type="button" aria-label={`${t.play}: ${name}`} onClick={() => setPlays(true)}><Play aria-hidden="true" /></button> : null}
      </div> : null}
      <a className="ws-ln-says" {...away}>
        <span><small>{said?.icon && !plain ? <img src={said.icon} alt="" onError={() => setPlain(true)} /> : <i aria-hidden="true">{site[0]}</i>}{site}</small>{said === undefined && !title ? <s /> : <b>{name}</b>}{said?.line ? <em>{said.line}</em> : null}</span>
        {!wide && picture ? show(picture) : null}<ArrowUpRight aria-hidden="true" />
      </a>
      {onDrop ? <button type="button" className="ws-ln-drop" aria-label={t.away} title={t.away} onClick={onDrop}><X aria-hidden="true" /></button> : null}
    </div>
  )
}
/** Those to pages of this workspace are named in the words already. */
const outsideIn = (text: string, most?: number) => linksIn(text, most).filter((one) => !one.startsWith(`${location.origin}/`))
/** What was said, and the links in it as cards under it. A link said without a word is only its card. */
export function WithLinks({ text, children }: { text: string; children: ReactNode }) {
  const all = outsideIn(text), alone = all[0] === text.trim(), said = useLinked(alone ? all[0] : undefined)
  return <>{alone && said !== null ? null : children}{all.length ? <div className="ws-lns">{all.map((one) => <LinkCard key={one} url={one} small={all.length > 1} />)}</div> : null}</>
}
/** Above the line you write on: the card that will go with it. */
export function LinkToSend({ text, onDrop }: { text: string; onDrop: () => void }) {
  const url = useRests(outsideIn(text, 1)[0]); return url ? <div className="ws-ln-send"><LinkCard key={url} url={url} small onDrop={onDrop} /></div> : null
}
