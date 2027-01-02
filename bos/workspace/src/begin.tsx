// origin: siso build. Opens the workspace: on the server behind this page. Where none answers it says so, and opens in this browser only for
// somebody who chose that (`base/alone.ts`), so a copy of the pages on any web host still works. Somebody who is not signed in yet gets the door, and nothing of what is inside.
import { lazy, startTransition, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { Fold } from '@siso-blocks/bos'
import './begin.css'
import { Button, StateNotice } from '@siso-blocks/bos/ui'
import { modulesFor } from './all.tsx'
import { late } from './base/late.ts'
import { partsOf, resolveRouteAlias } from './base/words.ts'
import { mayStandAlone, standAlone } from './base/alone.ts'
import { Box } from './base/box.ts'
import type { Held, House, Source } from './base/model.ts'
import { reachServer, serverSource, type RecentOrder } from './base/server.ts'
import { hold } from './base/held.ts'
import { OpeningFrame, Workspace, openWorkspace, type WorkspaceProps } from './os.tsx'
import { wear } from './wear.ts'

const OpeningToday = lazy(() => import('./today/today.tsx').then(({ OpeningToday }) => ({ default: OpeningToday })))

/** `browser` is only asked for where no server answers, so a page that has one never loads what it does without. */
export async function begin(root: HTMLElement, browser: Source | (() => Promise<Source>), first: () => Held | Promise<Held>, more: Omit<WorkspaceProps, 'box'> = {}) {
  const page = createRoot(root), lang = document.documentElement.lang, hello = await reachServer((why) => page.render(<StateNotice kind="offline" title={why ?? (lang === 'vi' ? 'Chưa kết nối được máy chủ. Đang thử lại.' : 'The server does not answer. Trying again.')} />))
  hold(hello?.held)
  if (!hello && mayStandAlone() === 'ask') await new Promise<void>((chosen) => page.render(<Alone vi={lang === 'vi'} onChoose={() => { standAlone(); chosen() }} />))
  let opening: React.ReactNode = null, recent = false
  function show(screen: React.ReactNode) {
    opening = screen
    page.render(<Suspense fallback={null}>{screen}</Suspense>)
  }
  const source = hello ? serverSource('/api', hello, (held, summary, counts) => {
    const house = held.house![0]!
    wear(house)
    if (recent) return
    const waiting = <p role="status" data-waiting="">{house.lang === 'vi' ? 'Đang tải dữ liệu…' : 'Loading records…'}</p>
    const home = !location.hash || /^#\/(home)?$/.test(location.hash)
    if (!home || house.frame !== 'side' || !summary || (summary !== 'soon' && summary.zone !== Intl.DateTimeFormat().resolvedOptions().timeZone) ||
        !(counts.order || counts.bill || counts.payment) || !(counts.order || counts.row || counts.drawer || (counts.table ?? 0) > 1)) return show(waiting)
    const box = new Box({ read: async () => held, write: async () => { throw new Error('Read only') } }, held)
    show(<OpeningFrame box={box} {...more}><Suspense fallback={waiting}><OpeningToday summary={summary} orders={counts.order ?? 0}>{waiting}</OpeningToday></Suspense></OpeningFrame>)
  }, true, orders => {
    if (!/^#?\/?(home)?$/.test(location.hash)) return
    recent = true
    show(<Newest orders={orders} vi={hello.house.lang === 'vi'} />)
  }) : typeof browser === 'function' ? await browser() : browser
  if (!hello || hello.who) {
    // The code of the page somebody opens comes together with the records: asked for after them, one waited for the other.
    const parts = partsOf(location.hash), at = (resolveRouteAlias(parts) ?? parts)[0]
    if (hello && at && at !== 'home') void (modulesFor(hello.house.lang === 'vi' ? 'vi' : 'en').find((one) => one.id === at)?.page as Partial<ReturnType<typeof late>> | undefined)?.ready?.().catch(() => { /* Asked for once more when it is drawn, and said there. */ })
    try {
      if (hello?.extensions?.length) more = (await import('./own/extension-pages.tsx')).withPages(more, hello.extensions)
      const box = await openWorkspace(source, first)
      // Reuse the boundary in a transition so even an expanded order stays mounted while the workspace suspends.
      const workspace = <Suspense fallback={opening}><Workspace box={box} {...more} /></Suspense>
      if (opening) return startTransition(() => page.render(workspace))
      return page.render(workspace)
    }
    catch (error) {
      page.render(<StateNotice kind="offline" title={lang === 'vi' ? 'Không tải được dữ liệu.' : 'Could not load records.'}
        action={<Button onClick={() => location.reload()}>{lang === 'vi' ? 'Thử lại' : 'Try again'}</Button>} />)
      throw error
    }
  }
  const house: House = { id: 'house', currency: 'USD', zone: 'UTC', places: [], me: '', ...hello.house }
  wear(house)
  if (!location.hash.startsWith('#/door')) history.replaceState(null, '', '#/door')
  page.render(<Workspace box={new Box(source, { house: [house] })} {...more} />)
}

/** No server answers. Usually the address is wrong, so trying again stands first and the other way says what it means. */
function Alone({ vi, onChoose }: { vi: boolean; onChoose: () => void }) {
  return <StateNotice kind="offline" title={vi ? 'Không có máy chủ ở địa chỉ này.' : 'No server answers at this address.'}
    why={vi ? 'Có thể địa chỉ bị sai. Nếu chỉ dùng trên trình duyệt này, không ai khác thấy những gì bạn nhập và không có bản sao lưu.' : 'The address may be wrong. In this browser only, nobody else sees what you enter and there is no backup of it.'}
    action={<><Button onClick={() => location.reload()}>{vi ? 'Thử lại' : 'Try again'}</Button><Button variant="ghost" onClick={onChoose}>{vi ? 'Chỉ dùng trên trình duyệt này' : 'Use this browser only'}</Button></>} />
}

/** Read-only while the complete snapshot is on its way. No counts or balances come from this list. */
function Newest({ orders, vi }: { orders: RecentOrder[]; vi: boolean }) {
  const date = new Intl.DateTimeFormat(vi ? 'vi' : 'en', { month: 'short', day: 'numeric' })
  return <main className="ws-newest">
    <h1>{vi ? 'Đơn hàng mới nhất' : 'Latest orders'}</h1>
    <p role="status" data-waiting="">{vi ? 'Đang tải các đơn còn lại và tính tổng…' : 'Loading the remaining records and calculating totals…'}</p>
    <div className="ds-folds">{orders.map(order => <Fold key={order.id} title={order.who || order.number} says={[order.who && order.number, order.at != null && date.format(order.at)].filter(Boolean).join(' · ')}>
      {order.lines.map((line, i) => <p key={i}>{line.count} × {line.words}</p>)}
    </Fold>)}</div>
  </main>
}
