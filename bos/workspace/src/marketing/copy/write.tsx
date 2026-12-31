// origin: a partner's screen, taken over as code and set on the box. What has no words yet, what sells first on top; the picked one stands large and is written.
import { useMemo, useState } from 'react'
import { Button, SearchInput, useToast } from '@siso-blocks/bos/ui'
import { best, useSideBySide } from '@siso-blocks/bos/desk'
import { useBox, useMe } from '../../base/box.ts'
import { hrefOf } from '../../base/links.ts'
import { Nothing } from '../../base/nothing.tsx'
import { go, to } from '../../base/words.ts'
import { fill } from '../said.ts'
import { mayFill, writeOn } from './acts.ts'
import { foundIn, placeOf, type Todo } from './batch.ts'
import { passes, type Draft } from './check.ts'
import { Fields, Finds, draftOf } from './parts.tsx'
import { useCopyWords } from './said.ts'
import { Large, Side } from './side.tsx'

const SHOWN = 100
export function Write({ todo, some, others, picked, may, onHave }: { todo: Todo[]; /** A column holds the words. */ some: boolean; others: Parameters<typeof foundIn>[2]; picked?: string; may: boolean; onHave?: (good: string) => void }) {
  const t = useCopyWords(), box = useBox(), me = useMe(), beside = useSideBySide(), { toast } = useToast(), [query, setQuery] = useState(''), [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const found = useMemo(() => best(query, todo, (one) => ({ label: one.good.name, codes: one.good.codes })), [query, todo]), rows = found.slice(0, SHOWN), open = todo.find((one) => one.good.id === picked) ?? (beside ? rows[0] : undefined), at = open && placeOf(box, open.good.id), pick = (id?: string) => go('words', ...(id ? ['todo', id] : []))
  if (!todo.length) return some ? <Nothing scene="all-done" under title={t.noneTodo} /> : <Nothing scene="reading-room" under title={t.noPlaceTitle} line={t.noPlaceWhy}><Button render={<a href={to('tables')} />} nativeButton={false}>{t.openTables}</Button></Nothing>
  const draft = at && (drafts[at.row.id] ?? draftOf(at)), touched = !!at && !!drafts[at.row.id], fits = !!at && mayFill(box, me, at.row.id) && may, finds = at && draft && touched ? foundIn(box, { good: at.row.id, ...draft }, others) : [], ready = touched && passes(finds), lacks = (one: Todo) => fill(t.lacks, { what: one.lacks.map((field) => field.name.toLowerCase()).join(', ') })
  const save = () => {
    if (!at || !draft || !ready || writeOn(box, at.row.id, draft)) return
    const n = rows.findIndex((one) => one.good.id === at.row.id), next = rows[n + 1] ?? rows[n - 1]; pick(beside ? next?.good.id : undefined); setDrafts(({ [at.row.id]: _, ...rest }) => rest); toast({ type: 'success', title: fill(t.saved, { name: at.name }), action: { label: t.undo, onClick: () => { box.undo() } } })
  }
  return (
    <Side label={t.todo} open={open?.good.id} picked={!!picked && !!open} onPick={pick} lines={rows.map((one) => ({ id: one.good.id, name: one.good.name, hint: one.with ? t.written : lacks(one), ...(one.good.picture ? { picture: one.good.picture } : {}) }))}
      tools={todo.length > 8 ? <SearchInput label={t.find} placeholder={t.find} value={query} onValueChange={setQuery} /> : null} after={found.length > SHOWN ? <p className="ws-mk-small">{fill(t.more, { n: SHOWN, all: found.length })}</p> : rows.length ? null : <p className="ws-mk-small">{t.noneFound}</p>}>
      {at && draft && open ? <Large id={open.good.id} name={open.good.name} picture={open.good.picture} says={<>{lacks(open)} <a href={hrefOf(box, { of: 'row', id: at.row.id })}>{t.open}</a></>}>
        {fits ? <form className="ws-mk-fields" onSubmit={(event) => { event.preventDefault(); save() }} onKeyDown={(event) => { if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) { event.preventDefault(); save() } }}>
          <Fields at={at} draft={draft} set={(next) => setDrafts((all) => ({ ...all, [at.row.id]: next }))} />
          {touched && (draft.words.trim() || finds.some((one) => one.is !== 'none')) ? <Finds found={finds} /> : null}
          <div className="ws-mk-says1"><Button type="submit" disabled={!ready}>{t.save}</Button>{onHave && !open.with ? <Button variant="outline" onClick={() => onHave(at.row.id)}>{t.haveIt}</Button> : null}</div>
        </form> : <p className="ws-mk-small">{t.mayNot}</p>}
      </Large> : null}
    </Side>
  )
}
