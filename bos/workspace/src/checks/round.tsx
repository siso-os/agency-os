// origin: siso build. One time round, as large as the page: a step a line, answered with a thumb. A figure outside its band asks for a
// word about it before it counts.
import { useState } from 'react'
import { ArrowLeft, Camera, Check, RotateCcw, X } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { useNow } from '@siso-blocks/bos'
import { Who } from '../agents/face.tsx'
import { useBox, usePeople } from '../base/box.ts'
import { called } from '../base/called.ts'
import type { Answer, Checklist, Round, Step } from '../base/model.ts'
import { Glyph, TONE, readGlyph } from '../base/glyph.tsx'
import { readPicture } from '../base/parts.tsx'
import { clock, to, when, words } from '../base/words.ts'
import { dayWords } from '../fields/values.ts'
import { Ring } from './marks.tsx'
import { answerStep, doneIn, finish, isDone, isLate, isOff, open } from './rounds.ts'

const useT = words(
  { all: 'Checklists', of: 'of', by: 'by', late: 'Late', finish: 'Finish', left: 'left', done: 'Finished', again: 'Open it again', tick: 'Done', note: 'What did you do about it?', off: 'should be', least: 'at least', most: 'at most', photo: 'Take a picture', drop: 'Take it away', words: 'Write it here', free: 'may stay open', notRead: 'That picture could not be read' },
  { all: 'Việc định kỳ', of: 'trên', by: 'trước', late: 'Trễ', finish: 'Hoàn tất', left: 'còn lại', done: 'Đã xong', again: 'Mở lại', tick: 'Xong', note: 'Bạn đã xử lý thế nào?', off: 'nên là', least: 'ít nhất', most: 'nhiều nhất', photo: 'Chụp ảnh', drop: 'Bỏ ảnh', words: 'Ghi vào đây', free: 'có thể để trống', notRead: 'Không đọc được ảnh này' },
)
export function RoundPage({ list, round, about }: { list: Checklist; round: Round; about?: string }) {
  const t = useT(), box = useBox(), people = usePeople(), now = useNow(60_000), done = doneIn(round), left = open(round).length, late = isLate(list, round, now), by = round.by ? people.get(round.by) : undefined
  return (
    <div className="ws-sheet"><div className="ws-round" style={TONE[readGlyph(list.icon).tone]}>
      <header>
        <a data-up="" className="ws-quiet" href={to('checks')}><ArrowLeft aria-hidden="true" />{t.all}</a>
        <div><div><h1><a href={to('checks', list.id)}>{list.name}</a></h1><p>{about ? <b>{about} · </b> : null}{dayWords(round.day, true)}{list.time && !round.done ? <span data-late={late || undefined}> · {late ? `${t.late}, ${t.by}` : t.by} {list.time}</span> : null}</p></div>
          <Ring part={round.done ? 1 : round.steps.length ? done / round.steps.length : 0} size={92}>{round.done ? <Check className="ws-ring-tick" aria-hidden="true" /> : <b>{done}<small>{t.of} {round.steps.length}</small></b>}</Ring></div>
      </header>
      <ol>{round.steps.map((step) => <Line key={step.id} fixed={!!round.done} onSay={(value, note) => answerStep(box, round, step.id, value, note)} step={step} answer={round.answers[step.id]} />)}</ol>
      <footer data-done={round.done ? '' : undefined}>
        {round.done ? <><Who person={by} size={34} /><span><b>{t.done}</b><small>{called(by)}, {when(round.done)}</small></span><button type="button" className="ws-quiet" onClick={() => box.patch('round', round.id, { done: undefined, by: undefined })}><RotateCcw aria-hidden="true" />{t.again}</button></>
          : <><span>{left ? `${left} ${t.left}` : ''}</span><Button size="lg" disabled={left > 0 || !round.steps.length} onClick={() => finish(box, round)}><Check aria-hidden="true" />{t.finish}</Button></>}
      </footer>
    </div></div>
  )
}
/** One thing to be answered, in a round or in a step of a case. */
export function Line({ fixed, step, answer, onSay: say }: { fixed: boolean; step: Step; answer?: Answer; onSay: (value: unknown, note?: string) => void }) {
  const t = useT(), who = usePeople().get(answer?.by ?? ''), [wrong, setWrong] = useState(''), value = answer?.value, off = isOff(step, value), done = isDone(step, answer)
  const band = [step.least !== undefined && step.most === undefined ? t.least : step.most !== undefined && step.least === undefined ? t.most : '', step.least !== undefined && step.most !== undefined ? `${step.least} – ${step.most}` : step.least ?? step.most, step.unit].filter((one) => one !== '' && one !== undefined).join(' ')
  const words = <span><b>{step.words}</b>{step.help || step.free ? <small>{[step.help, step.free ? t.free : ''].filter(Boolean).join(' · ')}</small> : null}</span>
  const told = answer && who ? <time dateTime={new Date(answer.at).toISOString()} title={who.name}><Who person={who} size={22} />{clock(answer.at)}</time> : null
  if (step.ask === 'tick') return <li data-done={done || undefined}><button type="button" role="checkbox" aria-checked={value === true} disabled={fixed} onClick={() => say(value !== true)}><i aria-hidden="true"><Check /></i>{words}</button>{told}</li>
  return (
    <li data-done={done || undefined} data-off={off || undefined} data-ask={step.ask}>
      <div><i aria-hidden="true"><Check /></i>{words}
        {step.ask === 'number' ? <label className="ws-figure"><Figure value={typeof value === 'number' ? value : undefined} label={step.words} fixed={fixed} onChange={say} />{step.unit ? <span>{step.unit}</span> : null}</label>
          : step.ask === 'choice' ? <span className="ws-choose" role="radiogroup" aria-label={step.words}>{(step.choices ?? []).map((one) => <button key={one} type="button" role="radio" aria-checked={value === one} disabled={fixed} onClick={() => say(value === one ? null : one)}>{one}</button>)}</span>
          : step.ask === 'photo' ? typeof value === 'string' && value ? <span className="ws-shot"><img src={value} alt={step.words} />{fixed ? null : <button type="button" aria-label={t.drop} onClick={() => say(null)}><X aria-hidden="true" /></button>}</span>
            : <label className="ws-shoot" data-fixed={fixed || undefined}><Camera aria-hidden="true" />{t.photo}<input type="file" accept="image/*" capture="environment" className="sr-only" disabled={fixed} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) void readPicture(file, 900).then((shot) => { setWrong(''); say(shot) }, () => setWrong(t.notRead)) }} /></label> : null}
      </div>
      {step.ask === 'words' ? <Told value={typeof value === 'string' ? value : ''} label={step.words} placeholder={t.words} fixed={fixed} onChange={say} /> : null}
      {off ? <div className="ws-wrong"><p>{t.off} {band}</p><Told value={answer?.note ?? ''} label={t.note} placeholder={t.note} fixed={fixed} onChange={(note) => say(value, note)} /></div> : null}
      {wrong ? <p role="alert">{wrong}</p> : null}
      {told}
    </li>
  )
}
/** Kept as it is typed, so a phone that is put down loses nothing; a comma is a point. */
function Figure({ value, label, fixed, onChange }: { value?: number; label: string; fixed: boolean; onChange: (value: number | null) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  return <input inputMode="decimal" aria-label={label} readOnly={fixed} value={draft ?? value ?? ''} placeholder="0" onChange={(event) => { const text = event.target.value.replace(/[^\d.,-]/g, ''), read = Number(text.replace(',', '.')); setDraft(text); if (!text.trim()) onChange(null); else if (/\d$/.test(text) && Number.isFinite(read)) onChange(read) }} onBlur={() => setDraft(null)} onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur() }} />
}
function Told({ value, label, placeholder, fixed, onChange }: { value: string; label: string; placeholder: string; fixed: boolean; onChange: (words: string) => void }) { return <span className="ws-told" data-words={value || placeholder}><textarea rows={1} aria-label={label} readOnly={fixed} value={value} placeholder={placeholder} onChange={(event) => onChange(event.target.value)} /></span> }
