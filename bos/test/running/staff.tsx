// A small workspace view around the production frame. Use the signed-in person's actual workspace snapshot.
import { createRoot } from 'react-dom/client'
import { Box, BoxContext } from '../../workspace/src/base/box.ts'
import { memorySource } from '../../workspace/src/base/browser.ts'
import { usePath } from '../../workspace/src/base/words.ts'
import { running } from '../../workspace/src/own/running.ts'
import Stay from '../../workspace/src/own/stay.tsx'

const app = running(t => ({ id: 'counter', label: t('Counter', 'Quầy'), icon: null, alone: false }))((en) => en, 'en')
const { held } = await (await fetch('/api/all')).json()
const box = new Box(memorySource(), held)
function View() {
  const [here] = usePath(), person = box.one('person', box.me)!
  return <BoxContext value={box}>
    <nav><a href="#/home">Home</a> <a href="#/counter/today">Counter</a></nav>
    <div className="ws-page">
      <main className="ws-main">{person.id} {person.role}</main>
      <Stay here={here === app.id ? app : undefined} modules={[app]} onTitle={title => { document.title = title }} />
    </div>
  </BoxContext>
}
createRoot(document.querySelector('#root')!).render(<View />)
