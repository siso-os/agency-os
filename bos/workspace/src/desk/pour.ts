// origin: siso build. Follow each actual rim, including wrapped rows, in a single short pass.
export function pour(board: HTMLElement, ready: () => void) {
  const kettle = board.querySelector<HTMLElement>('.tr-kettle')!
  const origin = kettle.getBoundingClientRect()
  const cups = Array.from(board.querySelectorAll<HTMLElement>('.tr-order'))
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
  const step = 1100 / cups.length
  const frames: Keyframe[] = [{ transform: 'none', offset: 0 }]
  const animations: Animation[] = []
  for (const [i, cup] of cups.entries()) {
    const rim = cup.querySelector('img')!.getBoundingClientRect()
    const x = rim.left + rim.width * .44 - origin.left - origin.width * .09
    const y = rim.top - origin.top - origin.height * .46
    const at = 'translate(' + x + 'px,' + y + 'px)'
    frames.push({ transform: at + ' rotate(0deg)', offset: (i + .33) * step / 1200 },
      { transform: at + ' rotate(-38deg)', offset: (i + .62) * step / 1200 },
      { transform: at + ' rotate(0deg)', offset: (i + .95) * step / 1200 })
    animations.push(cup.querySelector('.tr-steam')!.animate([{ opacity: 0 }, { opacity: 1 }],
      { duration: reduced ? 0 : 100, delay: reduced ? 0 : (i + .6) * step, fill: 'forwards' }))
  }
  frames.push({ transform: 'none', offset: 1 })
  if (!reduced) animations.push(kettle.animate(frames, { duration: 1200 }))
  const timer = setTimeout(ready, reduced ? 250 : 1200)
  return () => { clearTimeout(timer); for (const one of animations) one.cancel() }
}
