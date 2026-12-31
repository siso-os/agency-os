// origin: siso build. The editor of short films, in the browser: the takes on the left, the film as it will be in the middle, what is chosen on the right, and
// the line under all three. It comes late, when somebody opens it.
import { Pin, Pause, Play, Plus, Redo2, Save, Scissors, Smartphone, Trash2, Undo2, Volume2, VolumeX, ZoomIn, ZoomOut } from 'lucide-react'
import { Button, Input, KeyHint, SegmentedControl, Select, Switch, TabPanel, Tabs } from '@siso-blocks/bos/ui'
import { useHouse } from '../base/box.ts'
import type { Clip, ClipVersion } from '../base/model.ts'
import { Opened } from '../base/opened.tsx'
import { keyed } from '../base/words.ts'
import { fill } from '../base/money-say.ts'
import { CAPSTY, FIELDS, FILTERS, KINDS, SOURCE_NAME, SOURCE_NAME_VI, STRENGTHS, mmss, timecode } from './catalogue.ts'
import { numParam, strParam, tagOf } from './edit-ops.ts'
import type { EditItem, EditStrength } from './edit-types.ts'
import { refOf, shapeOf } from './engine.ts'
import { SFX_NAMES, playCue } from './audio.ts'
import { Caption, Cut, Pic } from './screen.tsx'
import { ShotArt } from './shots-art.tsx'
import { Timeline } from './timeline.tsx'
import { useEditor } from './use-editor.ts'
import { seconds, useT } from './words.ts'

