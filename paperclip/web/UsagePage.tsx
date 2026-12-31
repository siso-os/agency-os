// The block's own page in a host: each person's questions to the agents (GET /api/b/paperclip/usage, the CEO's), counted
// against the person who asked whichever role's agent answered: questions, answers, tokens and what the runs were worth
// at list price, by login, over the last `days` days. The host gives its fetch, its words and its locale as props, so
// the block never imports the host.
import type { ReactNode } from 'react'
import { useUsage, type LoginUsage, type UsageKit } from './use-usage.ts'

export type { LoginUsage, Usage, UsageKit } from './use-usage.ts'

export const USAGE_WORDS = {
  title: 'Agents by person',
  lead: "Each person's questions to the agents, whichever role's agent answered, with the tokens used and what the runs were worth at list price, over the last {days} days. A run on a plan seat is worth this; it is not money spent.",
  login: 'Login', agents: 'Agent', asks: 'Questions', answered: 'Answered', tokensIn: 'Tokens in', tokensCached: 'Cached', tokensOut: 'Tokens out',
  cost: 'Worth (USD)', total: 'Total', empty: 'No questions in these days.', loading: 'Loading…',
}
export type UsageWords = typeof USAGE_WORDS
type Sums = Pick<LoginUsage, 'asks' | 'answered' | 'inputTokens' | 'cachedInputTokens' | 'outputTokens' | 'costCents'>

export default function UsagePage({ kit, words = USAGE_WORDS, locale = 'en-GB', days = 30, onSignedOut, renderError }: {
  kit: UsageKit
  words?: UsageWords
  locale?: string
  days?: number
  onSignedOut?: () => void
  /** The host's own way to show a refusal or a failure (its kit's notice); without it, the server's words. */
  renderError?: (error: { status: number; message: string }) => ReactNode
}) {
  const state = useUsage(kit, days, onSignedOut)

  const n = new Intl.NumberFormat(locale)
  const usd = new Intl.NumberFormat(locale, { style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const people = state.kind === 'ready' ? state.usage.people : []
  const keys = ['asks', 'answered', 'inputTokens', 'cachedInputTokens', 'outputTokens', 'costCents'] as const
  const total = Object.fromEntries(keys.map((k) => [k, people.reduce((a, p) => a + p[k], 0)])) as Sums
  const cells = (p: Sums) => <>
    {keys.slice(0, 5).map((k) => <td key={k} className="text-right tabular-nums">{n.format(p[k])}</td>)}
    <td className="text-right tabular-nums">{usd.format(p.costCents / 100)}</td>
  </>

  return <main className="mx-auto w-full max-w-6xl p-4" data-paperclip-usage="" aria-busy={state.kind === 'loading'}>
    <h1 className="text-2xl">{words.title}</h1>
    <p className="mt-2 text-sm text-muted-foreground">{words.lead.replace('{days}', String(days))}</p>
    {state.kind === 'loading' && <p className="mt-4 text-sm" role="status">{words.loading}</p>}
    {state.kind === 'error' && (renderError
      ? <div className="mt-4">{renderError({ status: state.status, message: state.message })}</div>
      : <p className="mt-4 text-sm" role="alert" data-state="error">{state.message}</p>)}
    {state.kind === 'ready' && !people.length && <p className="mt-4 text-sm" data-state="empty">{words.empty}</p>}
    {state.kind === 'ready' && people.length > 0 && <div className="mt-4 w-full overflow-x-auto">
      <table className="w-full min-w-[44rem] text-left text-sm">
        <thead><tr>
          <th scope="col">{words.login}</th><th scope="col">{words.agents}</th>
          {[words.asks, words.answered, words.tokensIn, words.tokensCached, words.tokensOut, words.cost].map((w) => <th key={w} scope="col" className="text-right">{w}</th>)}
        </tr></thead>
        <tbody>{people.map((p) => <tr key={p.login} data-login={p.login}>
          <th scope="row" className="font-semibold">{p.login}</th>
          <td className="text-muted-foreground">{p.agents.join(', ')}</td>
          {cells(p)}
        </tr>)}</tbody>
        <tfoot><tr><th scope="row">{words.total}</th><td />{cells(total)}</tr></tfoot>
      </table>
    </div>}
  </main>
}
