// origin: siso build. When a page breaks, the page says so and everything around it goes on working. Going somewhere else, or trying
// again, forgets it.
import { Component, type ReactNode } from 'react'
import { Missing } from './late.ts'

interface Props { /** Where we are: another place is another try. */ at: string; notice: (again: () => void) => ReactNode; /** Where it is written down. */ onBroke?: (error: unknown) => void; children: ReactNode }
interface State { at: string; broke: { missing: boolean } | null }
export class Catch extends Component<Props, State> {
  override state: State = { at: this.props.at, broke: null }
  // It is told here, before anything is drawn again: drawn once more as it was, it breaks once more, and takes the whole app with it.
  static getDerivedStateFromError(error: unknown): Partial<State> { return { broke: { missing: error instanceof Missing } } }
  static getDerivedStateFromProps({ at }: Props, state: State): Partial<State> | null { return at === state.at ? null : { at, broke: null } }
  override componentDidCatch(error: unknown) { console.error(error); if (!(error instanceof Missing)) this.props.onBroke?.(error) }
  override render() { const { broke } = this.state; return broke ? this.props.notice(() => { if (broke.missing) location.reload(); else this.setState({ broke: null }) }) : this.props.children }
}
