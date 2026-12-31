// The words and tables of the try-it page, as text. The server sends them whole; the page that needs no server puts them in place itself.
import { CURRENCY_SPECS, formatMinorUnits, type RoiCalculatorResult, type SandboxCurrency } from './index.ts'
import { EXAMPLE, NAMES, PRESETS, type Figures, type Offer } from './offer.ts'

export type Made = Extract<Offer, { ok: true }>
/** Whatever was typed or read becomes text here, never markup. */
export const h = (said: unknown): string => String(said).replace(/[&<>"']/g, (one) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[one]!)
const LABEL: Readonly<Record<keyof Figures, string>> = { seats: 'People', seatPrice: 'Paid per person, a month', flat: 'Paid at a fixed price, a month', setup: 'Setting up, once', hosting: 'Hosting, a month', aiCap: 'Most for AI, a month' }

export const fields = (money: Figures): string => `<div class="six">${NAMES.map((name) => `<label>${LABEL[name]}<input name="${name}" inputmode="numeric" autocomplete="off" value="${h(money[name])}"></label>`).join('')}</div>`

const back = (roi: RoiCalculatorResult): string => (roi.breakEvenStatus === 'never_at_current_inputs' ? 'not at these figures' : roi.breakEvenStatus === 'immediate' ? 'at once' : `after ${roi.breakEvenMonths} months`)

/** The business and what it costs. */
export function shown({ brand, sandbox, roi, open }: Made): string {
  if (!roi) return ''
  const sum = (minor: bigint) => h(formatMinorUnits(minor, brand.currency)), many = sandbox.metrics
  const line = (name: string, value: string, strong = false) => `<tr${strong ? ' class="sum"' : ''}><th scope="row">${name}</th><td>${value}</td></tr>`
  return `<section class="brand"><i aria-hidden="true"></i><div><h2>${h(brand.brandName)}</h2><p>${many.orderCount} orders, ${many.productCount} products and ${many.customerCount} customers, all made up. ${sum(many.paidRevenueMinor)} of sales in books that balance.</p></div>${open ? `<a class="go" href="${h(open)}" rel="noopener">Open the workspace</a>` : ''}</section>
<section><h2>What it costs, next to the tools it replaces</h2><p class="note">Example figures, not a quote. Put in your own above.</p>
<table><tbody>${roi.saasBreakdown.map((one) => line(h(one.name), `${sum(one.totalMonthlyMinor)} a month`)).join('')}${line('Those tools together', `${sum(roi.saasMonthlyTotalMinor)} a month`, true)}
${line('Hosting of its own', `${sum(roi.ownedMonthlyInfraMinor)} a month`)}${line(`AI, never above ${sum(roi.aiMonthlyCapMinor)}`, `${sum(roi.aiEffectiveMonthlyMinor)} a month`)}${line('Its own workspace', `${sum(roi.ownedMonthlyRecurringMinor)} a month`, true)}
${line('Setting up, once', sum(roi.ownedOneTimeSetupMinor))}${line(`Difference over ${roi.horizonMonths} months`, sum(roi.horizonDeltaMinor), true)}${line('Setting up is earned back', back(roi))}${line('One more person costs', `${sum(roi.ownedPerSeatMarginalMonthlyMinor)}, against ${sum(roi.saasPerSeatMarginalMonthlyMinor)}`)}</tbody></table>
<details><summary>Everything this assumes</summary><table><tbody>${roi.assumptions.map((one) => line(h(one.label), h(one.value))).join('')}</tbody></table></details></section>`
}

const short = (said: string, most: number) => { const all = [...said]; return all.length > most ? `${all.slice(0, most - 1).join('').trimEnd()}…` : said }
/** A picture to pass on: whose it is, and both sums. It says itself that the figures are examples. */
export function card({ brand, roi }: Made): string {
  if (!roi) return ''
  const { adjustedHex: colour, onPrimaryInkHex: ink } = brand.contrast, sum = (minor: bigint) => h(formatMinorUnits(minor, brand.currency))
  const said = (x: number, y: number, size: number, words: string, more = '') => `<text x="${x}" y="${y}" font-size="${size}" ${more}>${words}</text>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" role="img" aria-label="${h(brand.brandName)}: ${sum(roi.ownedMonthlyRecurringMinor)} a month, against ${sum(roi.saasMonthlyTotalMinor)}" font-family="system-ui, sans-serif"><rect width="1200" height="630" fill="#ffffff"/><rect width="1200" height="230" fill="${colour}"/>${said(64, 110, 60, h(short(brand.brandName, 30)), `font-weight="700" fill="${ink}"`)}${said(64, 172, 30, h(short(brand.hostname, 56)), `fill="${ink}"`)}
${said(64, 312, 28, 'Its own workspace, a month', 'fill="#525252"')}${said(64, 378, 54, sum(roi.ownedMonthlyRecurringMinor), 'font-weight="700" fill="#161616"')}${said(640, 312, 28, 'The tools it replaces, a month', 'fill="#525252"')}${said(640, 378, 54, sum(roi.saasMonthlyTotalMinor), 'font-weight="700" fill="#161616"')}
${said(64, 484, 30, `Over ${roi.horizonMonths} months, setting up included: ${sum(roi.horizonDeltaMinor < 0n ? -roi.horizonDeltaMinor : roi.horizonDeltaMinor)} ${roi.horizonDeltaMinor < 0n ? 'more' : 'less'}`, 'fill="#161616"')}${said(64, 560, 24, `Example figures for ${roi.seatCount} people, not a quote.`, 'fill="#525252"')}</svg>`
}

/** The page that needs no server. `name` and `home` are whoever puts it up. */
export function shell({ name, home, modules }: { name: string; home: string | null; modules: readonly string[] }): string {
  const who = home ? `<a href="${h(home)}">${h(name)}</a>` : h(name)
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light dark"><meta name="robots" content="noindex, nofollow"><meta name="description" content="Give the address of a business and see a workspace in its name, with what it costs next to the tools it replaces.">
<title>See it as your business</title><link rel="icon" href="./icon.svg" type="image/svg+xml"><link rel="stylesheet" href="./page.css">${modules.map((one) => `<link rel="modulepreload" href="./kit/${one}">`).join('')}<script type="module" src="./app.js"></script></head>
<body><main>${name ? `<p class="who">${who}</p>` : ''}<h1>See it as your business</h1><p>Give an address. You get a workspace in that name, with a made-up business in it, and what it costs next to the tools it replaces. It is worked out in your browser.</p>
<form id="ask"><label for="url">Address of the business</label><div class="row"><input id="url" name="url" type="text" inputmode="url" autocomplete="url" autocapitalize="none" spellcheck="false" required maxlength="2048" placeholder="lotus-coffee.example" aria-describedby="said"><button>Show it</button></div>
<div class="picks" role="group" aria-label="Or a made-up one">${PRESETS.map((one) => `<button type="button" class="quiet" data-preset="${one.id}">${h(one.label)}</button>`).join('')}</div>
<div id="more" hidden><div class="three"><label>Currency<select name="currency">${(Object.keys(CURRENCY_SPECS) as SandboxCurrency[]).map((one) => `<option>${one}</option>`).join('')}</select></label><label>Language<select name="lang"><option value="en">English</option><option value="vi">Tiếng Việt</option></select></label><label>Colour<input name="look" type="color"></label></div>
<details><summary>Put in your own figures</summary><div id="figures">${fields(EXAMPLE)}</div><button>Work it out again</button></details></div>
<p id="said" role="status"></p></form><noscript><p class="wrong">This page works everything out in your browser and needs JavaScript for it.</p></noscript>
<div id="shown" tabindex="-1"></div></main></body></html>
`
}
