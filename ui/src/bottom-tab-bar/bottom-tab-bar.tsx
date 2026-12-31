// uihub: siso:bottom-tab-bar (a siso build on the --sys roles: the hub's app-frame catalogue has no decided phone tab bar)
// The phone's fixed bottom tab bar: up to five places, a label in the selected pill and names on hold, the current one marked with
// aria-current, a count on the icon when something waits there. Tabs are at least 44 px tall and the bar pads itself by
// the safe-area inset. While it is on screen it sets --kit-tabbar-offset on the root (bottom-tab-bar.css), so a page
// pads its end by that and anything fixed to the bottom (SaveBar, a till's total) sits above it. From 768 px up it is
// not drawn: a desk has the side nav. The kit knows no router: each tab's `render` is the link to draw (<Link to />).
import { cloneElement, type ComponentPropsWithoutRef, type CSSProperties, type ReactElement, type ReactNode } from 'react'
import './bottom-tab-bar.css'

export interface BottomTab {
  /** A stable key: the path it opens. */
  id: string
  label: string
  short?: string
  icon: ReactNode
  /** The link element the tab is drawn as: `<Link to="/chat" />` from the router, or `<a href="/chat" />`. */
  render: ReactElement
  /** A separate round action at the end of the row. */
  detached?: boolean
  active?: boolean
  /** A count on the icon; 0 or none hides it, over 99 reads 99+. */
  badge?: number
  /** What the count means, for screen readers: "3 unread messages". */
  badgeLabel?: string
}

export type BottomTabBarProps = Omit<ComponentPropsWithoutRef<'nav'>, 'children'> & {
  tabs: BottomTab[]
  /** The bar's name for screen readers. */
  'aria-label': string
  /** 'fixed' (the phone's bar) or 'inline' (drawn where it stands at any width, as on /kit; sets no page offset). */
  placement?: 'fixed' | 'inline'
  [attribute: `data-${string}`]: unknown
}

export function BottomTabBar({ tabs, className, style, placement = 'fixed', ...attributes }: BottomTabBarProps) {
  const places = tabs.filter((tab) => !tab.detached)
  const selected = tabs.some((tab) => tab.detached && tab.active) ? -1 : places.findIndex((tab) => tab.active)
  return (
    <nav {...attributes} data-split={places.length !== tabs.length || undefined} data-selected={selected >= 0 || undefined}
      style={{ ...style, '--others': places.length - 1, '--current': selected } as CSSProperties} data-placement={placement} className={['kit-tabbar', className].filter(Boolean).join(' ')}>
      {tabs.map((tab) => {
        const count = tab.badge && tab.badge > 0 ? tab.badge : 0
        return cloneElement(tab.render as ReactElement<Record<string, unknown>>, {
          key: tab.id,
          className: 'kit-tabbar-item',
          'data-detached': tab.detached || undefined,
          'aria-current': tab.active && !tab.detached ? 'page' : undefined,
          'data-active': tab.active ? '' : undefined,
        }, <>
          <span className="kit-tabbar-icon" aria-hidden="true">
            {tab.icon}
            {count ? <span className="kit-tabbar-badge" data-tabbar-badge="">{count > 99 ? '99+' : count}</span> : null}
          </span>
          <span className="kit-tabbar-label" data-short={tab.short}>{tab.label}</span>
          {count && tab.badgeLabel ? <span className="kit-tabbar-sr">{tab.badgeLabel}</span> : null}
        </>)
      })}
    </nav>
  )
}
