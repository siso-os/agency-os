// origin: siso build. "Try it" preview showing both roads of every fork without sending, and the step-by-step run road with stop and retry controls.
import { useState } from 'react'
import { Check, CircleAlert, Clock, Pause, RotateCcw, Square } from 'lucide-react'
import { Button } from '@siso-blocks/bos/ui'
import { Face } from '@siso-blocks/bos'
import { AgentFace } from '../agents/face.tsx'
import { useAll, useBox, useHouse, usePeople } from '../base/box.ts'
import { Fill } from '../base/fill.tsx'
import { hrefOf, nameOf, rowName, type On } from '../base/links.ts'
import type { Did, Ran, Rule } from '../base/model.ts'
import { Faces } from '../base/parts.tsx'
import { clock, when as whenSaid, words } from '../base/words.ts'
import { dayKey, dayWords } from '../fields/values.ts'
import { example, MAX_EACH, previewRule, retryRun, stopRun, type PreviewNode } from './run.ts'
import { DO_ICON, spanSaid, Tile, useRuleWords } from './say.tsx'
import { whySaid } from './why.ts'

const useT = words(
  {
    tryIt: 'Try it', dryRun: 'Only a look: nothing is sent', with: 'With', nothing: 'No row suits it yet',
    nobody: 'Nobody to tell', gone: 'What it needs is not here',
    takesRoad: 'This one takes this road', otherRoad: 'Otherwise', ifYes: 'Then',
    ifNo: 'Otherwise', waitMet: 'If it happens in time', waitElse: 'If not',
    waitUntil: 'Waits until {time}', waitFor: 'Waits {span}',
    eachCount: '{n} matching', eachCapped: 'First {max} of {total} (limit {max})', eachEmpty: 'No matching items',
    ran: 'Runs', never: 'Not run yet',
    s_done: 'Done', s_waiting: 'Waiting', s_running: 'Running', s_failed: 'Failed', s_stopped: 'Stopped', s_skipped: 'Skipped',
    waitingUntil: 'Waiting until {time}',
    stopOne: 'Stop this one', tryAgain: 'Try again from here', moreWell: 'and {n} more steps that went well', byHand: 'Waits for one of us to send it: {who}',
    out_yes: 'matched', out_no: 'otherwise', out_met: 'happened', out_timeout: 'time ran out',
  },
  {
    tryIt: 'Chạy thử', dryRun: 'Chỉ xem thử, không gửi gì đi', with: 'Với', nothing: 'Chưa có dòng nào phù hợp',
    nobody: 'Không có ai để báo', gone: 'Thứ nó cần không còn ở đây',
    takesRoad: 'Dòng này đi nhánh này', otherRoad: 'Nhánh còn lại', ifYes: 'Nếu thoả điều kiện',
    ifNo: 'Nếu không thì', waitMet: 'Nếu kịp', waitElse: 'Nếu không',
    waitUntil: 'Chờ đến {time}', waitFor: 'Chờ {span}',
    eachCount: '{n} mục phù hợp', eachCapped: '{max} đầu tiên trong {total} mục (tối đa {max})', eachEmpty: 'Chưa có mục nào phù hợp',
    ran: 'Các lượt chạy', never: 'Chưa chạy lần nào',
    s_done: 'Đã xong', s_waiting: 'Đang chờ', s_running: 'Đang chạy', s_failed: 'Thất bại', s_stopped: 'Đã dừng', s_skipped: 'Đã bỏ qua',
    waitingUntil: 'Chờ đến {time}',
    stopOne: 'Dừng lượt này', tryAgain: 'Thử lại từ đây', moreWell: 'và {n} bước nữa đã xong', byHand: 'Chờ một người gửi tay: {who}',
    out_yes: 'đúng điều kiện', out_no: 'nhánh ngược lại', out_met: 'đã xảy ra', out_timeout: 'hết thời gian',
  },
)

const untilLabel = (at: number) => `${dayWords(dayKey(at))}, ${clock(at)}`

