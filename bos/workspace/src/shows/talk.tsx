// origin: siso build. Unified talk & gifts stream: 5s gift+chat join, xN repeat giver streaks, folded burst banner,
// returning supporter crest, masked blocked words, optional translated line, and held spam/prompt-injection drawer.
import { useState } from 'react'
import { Shield, ShieldAlert } from 'lucide-react'
import { useHouse } from '../base/box.ts'
import type { Show } from '../base/model.ts'
import { clockInZone, formatMoney } from './shows.ts'
import { foldTalkStream } from './talk.ts'
import { useT } from './words.ts'

export function ShowTalk({ show, now, compact, maxRows }: { show: Show; now: number; compact?: boolean; maxRows?: number }) {
  const t = useT()
  const { lang, currency: houseCurrency } = useHouse()
  const [showHeld, setShowHeld] = useState(false)
  const currency = show.goal?.currency || houseCurrency || 'USD'
  const folded = foldTalkStream(show.talk ?? [], show.blockedWords ?? [], now)
  const rows = maxRows ? folded.rows.slice(-maxRows) : folded.rows

  return (
    <div className={compact ? 'ws-shw-talk ws-shw-talk-compact' : 'ws-shw-talk'}>
      <div className="ws-shw-talk-head">
        <h3>{t.talkTitle}</h3>
        {folded.heldItems.length > 0 ? (
          <button type="button" className="ws-quiet" onClick={() => setShowHeld((v) => !v)}>
            <ShieldAlert size={14} aria-hidden="true" />
            {folded.heldItems.length} {t.heldSpam}
          </button>
        ) : null}
      </div>

      {folded.foldedCount > 0 ? (
        <p className="ws-shw-talk-folded">{folded.foldedCount} {t.foldedMore}</p>
      ) : null}

      {rows.length > 0 ? (
        <ul className="ws-shw-talk-list">
          {rows.map((row) => (
            <li key={row.id} className="ws-shw-talk-row" data-kind={row.kind}>
              <div className="ws-shw-talk-top">
                <span className="ws-shw-talk-who">
                  {row.returning ? <Shield size={14} className="ws-shw-crest" aria-label={t.returningBadge} /> : null}
                  <b>{row.who}</b>
                  {row.place ? <small>{row.place}</small> : null}
                </span>
                <span className="ws-shw-talk-meta">
                  {row.kind === 'gift' ? (
                    <span className="ws-shw-gift-pill">
                      {formatMoney(row.amount, currency, lang)}
                      {row.count > 1 ? ` ×${row.count}` : ''}
                    </span>
                  ) : null}
                  <time>{clockInZone(row.at, show.houseZone, lang)}</time>
                </span>
              </div>
              {row.text ? (
                <p className="ws-shw-talk-text">
                  {row.text}
                  {row.masked ? <span className="ws-shw-talk-mask"> ({t.maskedWord})</span> : null}
                </p>
              ) : null}
              {row.translated ? (
                <p className="ws-shw-talk-trans">{t.translatedFrom}: {row.translated}</p>
              ) : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="ws-shw-muted">{t.noTalk}</p>
      )}

      {showHeld && folded.heldItems.length > 0 ? (
        <div className="ws-shw-talk-held">
          <div className="ws-shw-talk-head">
            <span>{t.heldSpam}</span>
            <button type="button" className="ws-quiet" onClick={() => setShowHeld(false)}>{t.hideHeld}</button>
          </div>
          <ul>
            {folded.heldItems.map((item) => (
              <li key={item.id}>
                <b>{item.who}</b>
                <span>{item.why === 'command' ? t.heldCommand : t.heldSpamWhy}</span>
                <small>{item.text}</small>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  )
}
