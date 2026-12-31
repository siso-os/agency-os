import { findSecrets } from './verify/contract/secret-patterns.ts'

export function clean(text) {
  for (const hit of findSecrets(text)) text = text.replaceAll(hit.match, '[hidden]')
  return text.replace(/(?:https?:\/\/|\/(?:in|letin|door)\/)\S+|\b[\w-]{28,}\b|(?:token|key|password|secret)\s*[:=]\s*\S+/gi, '[hidden]')
}

export function target(refs, name, action) {
  const matches = refs.filter(r => r.name.toLowerCase() === name.toLowerCase() && (action !== 'type' || /textbox|combobox|spinbutton|searchbox/.test(r.role)))
  if (matches.length !== 1) throw Error(matches.length ? 'Choose a ref: ' + matches.map(r => r.ref).join(', ') : 'No such control. Use see to read the current refs.')
  return matches[0].ref
}

// Runs inside the page. Skip images, blends and transparent layers whose contrast cannot be inferred from CSS colours.
export function inspectPage(phone) {
  const small = new Set(), faint = new Set(), clipped = new Set()
  const area = document.querySelector('[role=dialog]') || document.body
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  const colors = new Map()
  function rgb(color) {
    if (!colors.has(color)) {
      canvas.clearRect(0, 0, 1, 1)
      canvas.fillStyle = color
      canvas.fillRect(0, 0, 1, 1)
      const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data
      colors.set(color, a === 255 ? [r, g, b] : null)
    }
    return colors.get(color)
  }
  function light(color) {
    const [r, g, b] = color.map(n => n / 255 <= .04045 ? n / 3294.6 : ((n / 255 + .055) / 1.055) ** 2.4)
    return .2126 * r + .7152 * g + .0722 * b + .05
  }
  function background(el) {
    while (el) {
      const style = getComputedStyle(el)
      if (style.backgroundImage !== 'none' || style.opacity !== '1') return
      if (style.backgroundColor !== 'rgba(0, 0, 0, 0)') return rgb(style.backgroundColor)
      el = el.parentElement
    }
  }
  for (const el of area.querySelectorAll('*')) {
    const rect = el.getBoundingClientRect()
    if (rect.width <= 1 || rect.height <= 1 || rect.top >= innerHeight || rect.bottom <= 0 || rect.left >= innerWidth || rect.right <= 0) continue
    const style = getComputedStyle(el)
    if (style.visibility !== 'visible' || style.opacity === '0') continue
    const text = Array.from(el.childNodes).filter(n => n.nodeType === 3).map(n => n.textContent).join('').trim().slice(0, 42)
    if (el.matches('button, a[href], input, select, textarea, [role=button], [role=tab]') && !el.matches(':disabled')) {
      const hit = el.matches('input[type=checkbox], input[type=radio]') ? (el.closest('label') ?? el) : el
      const hitRect = hit.getBoundingClientRect()
      if (Math.min(hitRect.width, hitRect.height) < (phone ? 44 : 24)) {
        const label = (el.getAttribute('aria-label') || el.innerText || el.tagName).replace(/\s+/g, ' ').slice(0, 40)
        small.add(label + ' ' + Math.round(hitRect.width) + '×' + Math.round(hitRect.height))
      }
    }
    if (!text) continue
    if ((/hidden|clip/.test(style.overflowX) && el.scrollWidth > el.clientWidth + 1) ||
        (/hidden|clip/.test(style.overflowY) && el.scrollHeight > el.clientHeight + 1)) clipped.add(text)
    const fore = rgb(style.color), back = background(el)
    if (fore && back) {
      const ratio = light(fore) / light(back), contrast = Math.max(ratio, 1 / ratio)
      const large = parseFloat(style.fontSize) >= (Number(style.fontWeight) >= 700 ? 18.67 : 24)
      if (contrast < (large ? 3 : 4.5)) faint.add(text + ' ' + contrast.toFixed(1) + ':1')
    }
  }
  const issues = []
  for (const [label, set] of [['Cut off', clipped], ['Small target', small], ['Low contrast', faint]]) {
    if (set.size) issues.push(label + ' (' + set.size + ') ' + [...set].slice(0, 3).join(', '))
  }
  const secret = /\/(?:in|letin|door)\/\S+|\b[\w-]{28,}\b|(?:token|key|password|secret)\s*[:=]\s*\S+/i
  const sensitive = secret.test(document.body.innerText) || [...document.querySelectorAll('input, textarea')].some(el => el.value && (el.type === 'password' || secret.test(el.value)))
  return { words: area.innerText.slice(0, 300), issues, sensitive }
}
