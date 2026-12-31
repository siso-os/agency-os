// uihub: siso:house-sections
// origin: siso build. Public HTML for Outside. Pass only published fields. The host resolves media and actions.
export const origins = {
  opening: 'apps/business-os-site/page.json + outside/draw.ts split, poster',
  offer: 'outside/web-sheet.css h-rows',
  goods: 'UI Hub: product-grid + outside/draw.ts goods',
  steps: 'UI Hub: stage-steps',
  figures: 'UI Hub: stats-band',
  voices: 'agency/hq/site/src/features/marketing/components/CollaborationSection',
  prices: 'outside/draw.ts board + price',
  questions: 'agency/hq/site/src/features/marketing/components/FaqPage',
  hours: 'outside/draw.ts when + where',
  book: 'outside/draw.ts offers + booking/free.ts',
  letters: 'news/site.ts form',
  closing: 'UI Hub: close-panel',
} as const
export type Kind = keyof typeof origins
type Photo = { asset: string; alt: string }
type Pair = { label: string; detail: string }
type Action = { label: string; target: string }
type Goods = { photo: Photo; name: string; price: string; detail: string; product: string }
export type Section = { id: string; v: 1; title: string } & (
  | { kind: 'opening'; plan: 'split' | 'poster' | 'wide'; emphasis: string; line: string; action: Action; photo: Photo; inset?: Photo; caption: string }
  | { kind: 'offer' | 'steps' | 'prices'; rows: Pair[]; photo: Photo }
  | { kind: 'goods'; items: Goods[] }
  | { kind: 'figures' | 'questions'; rows: Pair[] }
  | { kind: 'hours'; rows: Pair[]; place: string; photo: Photo }
  | { kind: 'voices'; by: string; photo: Photo }
  | { kind: 'book'; line: string; label: string; photo: Photo }
  | { kind: 'letters'; line: string; label: string; email: string; photo: Photo }
  | { kind: 'closing'; action: Action }
)
export type Landing = { sections: Section[]; nav: Action[] }
export type PublicHost = {
  picture: (asset: string) => string
  product?: (id: string) => string
} & ({ demo: true; bookingNote: string; day: string; slots: string[]; letterNote: string } | { demo: false; booking?: string; subscribe?: string })

