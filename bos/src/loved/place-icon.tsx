// uihub: siso:bos-place-icon
import type { ReactNode } from 'react'
const lines: Record<string, ReactNode> = {
  agents: <><path d="M3 12q0-6 9-6t9 6v2q0 6-9 6t-9-6zM12 6V3m-2 0h4"/><path data-moving="" d="M9 12v2m6-2v2"/></>,
  all: <><path d="M3 7Q3 3 7 3H10V10H3Z M14 3H17Q21 3 21 7V10H14Z M3 14H10V21H7Q3 21 3 17Z"/><path data-moving="" d="M14 18H22M18 14V22"/></>,
  booking: <><path d="M12 21a9 9 0 1 0-9-9M3 16l3 3 5-6"/><path data-moving="" d="M12 6v5l4 2"/></>,
  calendar: <><path d="M4 6Q4 5 6 5H18Q20 5 20 7V19Q20 21 18 21H6Q4 21 4 19Z M8 3V7M16 3V7M4 10H20"/><path data-moving="" d="M8 14H11V17H8Z"/></>,
  marketing: <><path d="M3 10v4h4l10 5V5L7 10ZM7 10v4l2 6"/><path data-moving="" d="M20 12h2M20 8l1-1M20 16l1 1"/></>,
  customers: <><path d="M3 21V19Q3 14 10 14T17 19V21M10 11a4 4 0 1 1 0-8a4 4 0 1 1 0 8"/><path data-moving="" d="M16 9l2 2 4-5"/></>,
  deliver: <><path d="M2 10h6M3 14h3"/><path data-moving="" d="M4 7V5h10v12H9M14 9h4l3 4v4h-1M14 17h2M9 18a2 2 0 1 1-4 0a2 2 0 1 1 4 0M20 18a2 2 0 1 1-4 0a2 2 0 1 1 4 0"/></>,
  docs: <><path d="M3 7v12q0 2 2 2h10"/><path data-moving="" d="M8 3h8l5 5v9H8zM16 3v5h5M12 12h5"/></>,
  help: <><path d="M12 21a9 9 0 1 1 0-18a9 9 0 1 1 0 18M12 17h.15"/><path data-moving="" d="M9 9a3 3 0 1 1 5 2q-2 1-2 3"/></>,
  home: <><path d="M3 10V19Q3 21 5 21H19Q21 21 21 19V10M8 21V16A4 4 0 0 1 16 16V21"/><path data-moving="" d="M3 10L12 3L21 10"/></>,
  inbox: <><path d="M3 13V18Q3 20 5 20H19Q21 20 21 18V13M3 13H8Q12 20 16 13H21"/><path data-moving="" d="M3 13L6 5H18L21 13"/></>,
  bills: <><path d="M5 22V4q0-2 2-2h10q2 0 2 2v18l-3-2-4 2-4-2z"/><path data-moving="" d="M9 7h6M9 11h6M9 15h3"/></>,
  talk: <><path d="M3 10q0-7 9-7t9 7q0 8-10 8l-6 3v-5q-2-2-2-6Z"/><path data-moving="" d="M8 9h8M8 13h5"/></>,
  money: <><path d="M20 10V8H6a2 2 0 0 1 0-4h11v4M4 6v12q0 2 2 2h14v-4"/><path data-moving="" d="M21 10h-5a3 3 0 0 0 0 6h5zM16 13h.2"/></>,
  orders: <><path data-moving="" d="M3.5 8L12 3L20.5 8V18L12 22L3.5 18Z M4 8L12 12L20 8M12 12V22M8 5.5L16 10V13"/></>,
  numbers: <><path d="M3 3v16q0 2 2 2h16M8 16V12M13 16V9M18 16V6"/><path data-moving="" d="M7 8l6-4 3 1 5-3"/></>,
  search: <><path d="M15 15L21 21"/><path data-moving="" d="M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10"/></>,
  settings: <><path d="M3 6h4m5 0h9M3 12h10m5 0h3M3 18h3m5 0h10"/><path data-moving="" d="M12 6a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0M18 12a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0M11 18a2.5 2.5 0 1 1-5 0a2.5 2.5 0 1 1 5 0"/></>,
  // The small Shows screen in marks/drawn.ts, before the full set of marks loads.
  shows: <><path d="M12 15.5v5m-4.5 0h9M5.5 4.5h13a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM3.5 8h17"/><path data-moving="" d="M10 11.75a2 2 0 1 0 4 0a2 2 0 1 0-4 0M8 11.75a4 4 0 0 1 1-2.65m7 2.65a4 4 0 0 0-1-2.65"/></>,
  stores: <><path d="M5 12v9h14v-9M10 21v-6h4v6"/><path data-moving="" d="M3 9l2-6h14l2 6M3 9a3 3 0 0 0 6 0a3 3 0 0 0 6 0a3 3 0 0 0 6 0M9 9l1-6M15 9l-1-6"/></>,
  stock: <><path d="M3 12h8v8H4q-1 0-1-1zM13 12h8v7q0 1-1 1h-7zM7 12v2m10-2v2"/><path data-moving="" d="M8 10V4h8v6ZM12 4v2"/></>,
  supply: <><path d="M3 21V9l6-4v5l6-4v6l5-3v12ZM7 16h1m3 0h1m3 0h1"/><path data-moving="" d="M17 6V3h3v3"/></>,
  tables: <><path d="M3 6q0-2 2-2h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2zM3 9h18M3 14h18"/><path data-moving="" d="M9 9v11"/></>,
  day: <><path d="M18 11v8q0 2-2 2H5q-2 0-2-2V6q0-2 2-2h9"/><path data-moving="" d="M8 11l4 4L22 4"/></>,
  people: <><path d="M2 20v-2q0-4 6-4t6 4v2M8 11a3.5 3.5 0 1 0 0-7a3.5 3.5 0 1 0 0 7"/><path data-moving="" d="M15 4a3.5 3.5 0 1 1 0 7M17 14q5 .5 5 5v1"/></>,
}
export function placeIcon(id: string, fallback: ReactNode) {
  return lines[id] ? <svg aria-hidden="true" className="bos-place-icon" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">{lines[id]}</svg> : fallback
}