/** "Try it": previews every step and BOTH roads of any fork or wait-until with a real row, without sending anything. */
export function TryIt({ rule }: { rule: Rule }) {
  const box = useBox(), t = useT(), [look, setLook] = useState<string>()
  const rows = useAll('row'), orders = useAll('order')
  const table = 'table' in rule.when ? rule.when.table : undefined
  const fire = example(box, rule, look), by = box.one('person', rule.by)
  if (!rule.then.length) return null
  const someRows = table ? rows.filter((one) => one.table === table && !one.bin).slice(-60).reverse() : []
  const someOrders = rule.when.is === 'quote' ? orders.filter((o) => o.quote).slice(-30).reverse()
    : rule.when.is === 'asked' ? orders.filter((o) => o.asked?.score !== undefined).slice(-30).reverse() : []
  const nodes = fire ? previewRule(box, rule, fire) : []
  return (
    <section className="ws-look-at">
      <header className="ws-look-head">
        <h2>{t.tryIt}</h2>
        <small>{t.dryRun}</small>
      </header>
      {!fire ? <p className="ws-none">{t.nothing}</p> : <>
        {fire.row && someRows.length ? (
          <p>{t.with} <Fill label={t.with} said={rowName(box, fire.row.id) || '…'} items={someRows.map((one) => ({ id: one.id, label: rowName(box, one.id) || '…' }))} chosen={[fire.row.id]} onPick={setLook} /></p>
        ) : fire.on?.of === 'order' && someOrders.length ? (
          <p>{t.with} <Fill label={t.with} said={box.one('order', fire.on.id)?.number ?? '…'} items={someOrders.map((one) => ({ id: one.id, label: `${one.number} · ${one.who}` }))} chosen={[fire.on.id]} onPick={setLook} /></p>
        ) : null}
        <PreviewList nodes={nodes} by={by?.name ?? ''} photo={by?.photo} />
      </>}
    </section>
  )
}

