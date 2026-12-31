import { esc, shell } from '../look/sheet.mjs'
import { SIZES } from '../look/judge.mjs'

export function report(from, pages, changes, expect, views) {
  const rows = [...changes].sort((a, b) => b.share - a.share)
  const changed = [...new Set(rows.map((row) => row.page))]
  const unexpected = expect ? changed.filter((name) => !expect.includes(name)) : []
  return { from, pages, views, differingPixels: rows.reduce((n, row) => n + row.pixels, 0), summary: `${changed.length} of ${pages.length} pages look different`, changes: rows, unexpected }
}

export function header({ summary, from, unexpected }) {
  return shell(summary, `<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
body{width:auto;max-width:1600px;margin:auto;padding:clamp(12px,2vw,32px)}
h1{font-size:clamp(22px,3vw,32px);letter-spacing:-.035em;margin:0}h2{font-size:18px;margin:0}p{margin:4px 0;color:#525252}
section{margin-top:24px;padding-top:16px;border-top:1px solid #b8b8b4}
header,nav{display:flex;align-items:center;gap:8px;flex-wrap:wrap}header{justify-content:space-between;margin-bottom:12px}
button{font:inherit;border:0;border-radius:6px;min-height:36px;padding:6px 12px;background:#fff;color:inherit;cursor:pointer}
button[aria-pressed=true]{background:#202020;color:#fff}span{color:#555;font-weight:400;font-size:14px}
.row{display:grid;grid-template-columns:1fr 1fr;gap:12px;position:relative;margin:0 auto;width:100%;max-width:calc(var(--w)*2 + 12px)}
img{width:100%;height:auto}figure:last-child,input{display:none}
[data-view=mark] .row,[data-view=slide] .row{display:block;max-width:var(--w)}
[data-view=mark] figure{display:none}[data-view=mark] figure:last-child{display:block}
[data-view=slide] figure:nth-child(2){position:absolute;inset:0;clip-path:inset(0 0 0 var(--split))}
[data-view=slide] figcaption{display:none}[data-view=slide] input{display:block;width:100%;margin:12px 0;accent-color:#202020}
[data-view=slide] .row:after{content:"";position:absolute;top:0;bottom:0;left:var(--split);width:2px;background:white;box-shadow:0 0 3px #111}
</style>
<h1>${esc(summary)}</h1><p>Compared with ${esc(from.slice(0, 12))} · Changed pixels are pink in the difference view.</p>
${unexpected.length ? `<p class="fail">Unexpected changes on ${esc(unexpected.join(', '))}</p>` : ''}
<script>
document.addEventListener('click', ({target}) => {
  if (!target.matches('button')) return
  const section = target.closest('section')
  section.dataset.view = target.value
  for (const button of section.querySelectorAll('button')) button.setAttribute('aria-pressed', String(button === target))
})
document.addEventListener('input', ({target}) => target.closest('section').style.setProperty('--split', target.value + '%'))
</script>`)
}

export function panel({ page, size, mode, share, pixels, box }, images) {
  const labels = ['Before', 'After', 'Difference']
  return `<section data-view="pair" style="--w:${SIZES[size].width}px;--split:50%">
<header><div><h2>${esc(page)} <span>· ${size} · ${mode}</span></h2>
<p>${Number((share * 100).toPrecision(4))}% · ${pixels.toLocaleString('en-GB')} pixels · ${box.width} × ${box.height} at (${box.x}, ${box.y})</p></div>
<nav aria-label="${esc(page)} ${size} ${mode}"><button value="pair" aria-pressed="true">Side by side</button><button value="slide" aria-pressed="false">Slider</button><button value="mark" aria-pressed="false">Difference</button></nav></header>
<input type="range" aria-label="Before on the left, after on the right" value="50">
<div class="row">${images.map((src, i) => `<figure><figcaption>${labels[i]}</figcaption><img loading="lazy" alt="${esc(page)} ${labels[i]}" src="${src}"></figure>`).join('')}</div></section>\n`
}
