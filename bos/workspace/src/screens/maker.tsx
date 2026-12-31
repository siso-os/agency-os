// origin: siso build. Making a screen: you write what you want on it, and it stands there while you write. The words it understood are
// underlined, the part they became lights up with them, and moving or taking off a part does the same to its words.
import { Fragment, useMemo, useState, type CSSProperties } from 'react'
import { Check, Plus } from 'lucide-react'
import { BoxContext, useBox, useOne } from '../base/box.ts'
import { Glyph } from '../base/glyph.tsx'
import type { Part, PartOf, Screen } from '../base/model.ts'
import { Ground, groundSide } from '../base/parts.tsx'
import { Do } from '../base/do.tsx'
import { go } from '../base/words.ts'
import { pack } from '../numbers/pack.ts'
import { useSaying, type Saying } from './hooks.ts'
import { beginsFor, groundOf, roomOf } from './make.ts'
import { readScreen, type Bit } from './read.ts'
import { Presses, Stage } from './stage.tsx'
import { useT } from './words.ts'

const same = (a: unknown, z: unknown) => JSON.stringify(a) === JSON.stringify(z)
/** `asked`: somebody pressed for this, so the words can come at once. A page that only stands empty leaves the keyboard, and the bar at the thumb, alone. */
export function Maker({ screen, asked = true }: { screen?: Screen; asked?: boolean }) {
  const box = useBox(), t = useT(), it = useSaying(screen), [lit, setLit] = useState<string>(), begins = useMemo(() => beginsFor(box), [box]), some = it.told.bits.some((one) => one.what)
  const more = useMemo(() => { const seen: PartOf[] = it.told.bits.flatMap((one) => (one.what ? [one.what] : [])), out: string[] = []; for (const { says } of begins) for (const bit of readScreen(box, says).bits) if (bit.what && !seen.some((one) => same(one, bit.what))) { seen.push(bit.what); out.push(bit.words) } return out.slice(0, 6) }, [box, begins, it.told])
  const lost = it.told.bits.filter((one) => !one.what && !one.name && one !== it.open)
  return (
    <div className="ws-scr ws-rise" data-maker="">
      <BoxContext value={it.on}>
        <Top it={it} lit={lit}>
          <div className="ws-scr-line"><Sentence it={it} asked={asked} lit={lit ? it.bitOf(lit) : undefined} onLit={setLit} /><Do icon={<Check aria-hidden="true" />} label={screen ? t.save : t.keep} disabled={!some} onClick={() => { const made = it.keep(); if (made) go('screens', made.id) }} /></div>
          {lost.length ? <p className="ws-scr-lost" role="status">{t.unsure}: {lost.map((one) => `“${one.words}”`).join(', ')}</p> : null}
          {it.text ? <ul className="ws-scr-also" aria-label={t.also}>{more.map((one) => <li key={one}><button type="button" onClick={() => it.add(one)}><Plus aria-hidden="true" /><span>{one}</span></button></li>)}</ul> : null}
          <Presses id={it.id} still />
        </Top>
        {it.text.trim() ? <Stage id={it.id} may making={{ lit, onLit: setLit, onOff: it.off, onMoved: it.moved }} /> : null}
      </BoxContext>
      {it.text.trim() ? null : <section className="ws-scr-begins"><h2>{t.begin}</h2><ul>{begins.map((one) => <li key={one.name}><button type="button" onClick={() => it.tell(one.says)}><Mini whats={readScreen(box, one.says).bits.flatMap((bit) => (bit.what ? [bit.what] : []))} ground={groundOf(one.name, one.name)} /><b><Glyph icon={one.icon} size={18} />{one.name}</b><small>{one.says.slice(one.says.indexOf(':') + 1).trim()}</small></button></li>)}</ul></section>}
    </div>
  )
}
/** The picture goes with what is written: say "kitchen" and you stand in one. */
function Top({ it, children }: { it: Saying; lit?: string; children: React.ReactNode }) {
  const screen = useOne('screen', it.id), cover = screen?.ground ?? 'clean lobby', [two, setTwo] = useState([cover]); if (two.at(-1) !== cover) setTwo([two.at(-1)!, cover])
  return <header className="ws-scr-top" data-making="" data-side={groundSide(cover)}>{two.map((one) => <Ground key={one} cover={one} deep />)}<div>{children}</div></header>
}
function Sentence({ it, asked, lit, onLit }: { it: Saying; asked: boolean; lit?: Bit; onLit: (part?: string) => void }) {
  const t = useT(), { text, told } = it, out: React.ReactNode[] = []; let from = 0
  for (const one of told.bits) { out.push(<Fragment key={`before ${one.from}`}>{text.slice(from, one.from)}</Fragment>, <mark key={one.from} data-name={one.name || undefined} data-new={!!one.fresh || undefined} data-lost={(!one.what && !one.name && one !== it.open) || undefined} data-open={(!one.what && one === it.open) || undefined} data-lit={(lit && lit.from === one.from) || undefined}>{text.slice(one.from, one.to)}</mark>); from = one.to }
  const at = (n: number) => { const bit = told.bits.find((one) => one.what && one.from <= n && n <= one.to); onLit(bit ? it.on.all('part').find((one) => one.screen === it.id && same(one.what, bit.what))?.id : undefined) }
  return <div className="ws-scr-say"><div aria-hidden="true">{out}<Fragment key="rest">{text.slice(from)}{'\u200b'}</Fragment></div><textarea autoFocus={asked} rows={1} aria-label={t.say} placeholder={t.say} value={text} spellCheck={false} onChange={(event) => it.say(event.target.value)} onSelect={(event) => { if (document.activeElement === event.currentTarget && it.text) at(event.currentTarget.selectionStart) }} onBlur={() => onLit(undefined)} /></div>
}
/** How the parts stand, drawn small. */
export function Mini({ whats, ground }: { whats: (PartOf | Part)[]; ground?: string }) {
  const parts = whats.map((one, n) => ('what' in one ? { id: one.id, what: one.what, wide: one.wide, tall: one.tall } : { id: String(n), what: one, ...roomOf(one) })), shown = parts.filter((one) => one.what.is !== 'press').sort((a, z) => Number(z.what.is === 'number') - Number(a.what.is === 'number')), presses = parts.length - shown.length, { places, rows } = pack(shown, 12)
  return <span className="ws-scr-mini"><Ground cover={ground} deep />{presses ? <i aria-hidden="true">{Array.from({ length: Math.min(3, presses) }, (_, n) => <em key={n} />)}</i> : null}<span aria-hidden="true">{shown.map((one) => { const at = places.get(one.id)!; return <i key={one.id} data-is={one.what.is} data-as={'as' in one.what ? one.what.as : undefined} style={{ insetInlineStart: `${(at.x / 12) * 100}%`, insetBlockStart: `${(at.y / rows) * 100}%`, inlineSize: `${(at.w / 12) * 100}%`, blockSize: `${(at.h / rows) * 100}%` } as CSSProperties}><b /></i> })}</span></span>
}
