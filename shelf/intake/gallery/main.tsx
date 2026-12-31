// One part of the shelf on a plain page: ?p=bklit:line-chart&mode=dark&look=moss. It says on <body> what happened, for shoot.mjs.
import { Component, type ComponentType, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import './gallery.css'
import { load } from 'virtual:shelf'

const ask = new URLSearchParams(location.search), root = document.documentElement
root.dataset.look = ask.get('look') ?? 'harbour'; root.dataset.mode = ask.get('mode') ?? 'light'
root.classList.toggle('dark', root.dataset.mode === 'dark'); root.style.colorScheme = root.dataset.mode
const say = (state: string, why = '') => { document.body.dataset.state = state; if (why) document.body.dataset.why = why.slice(0, 300) }

class Catch extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false }
  static getDerivedStateFromError() { return { broken: true } }
  componentDidCatch(error: Error) { say('broken', error.message) }
  render() { return this.state.broken ? null : this.props.children }
}
try {
  const Part = (await load(ask.get('p') ?? '')).default as ComponentType
  createRoot(document.getElementById('root')!).render(<Catch><div id="stage"><Part /></div></Catch>)
  if (!document.body.dataset.state) say('drawn')
} catch (error) { say('unloadable', String((error as Error)?.message ?? error)) }
