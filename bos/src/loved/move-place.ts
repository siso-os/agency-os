// The navigation stays mounted across page changes, so each press can finish its move.
const moves: Record<string, string> = {
  agents: 'scaleY(.08)',
  all: 'rotate(90deg)',
  booking: 'rotate(36deg)',
  calendar: 'translateX(5px)',
  marketing: 'scaleY(1.5) translateX(-1px)',
  customers: 'translate(1px,-1px) scale(.82)',
  deliver: 'translateX(1.8px) skewX(-4deg)',
  docs: 'translate(1px,-1.4px) rotate(5deg)',
  help: 'rotate(18deg) translateY(-1px)',
  home: 'translateY(-1.8px)',
  inbox: 'translateY(-2px) scaleX(.9)',
  bills: 'translateY(2px) scaleY(.75)',
  talk: 'scaleX(.5) translateX(-1px)',
  money: 'translateX(-3px)',
  orders: 'translateY(-1px) rotate(-9deg)',
  numbers: 'translateY(-1px) scaleX(.76)',
  search: 'scale(1.18)',
  settings: 'translateX(2px)',
  stores: 'translateY(-1px) skewX(-6deg)',
  stock: 'translateY(-2px) rotate(6deg)',
  supply: 'scaleY(1.5) translateY(-.4px)',
  tables: 'translateX(4px)',
  day: 'scale(1.14) rotate(-5deg)',
  people: 'translate(-1.8px,-1px)',
}
export function movePlace(button: HTMLElement, id: string) {
  if (!button.closest('[data-icon-moves]') || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const icon = button.querySelector('[data-moving]') ?? button.querySelector('svg')
  icon?.animate?.([{ transform: 'scale(.91)' }, { transform: moves[id] ?? 'translateY(-2px) scale(1.1)' }, { transform: 'none' }],
    { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' })
}
