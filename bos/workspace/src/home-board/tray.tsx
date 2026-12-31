// origin: siso build. What is put away from Home, each as it looks today: the page still draws it, out of sight, and its picture here
// follows. Press one and it goes to the top of Home; drag one and it goes where the hand does.
import { Plus } from 'lucide-react'
import { say, useArrangeWords } from './arrange-words.ts'
import type { HomeBoardLayout, HomeWidgetId } from './engine.ts'
import { useLive } from './use-live.ts'

type Press = { clientX: number; clientY: number; pointerId: number; pointerType: string; button: number; target: EventTarget }
/** A small copy of the card as it stands on the page now. It is only looked at. */
export function Live({ board, id }: { board: HTMLElement; id: HomeWidgetId }) {
  const frame = useLive(board, id)
  return <span className="ws-tray-live" ref={frame} aria-hidden="true" />
}

export function HomeTray({ board, layout, there, bare, over, dragging, name, onPress, onOut }: { board: HTMLElement; layout: HomeBoardLayout; /** Those the page draws today: the others have nothing to show. */ there: Set<HomeWidgetId>; /** Those with nothing in them today. */ bare: Set<HomeWidgetId>; over: boolean; dragging: boolean; name: (id: HomeWidgetId) => string; onPress: (id: HomeWidgetId, event: Press) => void; onOut: (id: HomeWidgetId) => void }) {
  const t = useArrangeWords(), away = layout.widgets.filter((one) => one.hidden)
  return (
    <section className="ws-tray" data-home-tray="" data-over={over || undefined} data-waits={dragging || undefined} aria-label={t.tray}>
      <h3>{t.tray}{away.length ? <small>{away.length}</small> : null}</h3>
      <p>{over ? t.here : dragging ? t.bring : away.length ? t.trayHow : t.none}</p>
      {away.length ? <ul>{away.map(({ id }) => <li key={id}>
        <button type="button" onPointerDown={(event) => { if (there.has(id)) onPress(id, event) }} onClick={() => { onOut(id) }} aria-label={say(t.out, { name: name(id) })}>
          {there.has(id) && !bare.has(id) ? <Live board={board} id={id} /> : <span className="ws-tray-live" data-empty="">{t.nothing}</span>}
          <b>{name(id)}<Plus aria-hidden="true" /></b>
        </button>
      </li>)}</ul> : null}
    </section>
  )
}