function PreviewList({ nodes, by, photo }: { nodes: PreviewNode[]; by: string; photo?: string }) {
  const box = useBox(), t = useT(), w = useRuleWords(), { lang } = useHouse()
  if (!nodes.length) return null
  return (
    <ul className="ws-preview-list">
      {nodes.map((node, idx) => {
        if (node.kind === 'act') {
          const { act, did } = node
          return (
            <li key={`${act.id}-${idx}`}>
              <Arrives did={did} room={act.do === 'say' ? box.one('room', act.room)?.name : undefined} into={act.do === 'add' ? box.one('table', act.table)?.name : undefined} by={by} photo={photo} none={act.do === 'tell' ? t.nobody : t.gone} kind={w[`d_${act.do}`]} />
            </li>
          )
        }
        if (node.kind === 'wait') {
          const text = node.until ? t.waitUntil.replace('{time}', untilLabel(node.until))
            : node.act.for.is !== 'day' ? t.waitFor.replace('{span}', spanSaid(w, node.act.for.count, node.act.for.unit)) : w.d_wait
          return (
            <li key={`${node.act.id}-${idx}`} className="ws-preview-block">
              <div className="ws-arrives" data-wrong={node.wrong || undefined}>
                <Tile of={DO_ICON.wait} size={30} />
                <span><small>{w.d_wait}</small><b>{node.wrong ? whySaid('missing_date', lang) : text}</b></span>
              </div>
              {node.met?.length || node.else?.length ? (
                <div className="ws-preview-fork">
                  {node.met?.length ? <div className="ws-preview-road"><h4>{t.waitMet}</h4><PreviewList nodes={node.met} by={by} photo={photo} /></div> : null}
                  {node.else?.length ? <div className="ws-preview-road"><h4>{t.waitElse}</h4><PreviewList nodes={node.else} by={by} photo={photo} /></div> : null}
                </div>
              ) : null}
            </li>
          )
        }
        if (node.kind === 'if') {
          return (
            <li key={`${node.act.id}-${idx}`} className="ws-preview-block">
              <div className="ws-preview-fork">
                <div className="ws-preview-road" data-taken={node.matched ? '' : undefined} data-dim={!node.matched ? '' : undefined}>
                  <h4><span>{t.ifYes}</span>{node.matched ? <em>{t.takesRoad}</em> : null}</h4>
                  <PreviewList nodes={node.yes} by={by} photo={photo} />
                </div>
                {node.no.length ? (
                  <div className="ws-preview-road" data-taken={!node.matched ? '' : undefined} data-dim={node.matched ? '' : undefined}>
                    <h4><span>{t.ifNo}</span>{!node.matched ? <em>{t.takesRoad}</em> : null}</h4>
                    <PreviewList nodes={node.no} by={by} photo={photo} />
                  </div>
                ) : null}
              </div>
            </li>
          )
        }
        return (
          <li key={`${node.act.id}-${idx}`} className="ws-preview-block">
            <div className="ws-arrives" data-wrong={node.wrong || undefined}>
              <Tile of={DO_ICON.each} size={30} />
              <span>
                <small>{w.d_each}</small>
                <b>{node.capped ? t.eachCapped.replaceAll('{max}', String(MAX_EACH)).replace('{total}', String(node.total)) : node.total ? t.eachCount.replace('{n}', String(node.count)) : t.eachEmpty}</b>
              </span>
            </div>
            {node.sample.length ? (
              <div className="ws-preview-road">
                {node.sample.map((item, n) => (
                  <div key={n} className="ws-preview-item">
                    <h4>{item.label}</h4>
                    <PreviewList nodes={item.nodes} by={by} photo={photo} />
                  </div>
                ))}
              </div>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}

function Arrives({ did, room, into, by, photo, none, kind }: { did: Did; room?: string; into?: string; by: string; photo?: string; none: string; kind: string }) {
  const agent = usePeople().get(did.who?.[0] ?? '')
  if (did.wrong) return <div className="ws-arrives" data-wrong=""><CircleAlert aria-hidden="true" /><span><b>{kind}</b><small>{none}</small></span></div>
  if (did.do === 'tell') return <div className="ws-arrives"><Face name={by} src={photo} size={34} /><span><b>{did.words}</b><small><Faces ids={did.who!} size={20} names={did.who!.length === 1} /></small></span></div>
  if (did.do === 'give') return <div className="ws-arrives"><Tile of={DO_ICON.give} size={34} /><span><small>{kind}</small><Faces ids={did.who!} size={22} names /></span></div>
  if (did.do === 'say') return <div className="ws-arrives"><Face name={by} src={photo} size={34} /><span><small>{room}</small>{did.words}</span></div>
  return <div className="ws-arrives">{did.do === 'job' ? <AgentFace person={agent} size={34} /> : <Tile of={DO_ICON[did.do]} size={34} />}<span><small>{into ?? kind}</small><b>{did.words}</b></span></div>
}

/** A list of two hundred is not two hundred lines: its first few, and everything that did not go well. */
function shownOf(all: readonly Did[]): Did[] {
  let some = 0
  return all.filter((did) => !did.path?.includes('[') || (did.state && did.state !== 'done') || some++ < LIST_SHOWN)
}
const LIST_SHOWN = 9
/** Runs of a rule shown as step-by-step roads: done, waiting until when, failed and why; with stop and retry controls. */
export function RunRoad({ runs }: { runs: Ran[] }) {
  const box = useBox(), t = useT(), w = useRuleWords(), { lang } = useHouse()
  const [open, setOpen] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const onName = (on: NonNullable<Ran['on']>) => (
    on.of === 'bill' ? box.one('bill', on.id)?.who ?? on.id
      : on.of === 'room' ? box.one('room', on.id)?.name ?? on.id
        : on.of === 'order' ? `${box.one('order', on.id)?.number ?? on.id} · ${box.one('order', on.id)?.who ?? ''}`.replace(/ · $/, '')
          : nameOf(box)(on.of, on.id)
  )
  const actOn = async (ran: Ran, does: 'stop' | 'retry') => {
    setBusy(ran.id)
    try {
      if (box.source.ruleRun) await box.source.ruleRun(ran.id, does)
      else if (does === 'stop') stopRun(box, ran.id)
      else retryRun(box, ran.id)
    } finally {
      setBusy(null)
    }
  }
  return (
    <section>
      <h2>{t.ran}</h2>
      {runs.length ? (
        <ul className="ws-rule-ran">
          {runs.slice(0, 12).map((one) => {
            const state = one.state ?? (one.did.some((d) => d.wrong) ? 'failed' : 'done')
            const active = state === 'waiting' || state === 'running' || state === 'failed'
            const expanded = open === one.id || (open === null && active)
            return (
              <li key={one.id} data-state={state}>
                <div className="ws-ran-head">
                  <button type="button" className="ws-ran-toggle" aria-expanded={expanded} onClick={() => setOpen(expanded ? '' : one.id)}>
                    <span className="ws-ran-dot" data-state={state} aria-hidden="true">
                      {state === 'waiting' ? <Clock /> : state === 'failed' ? <CircleAlert /> : state === 'stopped' ? <Pause /> : <Check />}
                    </span>
                    <span className="ws-ran-title">
                      <b>{one.on ? onName(one.on) : t[`s_${state}` as 's_done']}</b>
                      <small>
                        <time dateTime={new Date(one.at).toISOString()}>{whenSaid(one.at)}</time>
                        {expanded && active ? '' : ' · '}
                        {expanded && active ? '' : state === 'waiting' && one.wait ? t.waitingUntil.replace('{time}', untilLabel(one.wait.until))
                          : state === 'failed' || state === 'stopped' ? `${t[`s_${state}` as 's_failed']}${one.why ? ` · ${whySaid(one.why, lang)}` : ''}`
                            : t[`s_${state}` as 's_done']}
                      </small>
                    </span>
                  </button>
                  {one.on ? <a className="ws-quiet ws-ran-link" href={hrefOf(box, one.on as On)} aria-label={onName(one.on)}>↗</a> : null}
                </div>
                {expanded ? (
                  <div className="ws-ran-road">
                    <ol>
                      {shownOf(one.did).map((did, idx) => {
                        const ds = did.state ?? (did.wrong ? 'failed' : 'done')
                        const detail = did.do === 'wait' && did.state === 'waiting' && did.until
                          ? t.waitingUntil.replace('{time}', untilLabel(did.until))
                          : did.outcome ? t[`out_${did.outcome}` as 'out_yes']
                            : did.capped && did.words ? did.words
                              : did.hand?.length ? t.byHand.replace('{who}', did.hand.map((id) => rowName(box, id)).filter(Boolean).join(', '))
                              : did.why ? whySaid(did.why, lang)
                                : did.words
                        return (
                          <li key={`${did.path ?? did.id}-${idx}`} data-state={ds}>
                            <Tile of={DO_ICON[did.do]} size={24} />
                            <span>
                              <b>{w[`d_${did.do}`]}{did.item ? ` · ${did.item}` : ''}</b>
                              {detail ? <small>{detail}</small> : null}
                            </span>
                            <em data-state={ds}>{t[`s_${ds}` as 's_done']}</em>
                          </li>
                        )
                      })}
                    </ol>
                    {one.did.length > shownOf(one.did).length ? <small className="ws-ran-more">{t.moreWell.replace('{n}', String(one.did.length - shownOf(one.did).length))}</small> : null}
                    {state === 'waiting' || state === 'running' ? (
                      <div className="ws-ran-actions">
                        <Button variant="outline" size="sm" disabled={busy === one.id} onClick={() => void actOn(one, 'stop')}><Square aria-hidden="true" />{t.stopOne}</Button>
                      </div>
                    ) : state === 'failed' ? (
                      <div className="ws-ran-actions">
                        <Button variant="outline" size="sm" disabled={busy === one.id} onClick={() => void actOn(one, 'retry')}><RotateCcw aria-hidden="true" />{t.tryAgain}</Button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      ) : <p className="ws-none">{t.never}</p>}
    </section>
  )
}
