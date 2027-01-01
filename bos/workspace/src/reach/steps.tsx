// origin: siso build. Visual sequence rail with chip blanks, drag and keyboard reordering, inline editing, live counts, and "Try it on" preview.
import { useMemo, useState, type DragEvent, type KeyboardEvent } from 'react'
import { AlertTriangle, ArrowDown, ArrowUp, GripVertical, Pencil, Plus, Trash2, X } from 'lucide-react'
import { Button, Input, SearchSelect, useToast } from '@siso-blocks/bos/ui'
import { useAll, useBox, useHouse, useMe } from '../base/box.ts'
import { newId, type Chase, type ChaseStep, type ReachChannel } from '../base/model.ts'
import { Nothing } from '../base/nothing.tsx'
import { lintMessage } from './check.ts'
import { ChannelMenu, CH_ICON, useChannelWord } from './parts.tsx'
import type { DeskItem } from './queue.ts'
import { TEMPLATE_TOKENS, addStep, commitChase, moveStep, readyChases, removeStep, renderTemplate, serializeTemplate, splitTemplate, stepCountsOf, updateStep, type TemplatePart } from './steps.ts'
import { useReachT } from './words.ts'
import { calledBy } from '../base/called.ts'

function useTokenWord() {
  const t = useReachT()
  return (tok: string) => (tok === 'name' ? t.tokName : tok === 'source' ? t.tokSource : tok === 'sender' ? t.tokSender : tok)
}

/** Draw template text with small chips in place of raw braces. */
export function TemplateChips({ text }: { text: string }) {
  const word = useTokenWord()
  const parts = splitTemplate(text)
  return (
    <span className="rc-chip-line">
      {parts.map((part, idx) =>
        part.kind === 'token' ? (
          <span key={idx} className="rc-tok">{word(part.token)}</span>
        ) : (
          <span key={idx}>{part.value}</span>
        ),
      )}
    </span>
  )
}

/** Editable text box holding real inline blank chips alongside editable text runs. */
function ChipEditor({ value, onChange, ariaLabel }: { value: string; onChange: (next: string) => void; ariaLabel: string }) {
  const t = useReachT(), word = useTokenWord()
  const parts = useMemo(() => splitTemplate(value), [value])

  const emit = (next: TemplatePart[]) => {
    const merged: TemplatePart[] = []
    for (const part of next) {
      const prev = merged.at(-1)
      if (part.kind === 'text' && prev?.kind === 'text') prev.value += part.value
      else merged.push({ ...part })
    }
    onChange(serializeTemplate(merged))
  }

  const updateText = (idx: number, nextVal: string) => {
    emit(parts.map((p, i) => (i === idx ? { kind: 'text', value: nextVal } : p)))
  }

  const removeChip = (idx: number) => {
    const next = parts.filter((_, i) => i !== idx)
    emit(next.length ? next : [{ kind: 'text', value: '' }])
  }

  const insertToken = (tok: string) => {
    const last = parts.at(-1)
    const prefix = last?.kind === 'text' && last.value.length > 0 && !/\s$/.test(last.value) ? ' ' : ''
    emit([...parts, ...(prefix ? [{ kind: 'text' as const, value: prefix }] : []), { kind: 'token', token: tok }, { kind: 'text', value: ' ' }])
  }

  return (
    <div className="rc-chip-editor">
      <div className="rc-chip-box" role="group" aria-label={ariaLabel}>
        {parts.map((part, idx) =>
          part.kind === 'token' ? (
            <span key={`t-${idx}`} className="rc-tok rc-tok-edit">
              {word(part.token)}
              <button type="button" aria-label={`${t.stepsDelete}: ${word(part.token)}`} onClick={() => removeChip(idx)}>
                <X aria-hidden="true" />
              </button>
            </span>
          ) : (
            <textarea
              key={`s-${idx}`}
              rows={1}
              className="rc-chip-input"
              aria-label={ariaLabel}
              value={part.value}
              cols={Math.max(2, part.value.length + 1)}
              onChange={(e) => updateText(idx, e.target.value.replace(/\n/g, ' '))}
            />
          ),
        )}
      </div>
      <div className="rc-tok-bar">
        <small>{t.tokAdd}:</small>
        {TEMPLATE_TOKENS.map((tok) => (
          <button key={tok} type="button" className="rc-tok-add" onClick={() => insertToken(tok)}>
            + {word(tok)}
          </button>
        ))}
      </div>
    </div>
  )
}

