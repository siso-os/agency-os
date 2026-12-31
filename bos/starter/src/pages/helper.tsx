// origin: siso build. The assistant: ask it, watch what it is doing, and say yes before it changes anything.
import { useState } from 'react'
import { AskBox } from '@siso-blocks/ui'
import { ActionCard, AgentPlan, AssistantAnswer, Orb, useTimer, type OrbState } from '@siso-blocks/bos'
import { useDesk } from '../desk.tsx'
import { Panel, Two } from './bits.tsx'

export function HelperPage() {
  const desk = useDesk(), { b, t } = desk, { helper } = b
  const [asked, setAsked] = useState<string | null>(null), [state, setState] = useState<OrbState>('idle'), [shown, setShown] = useState(0), timer = useTimer()
  // The answer is made up and written out a few letters at a time, as a real one arrives.
  const ask = (question: string) => {
    const write = (at: number) => { setState('speaking'); setShown(at); timer.start(() => (at < helper.answer.length ? write(at + 3) : setState('idle')), 24) }
    setAsked(question); setShown(0); setState('thinking'); timer.start(() => write(3), 200)
  }
  return (
    <Two side={<>
      <AgentPlan title={helper.plan.title} defaultOpen steps={helper.plan.steps.map((title, i) => ({ id: `${i}`, title, status: i < helper.plan.at ? 'done' : i === helper.plan.at ? 'active' : 'pending' }))} onStop={() => desk.say(helper.plan.title)} />
      <ActionCard helper={helper.name} sentence={helper.act.sentence} facts={helper.act.facts} reaches={helper.act.reaches} reversible={helper.act.reversible} changes={[{ id: 'a', field: helper.act.field, before: helper.act.before, after: helper.act.after }] as never} onApprove={() => 'ok'} onRefuse={() => {}} onUndo={() => {}} />
    </>}>
      <Panel className="st-helper">
        <Orb state={state} size={132} level={.6} />
        <h1>{asked ?? helper.hello}</h1>
        {asked ? <AssistantAnswer answerState={shown === 0 ? 'generating' : shown < helper.answer.length ? 'streaming' : 'complete'} text={helper.answer.slice(0, shown)} author={helper.name} onFeedback={() => {}} /> : null}
        <AskBox onAsk={ask} label={t.ask} placeholder={t.ask} collapsible={false} defaultOpen suggestions={asked ? undefined : helper.asks} busy={state === 'thinking' || state === 'speaking'} />
      </Panel>
    </Two>
  )
}