const escape = (s: string) => {
  if (typeof s !== 'string' || !s.trim()) throw Error('Missing text')
  return s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;')
}
const id = (s: string) => {
  if (typeof s !== 'string' || !/^[a-z][a-z0-9-]{0,63}$/.test(s)) throw Error('Bad id')
  return s
}
function path(s: string) {
  if (typeof s !== 'string' || !/^(?:\.?\/)?[\w-][\w./?=&%-]*(?:#[\w-]+)?$/.test(s) || s.includes('..')) throw Error('Expected a local route')
  return escape(s)
}
const arrow = '<span aria-hidden="true">↗</span>'
export function landing(page: Landing, host: PublicHost) {
  const ids = new Set<string>()
  if (page.sections[0]?.kind !== 'opening') throw Error('Start with the opening')
  for (const [i, part] of page.sections.entries()) {
    if (part.v !== 1 || !Object.hasOwn(origins, part.kind)) throw Error('Unknown section or version')
    if (ids.has(id(part.id)) || (i && part.kind === 'opening')) throw Error('Repeated id or opening')
    ids.add(part.id)
  }
  function link(a: Action) {
    if (!ids.has(id(a.target))) throw Error('Missing section target')
    escape(a.label)
    return { href: '#' + a.target, words: a.label }
  }
  function go(a: Action) {
    return `<a class="hs-go" href="${link(a).href}">${escape(a.label)} ${arrow}</a>`
  }
  function photo(p: Photo, first = false) {
    return `<img src="${path(host.picture(id(p.asset)))}" alt="${escape(p.alt)}"${first ? ' fetchpriority="high"' : ''}>`
  }
  function inside(s: Section) {
    const title = escape(s.title), head = `<h2>${title}</h2>`
    if ('rows' in s && (!Array.isArray(s.rows) || !s.rows.length)) throw Error('Missing rows')
    switch (s.kind) {
      case 'opening': {
        if (!['split', 'poster', 'wide'].includes(s.plan)) throw Error('Unknown opening')
        return `<div class="hs-${s.plan}"><div class="hs-words"><h1>${title} <em>${escape(s.emphasis)}</em></h1><div><p>${escape(s.line)}</p>${go(s.action)}</div></div>
          <figure><div class="hs-cover">${photo(s.photo, true)}${s.inset ? photo(s.inset) : ''}</div><figcaption>${escape(s.caption)}</figcaption></figure></div>`
      }
      case 'goods': {
        if (!Array.isArray(s.items) || !s.items.length) throw Error('Missing goods')
        return head + '<ul>' + s.items.map(item => {
          const label = `${photo(item.photo)}<span>${escape(item.name)}</span><small>${escape(item.price)}</small>`
          const product = id(item.product)
          if (host.product) return `<li><a href="${path(host.product(product))}">${label}${arrow}</a></li>`
          if (!host.demo) throw Error('Missing shop')
          return `<li><details><summary>${label}</summary><p>${escape(item.detail)}</p></details></li>`
        }).join('') + '</ul>'
      }
      case 'figures': return `${head}<dl>${s.rows.map(r => `<div><dt>${escape(r.label)}</dt><dd>${escape(r.detail)}</dd></div>`).join('')}</dl>`
      case 'steps': return `${photo(s.photo)}<div>${head}<ol>${s.rows.map(r => `<li><h3>${escape(r.label)}</h3><p>${escape(r.detail)}</p></li>`).join('')}</ol></div>`
      case 'hours': case 'prices': case 'offer': {
        const rows = s.rows.map(r => `<div><dt>${escape(r.label)}</dt><dd>${escape(r.detail)}</dd></div>`).join('')
        const place = s.kind === 'hours' ? `<address>${escape(s.place)}</address>` : ''
        return `<div>${head}${place}<dl>${rows}</dl></div>${photo(s.photo)}`
      }
      case 'questions': return head + '<div>' + s.rows.map(r => `<details><summary>${escape(r.label)}</summary><p>${escape(r.detail)}</p></details>`).join('') + '</div>'
      case 'voices': return `${photo(s.photo)}<figure><blockquote>“${title}”</blockquote><figcaption>${escape(s.by)}</figcaption></figure>`
      case 'book': {
        const button = `${escape(s.label)} ${arrow}`
        if (!host.demo && !host.booking) throw Error('Missing booking route')
        const request = host.demo
          ? `<details><summary class="hs-go">${button}</summary><fieldset><legend>${escape(host.day)}</legend>
              ${host.slots.map(time=>`<label><input type="radio" name="${s.id}">${escape(time)}</label>`).join('')}
            </fieldset><p>${escape(host.bookingNote)}</p></details>`
          : `<a class="hs-go" href="${path(host.booking!)}">${button}</a>`
        return `<div>${head}<p>${escape(s.line)}</p>${request}</div>${photo(s.photo)}`
      }
      case 'letters': {
        if (!host.demo && !host.subscribe) throw Error('Missing newsletter route')
        const demo = host.demo
        const form = demo ? `action="#preview-${s.id}" autocomplete="off"` : `action="${path(host.subscribe!)}" method="post"`
        const result = demo ? `<p class="hs-result" id="preview-${s.id}" role="status">${escape(host.letterNote)}</p>` : ''
        if (ids.has('preview-' + s.id)) throw Error('Reserved preview id')
        return `${photo(s.photo)}<div>${head}<p>${escape(s.line)}</p><form ${form}>
          ${demo ? '' : '<input class="hs-trap" name="website" aria-hidden="true" tabindex="-1" autocomplete="off">'}
          <label>${escape(s.email)}<input type="email" required maxlength="254" ${demo ? '' : 'name="mail" autocomplete="email"'}></label>
          <button class="hs-go">${escape(s.label)} ${arrow}</button></form>${result}</div>`
      }
      case 'closing': return head + go(s.action)
    }
  }
  const body = page.sections.map(s => `<section class="hs-${s.kind}" id="${s.id}" data-version="${s.v}">${inside(s)}</section>`).join('\n')
  return { body: `<main class="hs">${body}</main>`, links: page.nav.map(link) }
}
