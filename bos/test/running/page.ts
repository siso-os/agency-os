// The smallest page round an app that runs behind: what the workspace has of it (`own/stay.tsx`), without the workspace. For the tests in a browser.
import { hold } from '../../workspace/src/own/hold.ts'
import { screensOf } from '../../workspace/src/own/screens.ts'
import { thereOf, type Claims } from '../../workspace/src/own/where.ts'

const places: Claims[] = [{ id: 'shop', behind: '/*', runs: true }, { id: 'takings', behind: '/money', runs: true }, { id: 'late', behind: '/m/late/*' }]
const frame = document.querySelector('iframe')!, ours = document.querySelector('main')!, { dataset } = document.body
const here = () => places.find((one) => one.id === location.hash.split(/[/?]/)[1])
const draw = () => { const one = here(), first = one?.runs ? thereOf(location.hash, places) : null; frame.toggleAttribute('inert', !one?.runs); frame.style.visibility = one?.runs ? '' : 'hidden'; ours.textContent = one?.runs ? '' : location.hash; if (first && !frame.src) frame.src = first; held?.dress() }
let held: ReturnType<typeof hold> | undefined
held = hold(frame, 'shop', 'ann', () => (here()?.id === 'takings' ? 'nav { display: none }' : undefined), () => places, { title: (name) => { document.title = name }, came: (why) => { dataset.came = why ?? 'stands' } })
addEventListener('hashchange', draw); addEventListener('popstate', draw); draw()
addEventListener('keydown', (event) => { dataset.keys = `${dataset.keys ?? ''}${event.shiftKey ? 'shift ' : ''}${event.key};` })
Object.assign(window, { learned: () => screensOf('ann') })
