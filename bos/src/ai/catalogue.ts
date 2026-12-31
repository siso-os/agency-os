// origin: siso build (x50-bank). The AI components' bank entries (docs/bank.json is made from these).
import type { BankEntry } from '../core/entry.ts'

const dir = 'bos/src/ai'
export const AI_ENTRIES: BankEntry[] = [
  {
    id: 'confidence-meter', name: 'ConfidenceMeter', job: 'ai',
    summary: 'How sure an agent is, as five segments, a word (Thấp, Vừa, Cao) and the percent, with what the score rests on.',
    use_when: ['Next to any agent proposal, match, guess or auto-fill'],
    avoid_when: ['Progress toward a goal (use the kit\'s ProgressBar or TargetProgress)'],
    origin: 'No hub or library confidence component; built on the kit (role="meter", never colour alone).',
    files: [`${dir}/confidence-meter.tsx`, `${dir}/ai.css`],
  },
  {
    id: 'change-approval', name: 'ChangeApproval', job: 'ai',
    summary: 'A set of field changes to approve one by one (before struck through, after, a tick each), then apply the ticked ones or reject all; read-only for history.',
    use_when: ['Agent edits, imports, bulk price changes, cross-module changes in the approval book'],
    avoid_when: ['Two whole document versions side by side (use VersionDiff)'],
    origin: 'Hub 21st:educalvolpz__ai-diff and kinetics:state-diff (rung 3–4, idea only, no code taken); built on the kit.',
    files: [`${dir}/change-approval.tsx`, `${dir}/ai.css`],
  },
  {
    id: 'agent-proposal', name: 'AgentProposal', job: 'ai',
    summary: 'An agent proposes one action with who, when, why, confidence, what records it will touch, money moved, hidden-value count, expiry & snapshot check, undo, and Run again on failed approved runs.',
    use_when: ['/m/agents inbox, /duyet, any agent output that must be approved by a person'],
    avoid_when: ['An agent\'s live run (use ToolCall or AgentPlan)', 'A plain answer (use AssistantAnswer)'],
    origin: 'shape from ai-elements:confirmation (Apache-2.0) and OracleActionCard pattern, rewritten on --sys tokens.',
    files: [`${dir}/agent-proposal.tsx`, `${dir}/guards.ts`, `${dir}/ai.css`],
  },
  {
    id: 'assistant-answer', name: 'AssistantAnswer', job: 'ai',
    summary: 'Streaming assistant answer with numbered collapsible sources, inline tool chips, Stop control, stopped/could-not plain error states, and optional catalog price/leak guard.',
    use_when: ['Showing an assistant reply that streams in, cites sources, or can be stopped/retried'],
    avoid_when: ['A pending write action requiring human approval (use AgentProposal)'],
    origin: 'shape from assistant-ui:elements-streaming-text (MIT) and ai-elements:sources (Apache-2.0), rewritten on --sys tokens.',
    files: [`${dir}/assistant-answer.tsx`, `${dir}/guards.ts`, `${dir}/ai.css`],
  },
  {
    id: 'tool-call', name: 'ToolCall', job: 'ai',
    summary: 'Collapsible tool invocation showing plain title, machine name, status badge, duration, cleaned JSON args (nulls stripped), copyable result, and read-only write-tool blocking.',
    use_when: ['Letting staff inspect what an assistant looked up or tried to execute'],
    avoid_when: ['Showing a multi-step ordered plan (use AgentPlan)'],
    origin: 'shape from hyperblur:tool-call-card (MIT) and ai-elements:tool (Apache-2.0), rewritten on --sys tokens.',
    files: [`${dir}/tool-call.tsx`, `${dir}/guards.ts`, `${dir}/ai.css`],
  },
  {
    id: 'agent-plan', name: 'AgentPlan', job: 'ai',
    summary: 'Collapsible ordered plan with progress bar, step rail (pending, active, done, failed, skipped, stopped), and stop/retry controls.',
    use_when: ['Multi-step agent workflows where people need to track progress or stop mid-run'],
    avoid_when: ['Single tool call inspection (use ToolCall)'],
    origin: 'shape from ai-elements:plan (Apache-2.0) and hyperblur:agent-steps (MIT), rewritten on --sys tokens.',
    files: [`${dir}/agent-plan.tsx`, `${dir}/ai.css`],
  },
  {
    id: 'context-meter', name: 'ContextMeter', job: 'ai',
    summary: 'Token/context window ring and segmented bar ("42k / 200k") with system/docs/chat/output breakdown and plain warning words near limit.',
    use_when: ['Header or side panel of an assistant workspace showing remaining context budget'],
    avoid_when: ['Confidence score on a proposal (use ConfidenceMeter)'],
    origin: 'shape from ai-elements:context (Apache-2.0) and karaui:context-meter, rewritten on --sys tokens.',
    files: [`${dir}/context-meter.tsx`, `${dir}/ai.css`],
  },
  {
    id: 'assistant-state', name: 'AssistantState', job: 'ai',
    summary: 'Eight calm SVG states (idle, reading, thinking, talking, problem, reconnecting, stopped, tip) plus plain "stopped" and "could not" action cards with zero vendor/status leaks.',
    use_when: ['Empty, paused, reconnecting, stopped, or failed assistant moments'],
    avoid_when: ['Full streaming answer text with sources (use AssistantAnswer)'],
    origin: 'siso build, reduced-motion SVG emblems on --sys roles.',
    files: [`${dir}/assistant-state.tsx`, `${dir}/guards.ts`, `${dir}/ai.css`],
  },
]