export function StepsTab({ items }: { items: DeskItem[] }) {
  const box = useBox(), house = useHouse(), me = useMe(), t = useReachT(), { toast } = useToast()
  const chases = useAll('chase')
  const reaches = useAll('reach')
  const [editingId, setEditingId] = useState<string>()
  const [previewLeadId, setPreviewLeadId] = useState<string>(() => items[0]?.id ?? '')

  const channelLabel = useChannelWord()
  const previewLead = items.find((i) => i.id === previewLeadId) ?? items[0]

  const addReady = () => {
    const ready = readyChases(house.lang, box.me, Date.now())
    let added = 0
    box.together(() => {
      for (const one of ready) {
        if (!box.one('chase', one.id)) { box.put('chase', one); added += 1 }
      }
    })
    toast({ type: 'success', title: added ? t.stepsUseReady : t.stepsTitle })
  }

  const createNew = () => {
    const fresh: Chase = {
      id: newId(),
      name: t.stepsNewName,
      channel: 'email',
      dailyCap: 25,
      steps: addStep([], 'email', house.lang),
      by: box.me,
      at: Date.now(),
    }
    commitChase(box, fresh)
    setEditingId(fresh.id)
  }

  if (!chases.length) {
    return (
      <Nothing under scene="road-map" title={t.stepsEmpty} line={t.stepsEmptyLine}>
        <Button onClick={addReady}><Plus size={16} aria-hidden="true" />{t.stepsUseReady}</Button>
      </Nothing>
    )
  }

  return (
    <div className="rc-steps-list">
      <div className="rc-steps-bar">
        <div className="rc-try-pick">
          <SearchSelect label={t.stepsTryOn} options={items.map((one) => ({ value: one.id, label: one.name, hint: one.source }))} value={previewLead?.id ?? null} onValueChange={(next) => { if (next) setPreviewLeadId(next) }} />
        </div>
        <Button {...(editingId ? { variant: 'outline' as const } : {})} onClick={createNew}><Plus aria-hidden="true" />{t.stepsNew}</Button>
      </div>

      {chases.map((chase) => (
        <ChaseBlock
          key={chase.id}
          chase={chase}
          reaches={reaches}
          editing={editingId === chase.id}
          onToggleEdit={() => setEditingId((cur) => (cur === chase.id ? undefined : chase.id))}
          channelLabel={channelLabel}
          previewLead={previewLead}
          senderName={me.name}
        />
      ))}
    </div>
  )
}

