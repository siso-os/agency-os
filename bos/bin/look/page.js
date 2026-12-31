// The rules read from a drawn page. Each is one small function that returns what is wrong: where, and by how much.
// Put `data-look-skip` on a part that shows somebody else's screen (a picture of a product, a live demo of a part).
(() => {
  const SKIP = '[data-look-skip],[data-uihub-exempt]'
  const px = (v) => parseFloat(v) || 0
  const styles = new Map(), S = (e) => { let s = styles.get(e); if (!s) styles.set(e, (s = getComputedStyle(e))); return s }
  // a screen drawn small (a thumbnail, a preview) is a picture of a page, not a page to be used
  const small = new Map()
  const shrunk = (e) => {
    if (!e || e === document.body || e.nodeType !== 1) return false
    let v = small.get(e)
    if (v === undefined) small.set(e, (v = (e.offsetWidth > 100 && e.getBoundingClientRect().width / e.offsetWidth < 0.75) || (+S(e).zoom > 0 && +S(e).zoom < 0.75) || shrunk(e.parentElement)))
    return v
  }
  const shown = (e) => {
    if (shrunk(e)) return false
    if (e.checkVisibility && !e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false
    const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1
  }
  const where = (e) => {
    const out = []
    for (let n = e, i = 0; n && n.nodeType === 1 && n !== document.body && i < 3; n = n.parentElement, i++) {
      let one = n.tagName.toLowerCase()
      const classes = [...n.classList].filter((c) => !/^(css-|sc-|_)|[[\]:/]/.test(c) && c.length < 30).slice(0, 2)
      if (classes.length) one += '.' + classes.join('.')
      out.unshift(one)
    }
    return out.join(' > ') || 'body'
  }
  const said = (e) => (e.innerText || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40)
  const found = (e, size) => ({ place: where(e), size: said(e) ? `"${said(e)}" ${size}` : size })
  let memo
  const all = () => (memo ??= [...document.body.querySelectorAll('*')].filter((e) => !/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(e.tagName) && !(e.closest('svg') && e.tagName !== 'svg') && !e.closest(SKIP) && shown(e)))

  // Every piece of words on the page with the boxes its letters take, cut down to what its scrollers let through.
  let textMemo
  const texts = () => {
    if (textMemo) return textMemo
    textMemo = []
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT), range = document.createRange()
    for (let n; (n = walk.nextNode());) {
      const e = n.parentElement
      if (!n.textContent.trim() || !e || e.closest(SKIP) || e.closest('svg,option,select') || !shown(e)) continue
      range.selectNodeContents(n)
      const rects = [...range.getClientRects()].filter((r) => r.width > 1 && r.height > 1)
      if (rects.length) textMemo.push({ e, rects, text: n.textContent.trim() })
    }
    return textMemo
  }
  const clipsX = (s) => /(hidden|clip)/.test(s.overflowX)
  const scrollsX = (s) => /(auto|scroll)/.test(s.overflowX)
  const visiblePart = (e, r) => {
    let { left, right, top, bottom } = r
    for (let n = e; n && n !== document.documentElement; n = n.parentElement) {
      const s = S(n)
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue
      const b = n.getBoundingClientRect()
      if (s.overflowX !== 'visible') { left = Math.max(left, b.left); right = Math.min(right, b.right) }
      if (s.overflowY !== 'visible') { top = Math.max(top, b.top); bottom = Math.min(bottom, b.bottom) }
    }
    left = Math.max(left, 0); top = Math.max(top, 0); right = Math.min(right, innerWidth); bottom = Math.min(bottom, innerHeight)
    return right - left > 1 && bottom - top > 1 ? { left, right, top, bottom } : null
  }

  // Colours in any notation, painted on one pixel and read back.
  const dot = document.createElement('canvas'); dot.width = dot.height = 1
  const paint = dot.getContext('2d', { willReadFrequently: true })
  const rgbaMemo = new Map()
  const rgba = (c) => {
    let v = rgbaMemo.get(c)
    if (!v) { paint.clearRect(0, 0, 1, 1); paint.fillStyle = 'rgba(0,0,0,0)'; paint.fillStyle = c; paint.fillRect(0, 0, 1, 1); const d = paint.getImageData(0, 0, 1, 1).data; rgbaMemo.set(c, (v = [d[0], d[1], d[2], d[3] / 255])) }
    return v
  }
  const over = (top, under) => [0, 1, 2].map((i) => top[i] * top[3] + under[i] * (1 - top[3])).concat(1)
  const lum = (c) => { const [r, g, b] = c.slice(0, 3).map((v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
  const canvasColour = () => (/dark/.test(S(document.documentElement).colorScheme) && !/light/.test(S(document.documentElement).colorScheme) ? [18, 18, 18, 1] : [255, 255, 255, 1])
  /** What is painted under an element's words; null when a picture is, which no sum can judge. */
  const behind = (e) => {
    const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2
    let stack = x >= 0 && y >= 0 && x < innerWidth && y < innerHeight ? document.elementsFromPoint(x, y) : []
    const at = stack.indexOf(e)
    // a part drawn behind the words that is no parent of them (the pill under a chosen tab) counts too
    stack = at >= 0 ? stack.slice(at) : []
    // the body's colour is the canvas: what is drawn behind the body still lies on top of it
    stack = [...stack.filter((n) => n !== document.body && n !== document.documentElement), ...stack.filter((n) => n === document.body || n === document.documentElement)]
    // off the screen only its parents can be asked, and a picture one of them lays under its words
    if (!stack.length) for (let n = e; n; n = n.parentElement) {
      stack.push(n)
      if ([...n.querySelectorAll(':scope > img, :scope > video, :scope > canvas, :scope > * > img')].some((one) => { const b = one.getBoundingClientRect(); return !e.contains(one) && b.left <= r.left && b.right >= r.right && b.top <= r.top && b.bottom >= r.bottom })) return null
    }
    const layers = []
    // a picture lying under the words, wherever it sits in the pile, is not something a sum can judge
    for (const n of stack) {
      if (/^(IMG|VIDEO|CANVAS)$/.test(n.tagName) && n !== e) { const b = n.getBoundingClientRect(); if (b.width >= r.width && b.height >= r.height) return null }
      if (S(n).backgroundImage !== 'none') return null
      if (rgba(S(n).backgroundColor)[3] >= 1 && !n.querySelector(':scope > img,:scope > video,:scope > canvas')) break
    }
    for (const n of stack) {
      const s = S(n)
      if (/^(IMG|VIDEO|CANVAS)$/.test(n.tagName)) return null
      const before = getComputedStyle(n, '::before')
      if (before.content !== 'none' && before.position === 'absolute' && (rgba(before.backgroundColor)[3] > 0 || before.backgroundImage !== 'none')) return null
      const c = rgba(s.backgroundColor)
      if (c[3] > 0) { layers.push(c); if (c[3] >= 1) break }
    }
    return layers.reverse().reduce((base, c) => over(c, base), canvasColour())
  }

  const layers = (v) => (v && v !== 'none' ? v.split(/,(?![^(]*\))/) : [])
  const CONTROL = 'a[href],button,select,textarea,input:not([type=hidden]),summary,[role=button],[role=tab],[role=link],[role=menuitem],[role=checkbox],[role=switch],[role=radio],[role=combobox]'
  const framed = (e) => {
    if (e.matches(CONTROL) || e.matches('img,video,canvas,iframe,pre,code,table,thead,tbody,tr,td,th,hr,svg,[role=group],[role=radiogroup],[role=tablist],[role=toolbar],[role=search],[role=dialog],[role=menu],[role=listbox]')) return false
    const r = e.getBoundingClientRect(); if (r.width < 120 || r.height < 48) return false
    const s = S(e)
    const sides = ['Top', 'Right', 'Bottom', 'Left'].every((k) => px(s[`border${k}Width`]) >= 1 && s[`border${k}Style`] !== 'none' && rgba(s[`border${k}Color`])[3] > 0.05)
    // a shadow counts when it can be seen: some colour, and some size
    return sides || layers(s.boxShadow).some((l) => !/rgba\([^)]*,\s*0(\.0\d*)?\)/.test(l) && /[1-9]\d*(\.\d+)?px|0\.[1-9]\d*px/.test(l.replace(/[a-z]+\([^)]*\)/g, '')))
  }

  const EMOJI = /\p{Emoji_Presentation}|\p{Emoji}\uFE0F/u, EMOJI_ALL = /(?:\p{Emoji_Presentation}|\p{Emoji}\uFE0F|\p{Emoji_Modifier}|\u200D|\uFE0F|\s|\d)+/gu

  const rules = {
    // pictures that did not load
    pictures: () => [...document.images].filter((i) => i.complete && !i.naturalWidth && shown(i) && !i.closest(SKIP)).map((i) => ({ place: where(i), size: (i.getAttribute('src') || 'no address').slice(0, 80) })),

    // something wider than the screen
    wide: () => {
      const out = [], limit = document.documentElement.clientWidth
      for (const e of [document.documentElement, ...all().filter((e) => e.tagName === 'MAIN')]) {
        const scrolls = e === document.documentElement || scrollsX(S(e))
        if (scrolls && e.scrollWidth - e.clientWidth > 1) out.push({ place: e === document.documentElement ? 'the page' : where(e), size: `${e.scrollWidth} px in ${e.clientWidth} px` })
      }
      const held = (e) => { for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) { const s = S(n); if (scrollsX(s) || clipsX(s)) return true } return false }
      for (const e of all()) {
        const r = e.getBoundingClientRect()
        // what starts past the edge is put away (a drawer, the next slide); what starts inside and ends past it is too wide
        if (r.left >= limit - 1 || r.right <= limit + 1 || held(e) || [...e.children].some((c) => c.getBoundingClientRect().right > limit + 1)) continue
        out.push(found(e, `ends at ${Math.round(r.right)} px of ${limit}`))
      }
      return out
    },

    // words cut off with no … to say so
    cut: () => {
      const out = [], seen = new Set()
      for (const { e, rects } of texts()) {
        if (e.closest('[aria-hidden=true]')) continue
        for (let n = e; n && n !== document.body; n = n.parentElement) {
          const s = S(n)
          if (s.textOverflow === 'ellipsis' || (s.webkitLineClamp && s.webkitLineClamp !== 'none')) break
          if (scrollsX(s) || /(auto|scroll)/.test(s.overflowY)) break
          const cx = clipsX(s), cy = /(hidden|clip)/.test(s.overflowY)
          if (!cx && !cy) continue
          const b = n.getBoundingClientRect()
          if (b.width <= 2 || b.height <= 2) break
          const lost = rects.reduce((most, r) => {
            const inside = r.right > b.left && r.left < b.right && r.bottom > b.top && r.top < b.bottom
            if (!inside) return most
            const side = cx ? Math.max(r.right - b.right, b.left - r.left) : 0, down = cy ? Math.max(r.bottom - b.bottom, b.top - r.top) : 0
            return Math.max(most, side > 2 ? side : 0, down > r.height * 0.3 ? down : 0)
          }, 0)
          if (lost && !seen.has(e)) { seen.add(e); out.push(found(e, `loses ${Math.round(lost)} px`)) }
          if (lost) break
        }
      }
      return out
    },

    // words printed over other words
    overlap: () => {
      const boxes = []
      for (const t of texts()) for (const r of t.rects) { const part = visiblePart(t.e, r); if (part) boxes.push({ t, ...part }) }
      boxes.sort((a, b) => a.top - b.top)
      const out = [], seen = new Set()
      for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length && boxes[j].top < boxes[i].bottom; j++) {
        const a = boxes[i], b = boxes[j]
        if (a.t === b.t || a.t.e === b.t.e || a.t.e.contains(b.t.e) || b.t.e.contains(a.t.e) || seen.has(a.t.e)) continue
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)
        if (w <= 3 || h <= 0.35 * Math.min(a.bottom - a.top, b.bottom - b.top)) continue
        // both must be seen at that spot: words under a solid bar or a menu are covered, not printed over
        const stack = document.elementsFromPoint(Math.max(a.left, b.left) + w / 2, Math.max(a.top, b.top) + h / 2)
        const ia = stack.indexOf(a.t.e), ib = stack.indexOf(b.t.e)
        if (ia < 0 || ib < 0) continue
        const top = Math.min(ia, ib), low = Math.max(ia, ib), upper = stack[top], lower = stack[low]
        if (stack.slice(0, low).some((n) => !n.contains(lower) && rgba(S(n).backgroundColor)[3] > 0.9) || (!upper.contains(lower) && rgba(S(upper).backgroundColor)[3] > 0.9)) continue
        seen.add(a.t.e)
        out.push({ place: where(a.t.e), size: `"${a.t.text.slice(0, 30)}" over "${b.t.text.slice(0, 30)}" by ${Math.round(w)}x${Math.round(h)} px` })
      }
      return out
    },

    // words under 12 px
    small: () => {
      const seen = new Set()
      return texts().filter(({ e }) => !seen.has(e) && seen.add(e) && px(S(e).fontSize) < 11.95).map(({ e }) => found(e, `is ${Math.round(px(S(e).fontSize) * 10) / 10} px`))
    },

    // contrast under 4.5, or 3 for large words
    contrast: () => {
      const out = [], seen = new Set()
      // a painted part that takes no presses is still under the words
      const press = document.head.appendChild(document.createElement('style'))
      press.textContent = '*{pointer-events:auto!important}'
      for (const { e } of texts()) {
        if (seen.has(e)) continue
        seen.add(e)
        if (e.closest(':disabled,[aria-disabled=true],[inert]')) continue
        const s = S(e), bg = behind(e)
        if (!bg) continue
        const fg = [...rgba(s.color)]
        for (let n = e; n; n = n.parentElement) fg[3] *= px(S(n).opacity)
        const size = px(s.fontSize), need = size >= 24 || (size >= 18.66 && +s.fontWeight >= 700) ? 3 : 4.5, got = ratio(over(fg, bg), bg)
        if (fg[3] > 0 && got < need - 0.05) out.push(found(e, `is ${got.toFixed(2)}:1, needs ${need}:1`))
      }
      press.remove()
      return out
    },

    // touch targets under 44 px on the phone and 24 px on the desk
    targets: () => {
      const min = innerWidth <= 500 ? 44 : 24, out = []
      for (const e of all()) {
        if (!e.matches(CONTROL) || e.matches(':disabled') || e.closest('[inert]')) continue
        // a box to tick is pressed by its whole label
        const whole = e.matches('input,select,textarea') ? e.closest('label') ?? (e.matches('[type=checkbox],[type=radio]') ? e.labels?.[0] ?? e : e) : e
        const r = whole.getBoundingClientRect()
        if (r.width >= min - 0.5 && r.height >= min - 0.5) continue
        if (r.right <= 0 || r.bottom <= 0 || r.left >= innerWidth || S(e).pointerEvents === 'none' || px(S(e).opacity) === 0) continue
        const line = e.parentElement
        if (e.tagName === 'A' && S(e).display === 'inline' && line && (line.textContent || '').trim().length > (e.textContent || '').trim().length + 3) continue
        // a part may answer a press past its own edge: try the points a full-size target would cover
        const x = r.left + r.width / 2, y = r.top + r.height / 2, half = min / 2 - 1
        const mine = (ax, ay) => { const hit = document.elementFromPoint(ax, ay); return !!hit && (hit === e || e.contains(hit) || whole.contains(hit)) }
        if (y >= half && y <= innerHeight - half && x >= half && x <= innerWidth - half && mine(x - half, y) && mine(x + half, y) && mine(x, y - half) && mine(x, y + half)) continue
        if (y < 0 || y > innerHeight || mine(x, y)) out.push(found(e, `is ${Math.round(r.width)}x${Math.round(r.height)} px, needs ${min}`))
      }
      return out
    },

    // a control a screen reader cannot name
    names: () => {
      const text = (n) => (n.nodeType === 3 ? n.textContent : n.nodeType !== 1 || n.getAttribute('aria-hidden') === 'true' || S(n).display === 'none' ? '' : n.getAttribute('aria-label') || (n.tagName === 'IMG' ? n.alt : n.tagName.toLowerCase() === 'svg' ? n.querySelector('title')?.textContent ?? '' : [...n.childNodes].map(text).join(' ')))
      const name = (e) => [
        e.getAttribute('aria-label'), (e.getAttribute('aria-labelledby') || '').split(' ').map((id) => (id ? document.getElementById(id)?.textContent : '')).join(''),
        e.title, e.getAttribute('placeholder'), e.alt, ...[...(e.labels ?? [])].map((l) => l.textContent),
        e.matches('input[type=submit],input[type=button],input[type=reset]') ? e.value || e.type : '',
        e.matches('input,select,textarea') ? '' : text(e),
      ].some((v) => v && v.trim())
      return all().filter((e) => e.matches(CONTROL + ',[contenteditable=true]') && !e.closest('[aria-hidden=true],[inert]') && px(S(e).opacity) > 0 && !name(e)).map((e) => ({ place: where(e), size: `${e.tagName.toLowerCase()}${e.type ? ' ' + e.type : ''} has no name` }))
    },

    // more than one filled main button on a screen
    filled: () => {
      const dialog = all().find((e) => e.matches('[role=dialog],dialog[open]'))
      const page = rgba(S(document.body).backgroundColor), ground = page[3] > 0.5 ? page : canvasColour()
      const main = all().filter((e) => {
        if (!e.matches('button,a[href],[role=button],input[type=submit]') || (dialog && !dialog.contains(e)) || e.closest('nav,[role=navigation],[role=tablist],[role=radiogroup],[role=menu],[role=listbox],[role=grid]')) return false
        if (e.matches('[aria-pressed],[aria-selected],[aria-current],[aria-checked],:disabled') || !(e.textContent || e.getAttribute('aria-label') || '').trim()) return false
        const r = e.getBoundingClientRect()
        if (r.height < 28 || r.width < 40 || r.height > 72 || r.top >= innerHeight || r.bottom <= 0 || r.left >= innerWidth) return false
        const c = rgba(S(e).backgroundColor)
        // a fill is a colour that stands well off the page: the main button's mark, whatever the house colour
        return c[3] > 0.8 && ratio(c, ground) >= 3
      })
      return main.length > 1 ? [{ place: 'the screen', size: `${main.length} filled buttons: ${main.slice(0, 4).map((e) => `"${said(e) || e.getAttribute('aria-label')}" ${where(e)}`).join('; ')}` }] : []
    },

    // on the desk, the first list, table or form starts high on the page
    late: () => {
      if (innerWidth < 1200) return []
      const main = document.querySelector('main,[role=main]') ?? document.body
      const rows = (e) => {
        const kids = [...e.children].filter((c) => shown(c))
        if (kids.length < 3) return false
        const kind = (c) => c.tagName + '.' + (c.classList[0] ?? '')
        return kids.filter((c) => kind(c) === kind(kids[1])).length >= 3 && kids.every((c) => c.getBoundingClientRect().height >= 24)
      }
      const work = all().filter((e) => main.contains(e) && e !== main && !e.closest('nav,[role=tablist],[role=toolbar],aside') && (e.matches('table,[role=table],[role=grid],form,textarea,[contenteditable=true],[role=list],[role=feed]') || rows(e)) && e.getBoundingClientRect().width >= 320 && e.getBoundingClientRect().height >= 72
        // a box to write in that sits at the foot (a chat's) is where work ends, not where it starts
        && !(e.matches('form,textarea,[contenteditable=true]') && e.getBoundingClientRect().bottom > innerHeight - 100))
      if (!work.length) return []
      const first = work.reduce((a, b) => (b.getBoundingClientRect().top < a.getBoundingClientRect().top ? b : a))
      const top = Math.round(first.getBoundingClientRect().top)
      return top > 190 ? [{ place: where(first), size: `the first work starts at ${top} px, at most 190` }] : []
    },

    // a box inside a box inside a box
    boxes: () => {
      const set = new Set(all().filter(framed))
      const out = []
      for (const e of set) {
        const chain = []
        for (let n = e.parentElement; n && n !== document.body; n = n.parentElement) if (set.has(n)) chain.push(n)
        if (chain.length >= 2) out.push({ place: where(e), size: `is ${chain.length + 1} boxes deep, inside ${where(chain[0])}` })
      }
      return out
    },

    gradients: () => all().filter((e) => {
      const s = S(e), image = s.backgroundImage
      // hard stops draw lines and hatching, and a tiled one draws a grid: neither fades
      if (!/(^|, )(linear|radial)-gradient\(/.test(image) || /(\d+(\.\d+)?(px|%)) [^,]*\1|[ (]1px[,)]/.test(image) || s.backgroundSize.split(' ').some((v) => /px$/.test(v) && px(v) < 40)) return false
      // a drawn picture (a cover, an empty-state drawing) holds no words; a fade to nothing only says there is more
      if (e.closest('[aria-hidden=true],[role=img]') && !e.textContent.trim()) return false
      const colours = new Set((image.match(/(rgba?|hsla?|oklab|oklch|lab|lch|color)\([^()]*\)|#[0-9a-f]{3,8}|transparent/gi) ?? []).filter((c) => rgba(c)[3] > 0.05))
      return colours.size > 1
    }).map((e) => ({ place: where(e), size: S(e).backgroundImage.slice(0, 80) })),

    blur: () => all().flatMap((e) => {
      const s = S(e), how = [s.filter, s.backdropFilter].find((v) => /blur\((?!0px)/.test(v ?? ''))
      return how ? [{ place: where(e), size: how }] : []
    }),

    emoji: () => texts().filter(({ e, text }) => EMOJI.test(text) && (!text.replace(EMOJI_ALL, '') || new RegExp('^(?:' + EMOJI.source + ')', 'u').test(text)) && !e.closest('code,pre,blockquote,q,[contenteditable=true]')).map(({ e, text }) => ({ place: where(e), size: `"${text.slice(0, 30)}"` })),

    // a coloured bar down one side
    stripes: () => all().filter((e) => {
      const s = S(e), r = e.getBoundingClientRect()
      if (r.height < 20 || r.width < 40 || e.matches('blockquote,hr') || e.closest('blockquote,[contenteditable=true]')) return false
      const side = (k, other) => px(s[`border${k}Width`]) >= 2 && s[`border${k}Style`] !== 'none' && rgba(s[`border${k}Color`])[3] > 0.2 && [other, 'Top', 'Bottom'].every((o) => px(s[`border${o}Width`]) < 1 || rgba(s[`border${o}Color`])[3] === 0)
      if (side('Left', 'Right') || side('Right', 'Left')) return r.width > 60
      if (/inset\s+-?[2-8]px\s+0px\s+0px|-?[2-8]px\s+0px\s+0px\s+0px\s+inset/.test(s.boxShadow)) return true
      const b = getComputedStyle(e, '::before')
      return b.content !== 'none' && b.position === 'absolute' && px(b.width) >= 2 && px(b.width) <= 6 && px(b.height) >= r.height * 0.7 && px(b.height) >= 20 && rgba(b.backgroundColor)[3] > 0.2 && r.width > 80
    }).map((e) => found(e, 'has a side stripe')),

    // more than four text sizes on one screen
    sizes: () => {
      const root = S(document.documentElement), scale = new Set()
      for (const step of ['xs', 'sm', 'md', 'lg', 'xl', '2xl', '3xl']) {
        const probe = document.body.appendChild(document.createElement('i'))
        probe.style.fontSize = `var(--sys-text-${step})`
        if (root.getPropertyValue(`--sys-text-${step}`)) scale.add(Math.round(px(getComputedStyle(probe).fontSize) * 2) / 2)
        probe.remove()
      }
      const at = new Map()
      for (const { e, rects, text } of texts()) {
        // a single letter or two in a round face is a picture of a person, not a line of words
        if (text.length < 3 || e.closest('[aria-hidden=true]') || !rects.some((r) => visiblePart(e, r))) continue
        const size = Math.round(px(S(e).fontSize) * 2) / 2
        if (!at.has(size)) at.set(size, e)
      }
      if (at.size <= 4) return []
      return [{ place: 'the screen', size: `${at.size} text sizes: ${[...at].sort((a, b) => a[0] - b[0]).map(([n, e]) => `${n}${scale.size && !scale.has(n) ? ' (off the scale)' : ''} ${where(e)}`).join('; ')}` }]
    },
  }

  Object.assign(rules, {
    // something that looks pressable and is no button or link
    pointer: () => all().filter((e) => {
      const real = CONTROL + ',label,option,video,audio,[tabindex],[role=option],[role=row],[role=gridcell],[role=treeitem],[role=slider]'
      return S(e).cursor === 'pointer' && !e.closest(real) && !(e.parentElement && S(e.parentElement).cursor === 'pointer') && !e.querySelector(':scope > input')
    }).map((e) => found(e, 'looks pressable and is no button or link')),

    // movement with no word for somebody who asked for stillness
    motion: () => {
      let quiet = false
      const scan = (list) => { for (const r of list) { if (r.media && /prefers-reduced-motion/.test(r.media.mediaText)) quiet = true; if (r.cssRules) scan(r.cssRules) } }
      for (const sheet of document.styleSheets) { try { scan(sheet.cssRules) } catch { quiet = true } }
      return quiet ? [] : all().filter((e) => S(e).animationName !== 'none' && px(S(e).animationDuration) > 0).slice(0, 5).map((e) => ({ place: where(e), size: `moves (${S(e).animationName}) and no style answers prefers-reduced-motion` }))
    },

    // an empty message that takes more than two lines' height with its picture and padding
    empty: () => texts().flatMap(({ e, text }) => {
      if (!/^(no |nothing\b|empty\b|none yet|0 results|you have no|there (are|is) no|chưa có|không có)/i.test(text) || text.length > 60 || said(e).length > text.length + 12 || e.closest('th,thead,li,dd,dt,td:not([colspan])')) return []
      let box = e
      while (box.parentElement && box.parentElement !== document.body && (box.parentElement.innerText || '').trim().length <= text.length + 12 && !box.parentElement.matches('main,[role=dialog]')) box = box.parentElement
      const line = px(S(e).lineHeight) || px(S(e).fontSize) * 1.3, h = box.getBoundingClientRect().height
      return h > Math.max(line * 2.6, 96) && h < innerHeight * 0.9 ? [found(box, `is ${Math.round(h)} px tall for one line of ${Math.round(line)} px`)] : []
    }),

    // more than six screens of one view
    endless: () => {
      let tallest = document.documentElement.scrollHeight
      for (const e of all()) if (/(auto|scroll)/.test(S(e).overflowY) && e.clientHeight >= innerHeight * 0.5 && e.clientWidth >= innerWidth * 0.55) tallest = Math.max(tallest, e.scrollHeight)
      return tallest / innerHeight > 6 ? [{ place: 'the page', size: `${(tallest / innerHeight).toFixed(1)} screens long, at most 6` }] : []
    },

    // six or more framed boxes of only words in columns, where a list would read better
    cards: () => [...new Set(all().map((e) => e.parentElement))].flatMap((p) => {
      const kids = [...p.children].filter((k) => shown(k) && framed(k) && !k.querySelector('img,video,canvas,picture,iframe') && ![...k.querySelectorAll('svg')].some((g) => g.getBoundingClientRect().width > 48))
      const columns = new Set(kids.map((k) => Math.round(k.getBoundingClientRect().left))).size
      return kids.length >= 6 && columns >= 2 ? [{ place: where(p), size: `${kids.length} boxes of words in ${columns} columns` }] : []
    }),

    // a page that says it is not there would pass every other rule
    missing: () => [document.title, document.querySelector('main h1, h1, main h2, h2')?.textContent ?? '']
      .filter((t) => /\b404\b|\bnot found\b|\bpage (is ?n['’]t|is not) here\b|page (could ?n[o'’]t|cannot) be found|\b(does ?n[o'’]t|no longer) exists?\b/i.test(t))
      .slice(0, 1).map((t) => ({ place: 'the page', size: `says "${t.trim().slice(0, 50)}"` })),
  })

  /** The words of the page's own furniture, to set the two languages side by side. */
  const furniture = () => {
    const out = []
    const record = (e) => /#\/[^/]+\/.+/.test(e.closest('a[href]')?.getAttribute('href') ?? '')
    const add = (e, text) => { const t = (text || '').trim().replace(/\s+/g, ' '); if (t && !record(e) && !e.closest(SKIP + ',[contenteditable=true],[translate=no]')) out.push({ place: where(e), text: t }) }
    for (const { e, text } of texts()) if (e.closest('h1,h2,h3,th,label,legend,button,[role=tab],nav,[role=menuitem],dt,summary')) add(e, text)
    for (const e of all()) { add(e, e.getAttribute('aria-label')); add(e, e.getAttribute('placeholder')) }
    return out
  }

  window.__look = {
    run: (names) => { memo = textMemo = undefined; styles.clear(); small.clear(); const out = {}; for (const name of names) if (rules[name]) out[name] = rules[name](); return out },
    furniture: () => { memo = textMemo = undefined; styles.clear(); small.clear(); return furniture() },
    words: () => document.body.innerText.replace(/\s+/g, ' ').trim(),
    names: Object.keys(rules),
  }
})()
