// The contact sheets: every view of a page side by side, and one sheet of all the pages.
import { writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { RULES, where } from './judge.mjs'
import { fileName } from './run.mjs'

export const esc = (text) => String(text).replace(/[&<>"]/g, (one) => `&#${one.charCodeAt(0)};`)
const WIDE = { phone: 195, tablet: 384, desk: 720 }
export const shell = (title, body) => `<!doctype html><meta charset="utf-8"><title>${esc(title)}</title><style>
body{margin:0;padding:24px;background:#e9e9e6;color:#161616;font:14px/1.45 system-ui,sans-serif;width:max-content}
h1{font-size:20px;margin:0 0 12px}h2{font-size:15px;margin:24px 0 8px}.row{display:flex;gap:16px;align-items:flex-start;margin-bottom:16px}
figure{margin:0}figcaption{font-size:12px;margin-bottom:4px}img{display:block;height:auto;background:#fff}li{margin:2px 0;max-width:1300px}ul{padding-left:18px;margin:0}
.fail{color:#a11212}.pass{color:#146c2e}a{color:inherit}</style>${body}`
const shot = (folder, page, view) => `<figure><figcaption>${esc(view.id)}</figcaption><img loading="eager" width="${WIDE[view.size]}" src="${folder}/${fileName(page)}--${view.id}.jpg" alt="${esc(`${page} ${view.id}`)}"></figure>`
const list = (rows) => (rows.length ? `<ul>${rows.map((row) => `<li><b>${esc(RULES[row.rule])}</b> ${esc(row.place)}: ${esc(row.size)} <i>${esc(where(row.views))}</i></li>`).join('')}</ul>` : '')
const verdict = (rows) => (rows.length ? `<span class="fail">FAIL ${rows.length}</span>` : '<span class="pass">pass</span>')

async function draw(browser, file, html) {
  await writeFile(file, html)
  const tab = await browser.newPage({ viewport: { width: 1000, height: 800 } })
  await tab.goto(pathToFileURL(file).href, { waitUntil: 'load' })
  await tab.screenshot({ path: file.replace(/\.html$/, '.png'), fullPage: true })
  await tab.close()
}

export async function sheets(browser, out, pages, views, rows) {
  const groups = [...new Set(views.map((view) => `${view.mode}-${view.lang}`))]
  for (const page of pages) {
    const mine = rows.filter((row) => row.page === page)
    const grid = groups.map((group) => `<div class="row">${views.filter((view) => view.id.endsWith(group)).map((view) => shot('pictures', page, view)).join('')}</div>`).join('')
    await draw(browser, join(out, `${fileName(page)}.html`), shell(page, `<h1>${esc(page)} ${verdict(mine)}</h1>${list(mine)}<h2>Pictures</h2>${grid}`))
  }
  const first = ['desk', 'tablet', 'phone'].map((size) => views.find((view) => view.size === size)).filter(Boolean)
  const body = pages.map((page) => `<h2><a href="${fileName(page)}.html">${esc(page)}</a> ${verdict(rows.filter((row) => row.page === page))}</h2><div class="row">${first.map((view) => shot('pictures', page, view).replace(`width="${WIDE[view.size]}"`, `width="${Math.round(WIDE[view.size] / 2)}"`)).join('')}</div>`)
  const columns = []
  for (let i = 0; i < body.length; i += Math.ceil(body.length / 3)) columns.push(`<div>${body.slice(i, i + Math.ceil(body.length / 3)).join('')}</div>`)
  await draw(browser, join(out, 'index.html'), shell('Every page', `<h1>${pages.length} pages</h1><div class="row" style="gap:40px">${columns.join('')}</div>`))
  return join(out, 'index.png')
}
