// origin: siso build. What was found, line by line, as its person reads it: what to try first, with the place it was, and in their own words how they would say it now.
import { useState } from 'react'
import { Check, MapPin, MessageCircle, Pencil, RotateCcw } from 'lucide-react'
import { useBox, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { RubricLine, Score } from '../base/model.ts'
import { askAgain, readIt, sayBetter, sayTo } from './acts.ts'
import { clockOf } from './film.ts'
import { useSeen } from './use-coach.ts'
import { Say } from './work.tsx'
import { put, useT } from './words.ts'

/** What was said at a place of a talk, by its person. */
const saidAt = (box: ReturnType<typeof useBox>, score: Score, at: string | undefined) => (!at ? undefined : score.on.of === 'thread' ? box.one('turn', at)?.words : score.on.of === 'practice' ? box.one('practice', score.on.id)?.said?.find((one) => one.id === at)?.words : undefined)
export function Theirs({ score, lines, own, onPlace }: { score: Score; lines: RubricLine[]; own: boolean; onPlace: (at: string) => void }) {
  const box = useBox(), t = useT(), name = called(usePeople().get(score.who)) || '…', [edits, setEdits] = useState<string>(), [writes, setWrites] = useState<'said' | 'asks'>()
  useSeen(own && !score.seen ? () => readIt(box, score) : undefined)
  const missed = lines.filter((one) => score.lines[one.id]?.ok === false), right = lines.filter((one) => score.lines[one.id]?.ok), film = score.on.of === 'file' || box.one('practice', score.on.id)?.how === 'film'
  return <>
    {missed.length ? <section><h3>{t.whatMissed}</h3><ol className="co-found">{missed.map((line) => {
      const mark = score.lines[line.id]!, better = score.better?.[line.id], was = saidAt(box, score, mark.at)
      return <li key={line.id}><i className="co-n">{lines.indexOf(line) + 1}</i><div><b>{line.words}</b><p>{mark.why}</p>
        {mark.at ? <button type="button" className="co-place" onClick={() => onPlace(mark.at!)}><MapPin aria-hidden="true" />{film ? clockOf(Number(mark.at)) : t.place}</button> : null}
        {better && edits !== line.id ? <dl className="co-better">{was ? <><dt>{t.then}</dt><dd>{was}</dd></> : null}<dt>{t.howNowIs}</dt><dd data-now="">{better}{own ? <button type="button" className="co-press" aria-label={t.change} onClick={() => setEdits(line.id)}><Pencil aria-hidden="true" /></button> : null}</dd></dl> : null}
        {own && edits === line.id ? <Say label={t.howNow} hint={t.howNowHint} value={better ?? ''} minor onLeave={() => setEdits(undefined)} onSay={(words) => { sayBetter(box, score, line.id, words); setEdits(undefined) }} /> : own && !better ? <button type="button" className="co-write" onClick={() => setEdits(line.id)}><Pencil aria-hidden="true" />{t.howNow}</button> : null}
      </div></li>
    })}</ol></section> : <p className="co-soft">{t.allRight}</p>}
    {right.length && missed.length ? <section><h3>{t.whatGood}</h3><ul className="co-right-ones">{right.map((line) => <li key={line.id}><Check aria-hidden="true" />{line.words}</li>)}</ul></section> : null}
    {score.said ? <section><h3>{own ? t.yourAnswer : put(t.theirAnswer, { who: name })}</h3><p className="co-quote">{score.said.words}</p></section> : null}
    {score.asks ? <p className="co-one"><RotateCcw aria-hidden="true" />{own ? t.askedAgain : put(t.theyAsked, { who: name })}{score.asks.why ? `: ${score.asks.why}` : ''}</p> : null}
    {own ? writes === 'said' ? <Say label={t.answer} hint={t.answerHint} value={score.said?.words} does={t.send} onLeave={() => setWrites(undefined)} onSay={(words) => { sayTo(box, score, words); setWrites(undefined) }} />
      : writes === 'asks' ? <Say label={t.askWhy} hint={t.askAgainLine} does={t.askAgain} onLeave={() => setWrites(undefined)} onSay={(words) => { askAgain(box, score, words); setWrites(undefined) }} />
      : <div className="co-does"><button type="button" className="ws-quiet" onClick={() => setWrites('said')}><MessageCircle aria-hidden="true" />{t.answer}</button>{score.asks || score.how === 'again' ? null : <button type="button" className="ws-quiet" onClick={() => setWrites('asks')}><RotateCcw aria-hidden="true" />{t.askAgain}</button>}</div> : null}
  </>
}