function ChaseBlock({
  chase,
  reaches,
  editing,
  onToggleEdit,
  channelLabel,
  previewLead,
  senderName,
}: {
  chase: Chase
  reaches: ReturnType<typeof useAll<'reach'>>
  editing: boolean
  onToggleEdit: () => void
  channelLabel: (ch: ReachChannel) => string
  previewLead?: DeskItem
  senderName: string
}) {
  const box = useBox(), house = useHouse(), t = useReachT(), { toast } = useToast()
  const [draft, setDraft] = useState<Chase>(chase)
  const [dragIdx, setDragIdx] = useState<number | null>(null)
  const [overIdx, setOverIdx] = useState<number | null>(null)
  const shown = editing ? draft : chase
  const counts = useMemo(() => stepCountsOf(shown, reaches), [shown, reaches])
  const Icon = CH_ICON[shown.channel]

  const startEdit = () => {
    setDraft(chase)
    onToggleEdit()
  }

  const save = () => {
    commitChase(box, draft)
    onToggleEdit()
    toast({ type: 'success', title: t.stepsSaved })
  }

  const reorder = (from: number, to: number) => {
    if (from === to) return
    setDraft((cur) => ({ ...cur, steps: moveStep(cur.steps, from, to) }))
  }

  const onGripKey = (idx: number) => (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowUp' && idx > 0) { event.preventDefault(); reorder(idx, idx - 1) }
    else if (event.key === 'ArrowDown' && idx < draft.steps.length - 1) { event.preventDefault(); reorder(idx, idx + 1) }
  }

  const onDrop = (to: number) => (event: DragEvent) => {
    event.preventDefault()
    if (dragIdx !== null) reorder(dragIdx, to)
    setDragIdx(null)
    setOverIdx(null)
  }

  const patchStep = (idx: number, patch: Partial<ChaseStep>) => {
    setDraft((cur) => ({ ...cur, steps: updateStep(cur.steps, idx, patch) }))
  }

  const waitText = (days: number) => (days <= 0 ? t.stepsDay0 : days === 1 ? t.stepsDayLater : t.stepsLater.replace('{n}', String(days)))

  return (
    <section className="rc-chase">
      <div className="rc-chase-head">
        {editing ? (
          <div className="rc-chase-edit-head">
            <Input aria-label={t.stepsName} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            <label className="rc-small-field">
              <span>{t.stepsCapLabel}</span>
              <Input type="number" min={0} max={500} value={String(draft.dailyCap)} onChange={(e) => setDraft({ ...draft, dailyCap: Number(e.target.value) || 0 })} />
            </label>
          </div>
        ) : (
          <h3>{shown.name}</h3>
        )}
        <div className="rc-chase-meta">
          {!editing ? (
            <>
              <span className="rc-how"><Icon size={14} aria-hidden="true" />{channelLabel(shown.channel)}</span>
              <span>{t.stepsCapLabel}: {shown.dailyCap}</span>
              <Button variant="outline" onClick={startEdit}><Pencil aria-hidden="true" />{t.stepsEdit}</Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={onToggleEdit}>{t.cancel}</Button>
              <Button onClick={save}>{t.stepsDone}</Button>
            </>
          )}
        </div>
      </div>

      <ol className="rc-rail">
        {shown.steps.map((step, idx) => {
          const SIcon = CH_ICON[step.channel]
          const warnings = lintMessage(step.body).filter((i) => i.kind === 'promise')
          const stat = counts[idx] ?? { standing: 0, answered: 0 }
          const preview = previewLead ? renderTemplate(step.body, { name: previewLead.name, source: previewLead.source, sender: senderName }) : ''
          return (
            <li
              key={step.id}
              className="rc-stop"
              data-end={step.end || undefined}
              data-over={overIdx === idx || undefined}
              draggable={editing}
              onDragStart={editing ? (e) => { e.dataTransfer.setData('text/plain', step.id); e.dataTransfer.effectAllowed = 'move'; setDragIdx(idx) } : undefined}
              onDragOver={editing ? (e) => { e.preventDefault(); setOverIdx(idx) } : undefined}
              onDragLeave={editing ? () => setOverIdx((cur) => (cur === idx ? null : cur)) : undefined}
              onDrop={editing ? onDrop(idx) : undefined}
              onDragEnd={editing ? () => { setDragIdx(null); setOverIdx(null) } : undefined}
            >
              {idx > 0 ? <span className="rc-wait">{waitText(step.waitDays)}</span> : null}
              <div className="rc-stop-row">
                <div className="rc-stop-node" aria-hidden="true"><SIcon size={16} /></div>
                <div className="rc-stop-body">
                  {editing ? (
                    <div className="rc-stop-edit">
                      <div className="rc-stop-edit-top">
                        <button type="button" className="rc-grip" aria-label={t.stepsDrag} title={t.stepsDrag} onKeyDown={onGripKey(idx)}>
                          <GripVertical aria-hidden="true" />
                        </button>
                        <Input aria-label={t.stepsStepLabel} value={step.label} onChange={(e) => patchStep(idx, { label: e.target.value })} />
                        <ChannelMenu label={t.stepsChannel} value={step.channel} onChange={(channel) => patchStep(idx, { channel })} />
                        <label className="rc-wait-input">
                          <span>{t.stepsWaitLabel}</span>
                          <Input type="number" min={0} max={365} value={String(step.waitDays)} onChange={(e) => patchStep(idx, { waitDays: Math.max(0, Number(e.target.value) || 0) })} />
                        </label>
                        <button type="button" className="rc-icon-btn" aria-label={t.stepsMoveUp} disabled={idx === 0} onClick={() => reorder(idx, idx - 1)}><ArrowUp aria-hidden="true" /></button>
                        <button type="button" className="rc-icon-btn" aria-label={t.stepsMoveDown} disabled={idx === draft.steps.length - 1} onClick={() => reorder(idx, idx + 1)}><ArrowDown aria-hidden="true" /></button>
                        <button type="button" className="rc-icon-btn" aria-label={t.stepsDelete} disabled={draft.steps.length <= 1} onClick={() => setDraft((cur) => ({ ...cur, steps: removeStep(cur.steps, idx) }))}><Trash2 aria-hidden="true" /></button>
                      </div>
                      <ChipEditor value={step.body} ariaLabel={step.label} onChange={(body) => patchStep(idx, { body })} />
                    </div>
                  ) : (
                    <>
                      <div className="rc-stop-head">
                        <b>{step.label}</b>
                        <span className="rc-stop-ch">{channelLabel(step.channel)}</span>
                        {step.end ? <span className="rc-stop-end">{t.stepsEnd}</span> : null}
                      </div>
                      <p className="rc-stop-text"><TemplateChips text={step.body} /></p>
                      {preview ? (
                        <p className="rc-stop-preview">
                          <small>{t.stepsTryOn} {calledBy(previewLead!.name, house.lang)}:</small> {preview}
                        </p>
                      ) : null}
                      {warnings.map((w) => (
                        <small key={w.match} className="rc-lint-inline"><AlertTriangle size={12} aria-hidden="true" />{t.lintPromise.replace('{word}', w.match)}</small>
                      ))}
                    </>
                  )}
                </div>
                <div className="rc-stop-stats">
                  <span>{t.stepsHere.replace('{n}', String(stat.standing))}</span>
                  <span data-has={stat.answered > 0 || undefined}>{t.stepsAnswered.replace('{n}', String(stat.answered))}</span>
                </div>
              </div>
            </li>
          )
        })}
      </ol>

      {editing ? (
        <div className="rc-compose-tools">
          <Button variant="outline" onClick={() => setDraft((cur) => ({ ...cur, steps: addStep(cur.steps, cur.channel, house.lang) }))}>
            <Plus aria-hidden="true" />{t.stepsAdd}
          </Button>
        </div>
      ) : null}
    </section>
  )
}