const EASE: Record<string, [string, string]> = { snap: ['At once', 'Tức thì'], smooth: ['Softly', 'Êm'] }
export default function Editor({ clip, latest, meId, onBack, onSaveVersion }: { clip: Clip; latest?: ClipVersion; meId: string; onBack: () => void; onSaveVersion: (one: ClipVersion) => void }) {
  const t = useT(), vi = useHouse().lang === 'vi', ed = useEditor(clip, latest, meId, onSaveVersion), { edit, playhead, playing, muted, snap, safeZone, zoom, selected, snapAt, dirty, past, future, panel } = ed.state, one = ed.selectedItem, machine = edit.items.filter((each) => each.source === 'auto'), next = Math.max(0, ...clip.versions.map((each) => each.n)) + 1, from = (each: EditItem) => (vi ? SOURCE_NAME_VI : SOURCE_NAME)[tagOf(each)], kind = (each: EditItem) => (vi ? KINDS[each.kind].vi : KINDS[each.kind].label)
  const tool = (label: string, icon: React.ReactNode, run: () => void, more: { off?: boolean; on?: boolean } = {}) => <button type="button" className="ws-st-icon" aria-label={label} title={label} disabled={more.off} aria-pressed={more.on} onClick={run}>{icon}</button>
  const looks = <div className="ws-st-looks" role="group" aria-label={t.captionStyle}>{Object.keys(CAPSTY).map((id, n) => <button key={id} type="button" aria-pressed={edit.style.captionPreset === id} aria-label={fill(t.lookN, { n: n + 1 })} onClick={() => ed.setCaptionPreset(id)}><Caption look={id} text={t.sampleWords} size={1.3} /></button>)}</div>
  return (
    <Opened open wide onClose={onBack} title={clip.title} description={fill(dirty ? t.notSaved : t.fromVersion, { n: latest?.n ?? 0 })} aside={<Button size="lg" disabled={!dirty && !!latest} onClick={() => ed.saveAsVersion(undefined, clip.shots.find((each) => each.still)?.still ?? clip.still)}><Save aria-hidden="true" />{fill(t.saveVersion, { n: next })}</Button>}>
      <div className="ws-st-ed">
        <div className="ws-st-ed-top">
          <section className="ws-st-ed-takes" aria-label={t.takes}>
            <h2>{t.takes}</h2>
            <ul>{clip.shots.map((each) => <li key={each.id}><button type="button" title={t.dropTake} onClick={() => ed.addTake({ id: each.id, label: each.label, angle: each.frame, url: refOf(each.file), durationSec: each.seconds ?? 3 })}><span>{each.still ? <Pic src={each.still} /> : <ShotArt frame={each.frame} />}<i><Plus aria-hidden="true" /></i></span><b>{each.label}</b><small>{each.kept ? seconds(each.seconds ?? 3) : t.notFilmed}</small></button></li>)}</ul>
          </section>
          <section className="ws-st-ed-film" style={{ '--st-shape': shapeOf(edit.ratio) } as React.CSSProperties}>
            <button type="button" className="ws-st-screen" aria-label={playing ? t.pause : t.play} onClick={ed.togglePlay}><Cut edit={edit} shots={clip.shots} at={playhead} playing={playing} muted={muted} />{safeZone ? <i className="ws-st-safe" /> : null}</button>
            <div className="ws-st-tools">
              <button type="button" className="ws-st-play" aria-label={playing ? t.pause : t.play} onClick={ed.togglePlay}>{playing ? <Pause aria-hidden="true" /> : <Play aria-hidden="true" />}</button>
              <span>{timecode(playhead)} / {mmss(edit.duration)}</span>
              {tool(t.undo, <Undo2 size={16} />, ed.undo, { off: !past.length })}{tool(t.redo, <Redo2 size={16} />, ed.redo, { off: !future.length })}{tool(t.split, <Scissors size={16} />, ed.splitSelected)}{tool(t.remove, <Trash2 size={16} />, ed.deleteSelected, { off: !selected })}
              {tool(t.snap, <Pin size={16} />, ed.toggleSnap, { on: snap })}{tool(t.safeZone, <Smartphone size={16} />, ed.toggleSafeZone, { on: safeZone })}{tool(muted ? t.unmute : t.mute, muted ? <VolumeX size={16} /> : <Volume2 size={16} />, ed.toggleMute)}{tool(t.zoomOut, <ZoomOut size={16} />, () => ed.setZoom(zoom - 0.5), { off: zoom <= 1 })}{tool(t.zoomIn, <ZoomIn size={16} />, () => ed.setZoom(zoom + 0.5))}
            </div>
          </section>
          <section className="ws-st-ed-side">
            <Tabs label={t.panel} value={panel} onValueChange={(to) => ed.setPanel(to as typeof panel)} items={[{ value: 'block', label: one ? t.thisBlock : t.wordsLook }, { value: 'machine', label: t.machine, count: machine.length }, { value: 'sounds', label: t.sounds }]}>
              <TabPanel value="block"><div className="ws-st-pane">
                {one ? <>
                  <h2>{one.name}<small>{kind(one)}, {from(one).toLocaleLowerCase()}{one.reason ? `. ${one.reason}` : ''}</small></h2>
                  {one.kind === 'caption' || one.kind === 'question' ? <label><span>{t.captionText}</span><Input value={strParam(one.params, 'text', '')} onChange={(event) => ed.patchItem(one.id, { params: { text: event.target.value } })} /></label> : null}
                  <div className="ws-st-pair"><label><span>{t.startAt}</span><Input type="number" step="0.1" min="0" max={edit.duration} value={Number(one.start.toFixed(1))} onChange={(event) => ed.moveWithSnap(one.id, Math.max(0, Number(event.target.value) || 0), 80)} /></label><label><span>{t.length}</span><Input type="number" step="0.1" min="0.1" max={edit.duration} value={Number(one.duration.toFixed(1))} onChange={(event) => ed.trimWithSnap(one.id, 'end', one.start + Math.max(0.1, Number(event.target.value) || 0.1), 80)} /></label></div>
                  {(FIELDS[one.kind] ?? []).map((field) => field.type === 'range'
                    ? <label key={field.k}><span>{vi ? field.vi : field.label}<b>{numParam(one.params, field.k, field.def ?? field.min)}{field.unit}</b></span><input type="range" min={field.min} max={field.max} step={field.step ?? 1} value={numParam(one.params, field.k, field.def ?? field.min)} onChange={(event) => ed.patchItem(one.id, { params: { [field.k]: Number(event.target.value) } })} /></label>
                    : <label key={field.k}><span>{vi ? field.vi : field.label}</span><Select className="ws-box" value={strParam(one.params, field.k, field.options[0]?.[0] ?? '')} onChange={(event) => ed.patchItem(one.id, { params: { [field.k]: event.target.value } })}>{field.options.map(([id, said]) => <option key={id} value={id}>{FILTERS[id] ? (vi ? FILTERS[id].vi : FILTERS[id].label) : EASE[id]?.[vi ? 1 : 0] ?? said}</option>)}</Select></label>)}
                  <Switch checked={one.enabled} onCheckedChange={(on) => ed.patchItem(one.id, { enabled: on })} label={t.inFilm} />
                </> : <p>{t.noBlock}</p>}
                {!one || one.kind === 'caption' || one.kind === 'question' ? looks : null}
              </div></TabPanel>
              <TabPanel value="machine"><div className="ws-st-pane">
                <SegmentedControl label={t.strength} value={edit.strength} onValueChange={(to) => ed.setStrength(to as EditStrength)} options={STRENGTHS.map((each) => ({ value: each.k, label: vi ? each.vi : each.label }))} />
                <ul>{machine.map((each) => <li key={each.id}><button type="button" onClick={() => { ed.setSelected(each.id); ed.setPlayhead(each.start) }}><b>{strParam(each.params, 'text', each.name)}</b><small>{mmss(each.start)}, {kind(each).toLocaleLowerCase()}</small></button><Switch checked={each.enabled} onCheckedChange={(on) => ed.patchItem(each.id, { enabled: on })} label={t.inFilm} hideLabel /></li>)}</ul>
              </div></TabPanel>
              <TabPanel value="sounds"><div className="ws-st-pane"><p>{t.soundsWhy}</p><ul>{SFX_NAMES.map((each) => <li key={each.id}><button type="button" onClick={() => playCue(each.id, 0.7, muted)}><b>{vi ? each.vi : each.label}</b></button><button type="button" className="ws-quiet" aria-label={`${t.putIn}: ${vi ? each.vi : each.label}`} onClick={() => ed.addSfx(each.id, vi ? each.vi : each.label)}><Plus size={16} aria-hidden="true" />{t.putIn}</button></li>)}</ul></div></TabPanel>
            </Tabs>
          </section>
        </div>
        <Timeline edit={edit} selected={selected} playhead={playhead} snapAt={snapAt} zoom={zoom} takes={clip.shots} onGrab={ed.grab} onSelect={ed.setSelected} onSeek={ed.setPlayhead} onMove={ed.moveWithSnap} onTrim={ed.trimWithSnap} onDragEnd={ed.letGo} />
        <p className="ws-st-keys"><KeyHint keys={[t.space]} label={t.play} /><KeyHint keys={['S']} label={t.split} /><KeyHint keys={['←', '→']} label={t.aPicture} /><KeyHint keys={[keyed('Z')]} label={t.undo} /><KeyHint keys={['⌫']} label={t.remove} /></p>
      </div>
    </Opened>
  )
}
