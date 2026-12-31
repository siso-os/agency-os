// origin: siso build. The page of one piece. The film stands large; what was said stands as dots on its bar, and a press goes there. Beside it: the one
// thing to do next, and what changed since the version somebody said yes to, so those seconds can be watched alone. Two versions hang over each other
// behind a curtain or side by side, both on one clock.
import { useMemo, useRef, useState, type PointerEvent as Press } from 'react'
import { Camera, Check, Copy, Link2, Pause, Play, Repeat, Scissors, Trash2 } from 'lucide-react'
import { PictureCompare } from '@siso-blocks/bos'
import { MoreMenu } from '@siso-blocks/bos/desk'
import { Button, Input, KeyHint, SegmentedControl } from '@siso-blocks/bos/ui'
import { Moment } from '../base/art.tsx'
import { useMe, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import { newId, type Clip, type ClipVersion } from '../base/model.ts'
import { Opened } from '../base/opened.tsx'
import { Faces } from '../base/parts.tsx'
import { go, promised, to, when } from '../base/words.ts'
import { fill } from '../base/money-say.ts'
import { mmss } from './catalogue.ts'
import { changesBetween, isEdit, lengthOf, spansOf, type Change } from './changes.ts'
import { approvalFor, isLate, isLinkOpen, isPicture, makeKey, makeLink, nextAct, rightsStatus, shapeOf, shotProgress, whoseTurn } from './engine.ts'
import { FilmFile } from './film-file.tsx'
import { Shown, Still } from './screen.tsx'
import { ShotArt } from './shots-art.tsx'
import { useClock, useFilmKeys } from './use-clock.ts'
import { useCopy } from './use-copy.ts'
import { seconds, useT } from './words.ts'

type Look = 'one' | 'side' | 'curtain'
type Box = { x: number; y: number; w: number; h: number }
const inset = (one: { x: number; y: number; w?: number; h?: number }) => ({ insetInlineStart: `${one.x}%`, insetBlockStart: `${one.y}%`, inlineSize: `${one.w ?? 14}%`, blockSize: `${one.h ?? 14}%` })

export function CheckView({ clip, today, onClose, onUpdate, onAnother, onDrop }: { clip: Clip; today: string; onClose: () => void; onUpdate: (part: Partial<Clip>) => void; onAnother: () => void; onDrop: () => void }) {
  const t = useT(), me = useMe(), people = usePeople(), versions = [...clip.versions].sort((a, z) => z.n - a.n || z.at - a.at), newest = versions[0], [picked, setPicked] = useState<string>(), now = versions.find((one) => one.id === picked) ?? newest, isNewest = !!now && now.id === newest?.id
  const said = clip.approvals.filter((one) => one.decision === 'yes' && one.version !== now?.id).sort((a, z) => z.at - a.at)[0], old = versions.find((one) => one.id === said?.version && one.n < (now?.n ?? 0)) ?? versions.find((one) => one.n < (now?.n ?? 0)), stale = isNewest && !!said && old?.id === said.version && !approvalFor(clip, now?.id)
  const [long, setLong] = useState(0), pic = isPicture(clip), length = long || now?.duration || 0, changes = useMemo(() => (now && old && isEdit(now.edit) && isEdit(old.edit) ? changesBetween(old.edit, now.edit) : undefined), [now, old]), spans = useMemo(() => spansOf(changes ?? [], length), [changes, length])
  const clock = useClock(length, spans), [look, setLook] = useState<Look>('one'), [words, setWords] = useState(''), [box, setBox] = useState<Box | null>(null), [stamp, setStamp] = useState(0), from = useRef<{ x: number; y: number } | null>(null), field = useRef<HTMLInputElement>(null), { copiedKey, copy } = useCopy()
  useFilmKeys(clock, !!now && !pic)
  const act = nextAct(clip), turn = whoseTurn(clip), late = isLate(clip, today), shots = shotProgress(clip.shots), rights = rightsStatus(clip, today), notes = clip.remarks.filter((one) => one.version === now?.id).sort((a, z) => (a.atSec ?? 0) - (z.atSec ?? 0) || a.at - z.at), yes = approvalFor(clip, now?.id), name = (one: ClipVersion) => fill(t.versionN, { n: one.n }), first = (id: string) => called(people.get(id))
  const near = (at?: number) => pic || at === undefined || Math.abs(clock.at - at) < 1.2

  const decide = (decision: 'yes' | 'changes') => {
    if (!now) return
    clock.stop()
    onUpdate({ approvals: [...clip.approvals, { id: `ap-${newId().slice(0, 8)}`, version: now.id, by: me.id, at: Date.now(), decision }], state: decision === 'yes' ? 'ready' : 'cutting' })
    setStamp(decision === 'yes' ? Date.now() : 0)
  }
  const note = () => {
    if (!words.trim() || !now) return
    const round = box ? { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.w), h: Math.round(box.h) } : undefined
    onUpdate({ remarks: [...clip.remarks, { id: `rm-${newId().slice(0, 8)}`, version: now.id, ...(pic ? {} : { atSec: Math.round(clock.at * 10) / 10 }), ...(round ? { draw: round } : {}), text: words.trim(), by: me.id, at: Date.now() }] })
    setWords(''); setBox(null)
  }
  const next = {
    ask: { label: t.doAsk, run: () => onUpdate({ state: 'asked' }) }, film: { label: t.doFilm, icon: <Camera aria-hidden="true" />, run: () => go('studio', clip.id, 'film') }, cut: { label: t.doCut, icon: <Scissors aria-hidden="true" />, run: () => go('studio', clip.id, 'edit') },
    yes: { label: now ? fill(t.doYes, { n: now.n }) : '', icon: <Check aria-hidden="true" />, run: () => decide('yes') }, out: { label: t.doOut, run: () => onUpdate({ state: 'out', posted: clip.posted?.length ? clip.posted : [{ id: `po-${newId().slice(0, 8)}`, at: today }] }) }, another: { label: t.makeAnother, icon: <Repeat aria-hidden="true" />, run: onAnother },
  }[act]

  // A press plays or stops; a drag marks a place, and the words for it come next.
  const spot = (event: Press<HTMLElement>) => { const at = event.currentTarget.getBoundingClientRect(), in100 = (n: number) => Math.max(0, Math.min(100, n * 100)); return { x: in100((event.clientX - at.left) / at.width), y: in100((event.clientY - at.top) / at.height) } }
  const down = (event: Press<HTMLElement>) => { event.currentTarget.setPointerCapture(event.pointerId); from.current = spot(event) }
  const move = (event: Press<HTMLElement>) => { const a = from.current; if (!a) return; const z = spot(event); if (look === 'one' && Math.hypot(z.x - a.x, z.y - a.y) > 3) { clock.stop(); setBox({ x: Math.min(a.x, z.x), y: Math.min(a.y, z.y), w: Math.abs(z.x - a.x), h: Math.abs(z.y - a.y) }) } }
  const up = (event: Press<HTMLElement>) => { const a = from.current; from.current = null; if (!a || look === 'curtain') return; const z = spot(event); if (look === 'one' && Math.hypot(z.x - a.x, z.y - a.y) > 3) return field.current?.focus(); setBox(null); if (!pic) clock.toggle() }

  const shape = { '--st-shape': shapeOf(clip.ratio) } as React.CSSProperties, looks = [...versions.slice(0, 3).reverse().map((one) => ({ value: one.id, label: name(one) })), ...(old ? [{ value: 'curtain', label: t.curtain }, { value: 'side', label: t.sideBySide }] : [])]
  return (
    <Opened open wide onClose={onClose} title={clip.title} description={<><b>{t[`st_${clip.state}`]}</b>{clip.due && clip.state !== 'out' ? <>, <time className="ws-st-due" dateTime={clip.due} data-late={late || undefined}>{late ? fill(t.wasFor, { d: promised(clip.due) }) : promised(clip.due)}</time></> : null}{clip.for?.label ? <span> · {fill(t.forWhom, { who: clip.for.label })}</span> : null}</>}
      aside={<MoreMenu items={[clip.shots.length > 0 && { id: 'film', label: t.doFilm, icon: <Camera aria-hidden="true" />, onSelect: () => go('studio', clip.id, 'film') }, !pic && { id: 'edit', label: t.doCut, icon: <Scissors aria-hidden="true" />, onSelect: () => go('studio', clip.id, 'edit') }, { id: 'more', label: t.makeAnother, icon: <Repeat aria-hidden="true" />, onSelect: onAnother }, { id: 'off', label: t.toBin, icon: <Trash2 aria-hidden="true" />, separated: true, onSelect: onDrop }]} />}>
      <div className="ws-st-look" style={shape} data-wide={shapeOf(clip.ratio) > 1.2 || undefined}>
        <div className="ws-st-look-film">
          {now ? <>
            {looks.length > 1 ? <SegmentedControl label={t.versions} value={look === 'one' ? now.id : look} onValueChange={(value) => { if (value === 'side' || value === 'curtain') { setLook(value); setBox(null) } else { setLook('one'); setPicked(value); setLong(0) } }} options={looks} /> : null}
            {look === 'side' && old ? <div className="ws-st-sides">{[old, now].map((one) => <figure key={one.id}><button type="button" className="ws-st-screen" aria-label={clock.playing ? t.pause : t.play} onClick={clock.toggle}><Shown clip={clip} version={one} at={clock.at} playing={clock.playing} /></button><figcaption>{name(one)}</figcaption></figure>)}</div>
              : look === 'curtain' && old ? <PictureCompare className="ws-st-screen" ratio={shapeOf(clip.ratio)} beforeLabel={name(old)} afterLabel={name(now)}
                  before={<Shown clip={clip} version={old} at={clock.at} playing={clock.playing} />}
                  after={<Shown clip={clip} version={now} at={clock.at} playing={clock.playing} onLong={setLong} />} />
              : <div className="ws-st-screen" data-look={look} onPointerDown={down} onPointerMove={move} onPointerUp={up}>
                <Shown clip={clip} version={now} at={clock.at} playing={clock.playing} onLong={setLong} />
                {look === 'one' ? notes.map((one, n) => (one.draw && !one.done && near(one.atSec) ? <span key={one.id} className="ws-st-mark" style={inset(one.draw)}><b>{n + 1}</b></span> : null)) : null}
                {box ? <span className="ws-st-mark" data-new="" style={inset(box)} /> : null}
                {!pic && !clock.playing && look === 'one' && !box ? <span className="ws-st-go" aria-hidden="true"><Play /></span> : null}
                {stamp ? <span className="ws-st-stamp" key={stamp}><Moment name="approved" size={132} /></span> : null}
              </div>}
            {pic ? null : <div className="ws-st-bar">
              <button type="button" className="ws-st-play" aria-label={clock.playing ? t.pause : t.play} onClick={clock.toggle}>{clock.playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}</button>
              <div>
                <span aria-hidden="true">{spans.map(([a, z]) => <u key={a} style={{ insetInlineStart: `${(a / length) * 100}%`, inlineSize: `${((z - a) / length) * 100}%` }} />)}<i style={{ inlineSize: `${length ? (clock.at / length) * 100 : 0}%` }} /></span>
                <input type="range" min={0} max={length} step={0.05} value={clock.at} aria-label={t.where} aria-valuetext={mmss(clock.at)} onChange={(event) => { clock.stop(); clock.seek(Number(event.target.value)) }} />
                {notes.map((one, n) => <button key={one.id} type="button" data-done={one.done || undefined} title={one.text} aria-label={`${mmss(one.atSec ?? 0)} ${one.text}`} style={{ insetInlineStart: `${((one.atSec ?? 0) / length) * 100}%` }} onClick={() => { clock.stop(); clock.seek(one.atSec ?? 0) }}>{n + 1}</button>)}
              </div>
              <span>{mmss(clock.at)} / {mmss(length)}</span>
            </div>}
            {pic ? null : <p className="ws-st-keys"><KeyHint keys={[t.space]} label={clock.playing ? t.pause : t.play} /><KeyHint keys={['←', '→']} label={t.second} /><span>{t.dragMark}</span></p>}
          </> : <div className="ws-st-screen" data-look="still"><Still clip={clip} moves /></div>}
        </div>

        <div className="ws-st-look-side">
          <section className="ws-st-next">
            <p>{turn ? <><Faces ids={[turn]} size={28} /><span>{turn === me.id ? t.yourTurn : fill(t.withWho, { who: first(turn) })}</span></> : <span>{clip.posted?.length ? fill(t.isOutOn, { where: clip.posted.map((one) => one.outlet).filter(Boolean).join(', ') || t.theWall }) : t.st_out}</span>}</p>
            <div>{act === 'yes' ? <Button variant="outline" size="lg" onClick={() => decide('changes')}>{t.askChanges}</Button> : null}<Button size="lg" onClick={next.run}>{'icon' in next ? next.icon : null}{next.label}</Button></div>
            {yes ? <p className="ws-st-small">{fill(yes.decision === 'yes' ? t.saidYes : t.saidNo, { who: first(yes.by), n: now!.n, d: when(yes.at) })}</p> : null}
          </section>

          {old && now && (stale || changes?.length || now.note) ? <section className="ws-st-since">
            <h2>{stale ? fill(t.sinceYes, { n: old.n, who: first(said!.by) }) : fill(t.since, { n: old.n })}</h2>
            {changes?.length ? <ul>{changes.map((one) => <li key={one.id}><button type="button" onClick={() => { clock.stop(); setLook('one'); clock.seek(one.from + Math.min(0.4, (one.to - one.from) / 2)) }}><time>{mmss(one.from)}</time><span>{says(t, one)}</span></button></li>)}</ul> : <p>{now.note ? `“${now.note}”` : t.noChange}</p>}
            {spans.length && lengthOf(spans) < length * 0.95 ? <Button variant="outline" onClick={() => { setLook('one'); clock.play(true) }}><Play aria-hidden="true" />{fill(t.onlyChanged, { n: Math.round(lengthOf(spans)) })}</Button> : null}
          </section> : null}

          {now && !pic && clip.kind !== 'song' && (now.render || (isEdit(now.edit) && !now.file && !now.url)) ? <FilmFile key={now.id} clip={clip} version={now} onUpdate={onUpdate} /> : null}

          {now ? <section className="ws-st-notes">
            <h2>{t.remarks}</h2>
            {notes.length ? <ol>{notes.map((one, n) => <li key={one.id} data-done={one.done || undefined} data-here={(!pic && near(one.atSec)) || undefined}>
              <button type="button" onClick={() => { clock.stop(); setLook('one'); clock.seek(one.atSec ?? 0) }}><i>{n + 1}</i><span>{one.text}<small>{first(one.by)}{one.atSec === undefined ? '' : `, ${fill(t.atTime, { t: mmss(one.atSec) })}`}</small></span></button>
              <button type="button" className="ws-quiet" aria-pressed={!!one.done} onClick={() => onUpdate({ remarks: clip.remarks.map((each) => (each.id === one.id ? { ...each, done: !each.done } : each)) })}>{one.done ? t.isDone : t.markDone}</button>
            </li>)}</ol> : null}
            <form onSubmit={(event) => { event.preventDefault(); note() }}><Input ref={field} aria-label={t.addNote} value={words} placeholder={box ? t.noteBox : pic ? t.notePic : fill(t.noteAt, { t: mmss(clock.at) })} onFocus={clock.stop} onChange={(event) => setWords(event.target.value)} />{words.trim() ? <Button type="submit" variant="outline">{t.addNote}</Button> : null}</form>
          </section> : null}
        </div>

        <div className="ws-st-look-rest">
          {clip.brief || clip.light || clip.script ? <section><h2>{t.brief}</h2>{clip.brief ? <p>{clip.brief}</p> : null}{clip.script ? <p>“{clip.script}”</p> : null}{clip.light ? <p className="ws-st-small">{clip.light}</p> : null}</section> : null}
          {clip.shots.length ? <section><h2>{t.shots}<span>{shots.kept === shots.total ? t.allFilmed : fill(t.filmedOf, { n: shots.kept, all: shots.total })}</span></h2><ul className="ws-st-shots">{clip.shots.map((one) => <li key={one.id} data-kept={one.kept || undefined}><ShotArt frame={one.frame} /><div><b>{one.label}</b><span>{t[`f_${one.frame}`]}{one.seconds ? `, ${seconds(one.seconds)}` : ''}</span></div>{one.kept ? <Check size={16} aria-label={t.filmed} /> : null}</li>)}</ul></section> : null}
          <section><h2>{t.outside}</h2>{isLinkOpen(clip.share, today) ? <><p>{fill(t.shareTill, { d: promised(clip.share!.until) })}</p><div className="ws-st-acts"><button type="button" className="ws-quiet" onClick={() => copy('share', `${window.location.origin}${window.location.pathname}${to('studio', clip.id)}?share=${clip.share!.key}`)}>{copiedKey === 'share' ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}{copiedKey === 'share' ? t.copied : t.copyLink}</button><button type="button" className="ws-quiet" onClick={() => onUpdate({ share: { ...clip.share!, off: Date.now() } })}>{t.revoke}</button></div></> : <><p>{t.shareWhy}</p><div className="ws-st-acts"><button type="button" className="ws-quiet" onClick={() => onUpdate({ share: makeLink(makeKey(), me.id, Date.now(), today, 30) })}><Link2 size={16} aria-hidden="true" />{t.makeShare}</button></div></>}
            {clip.rights ? <p data-late={rights === 'expired' || undefined}>{fill(t.mayStand, { where: clip.rights.where.join(', ') })}{clip.rights.until ? ` ${fill(rights === 'expired' ? t.rightsOver : t.rightsTill, { d: promised(clip.rights.until) })}` : ''}{clip.rights.note ? <small>{clip.rights.note}</small> : null}</p> : null}</section>
        </div>
      </div>
    </Opened>
  )
}
/** One difference as a sentence. */
function says(t: ReturnType<typeof useT>, one: Change): string {
  const name = one.of === 'caption' || one.of === 'question' ? `“${one.name}”` : one.name, by = one.by ? seconds(one.by) : ''
  return fill({ new: t.chNew, gone: t.chGone, words: t.chWords, shorter: t.chShorter, longer: t.chLonger, higher: t.chHigher, lower: t.chLower, earlier: t.chEarlier, later: t.chLater, look: t.chLook }[one.how], { name, was: one.was ?? '', by })
}
