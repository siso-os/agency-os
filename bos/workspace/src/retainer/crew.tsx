// origin: siso build. Who leads it, and who keeps how many half days a week free for it.
import { useState } from 'react'
import { X } from 'lucide-react'
import { Button, QuantityStepper, SearchSelect } from '@siso-blocks/bos/ui'
import { useBox, usePeople } from '../base/box.ts'
import type { Monthly } from './kinds.ts'
import { Faces } from '../base/parts.tsx'
import { works } from '../base/line.ts'
import { useNames } from './parts.tsx'
import { fill, useT } from './say.ts'

export function PickWho({ label, value, onPick, not = [] }: { label: string; value: string | undefined; onPick: (id: string | undefined) => void; not?: string[] }) {
  const people = usePeople(), t = useT(); return <SearchSelect label={label} placeholder={label} emptyMessage={t.none} value={value ?? null} onValueChange={(id) => onPick(id ?? undefined)} options={[...people.values()].filter((one) => works(one) && !not.includes(one.id)).sort((a, z) => a.name.localeCompare(z.name)).map((one) => ({ value: one.id, label: one.name, hint: one.role, mark: <Faces ids={[one.id]} size={22} /> }))} />
}
export function Crew({ one, onDone }: { one: Monthly; onDone: () => void }) {
  const box = useBox(), t = useT(), names = useNames(), [crew, setCrew] = useState(one.crew ?? {}), [whose, setWhose] = useState(one.whose), all = Object.keys(crew)
  return (
    <form className="ws-ret-form" onSubmit={(event) => { event.preventDefault(); const some = Object.fromEntries(Object.entries(crew).filter(([, n]) => n > 0)); box.patch('deal', one.id, { whose, crew: Object.keys(some).length ? some : undefined }); onDone() }}>
      <PickWho label={t.lead} value={whose} onPick={(id) => { if (id) setWhose(id) }} />
      <p className="ws-ret-hint">{all.length ? t.crewLine : fill(t.crewNone, { n: names(whose) })}</p>
      {all.length ? <ul className="ws-ret-many">{all.map((who) => <li key={who}><Faces ids={[who]} size={28} names /><QuantityStepper hideLabel label={`${names(who)}, ${t.half}`} value={crew[who]!} min={0} max={14} onValueChange={(n) => setCrew({ ...crew, [who]: n ?? 0 })} /><Button type="button" variant="ghost" size="icon" aria-label={`${t.out}: ${names(who)}`} onClick={() => { const { [who]: _gone, ...rest } = crew; setCrew(rest) }}><X aria-hidden="true" /></Button></li>)}</ul> : null}
      <PickWho key={all.length} label={t.person} value={undefined} not={all} onPick={(id) => { if (id) setCrew({ ...crew, [id]: 2 }) }} />
      <div className="ws-ret-acts"><Button type="button" variant="ghost" onClick={onDone}>{t.cancel}</Button><Button type="submit">{t.save}</Button></div>
    </form>
  )
}
