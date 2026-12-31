import type { checkGiftFile, giftWords } from './gift.ts'

// Sent only with the quote page. A failed submission keeps both the form and the files.
export function giftLive(check: typeof checkGiftFile, max: number) {
  for (const form of document.querySelectorAll<HTMLFormElement>('form[data-gift]')) {
    const w: typeof giftWords.en = JSON.parse(form.dataset.gift!)
    const status = form.querySelector<HTMLElement>('[data-gift-status]')!
    const copy = form.querySelector<HTMLButtonElement>('[data-summary]')!
    copy.hidden = false
    copy.onclick = async () => {
      const data = new FormData(form)
      const lines = [w.title, ...(['company', 'name', 'email', 'phone', 'quantity', 'budget', 'delivery', 'model', 'note'] as const)
        .map(key => data.get(key) && w[key] + ' — ' + data.get(key)), form.querySelector('select')?.selectedOptions[0]?.text]
      for (const file of data.values()) if (typeof file !== 'string' && file.name) lines.push([file.name, file.size + ' B', file.type].join(' · '))
      const text = lines.filter(Boolean).join('\n')
      try { await navigator.clipboard.writeText(text); status.textContent = w.copied } catch { status.textContent = text }
    }
    const inputs = [...form.querySelectorAll<HTMLInputElement>('input[type=file]')]
    async function valid(input: HTMLInputElement) {
      const file = input.files?.[0], error = form.querySelector<HTMLElement>('[data-error="' + input.name + '"]')!
      const type = !file ? '' : file.size > max ? 'size' : check(input.name, file.name, new Uint8Array(await file.arrayBuffer()), max)
      if (file !== input.files?.[0]) return false
      const message = type === 'refused' || type === 'content' || type === 'size' ? w[type] : ''
      input.setCustomValidity(message); error.textContent = message
      return !message
    }
    for (const input of inputs) input.onchange = () => { input.setCustomValidity(''); void valid(input) }
    form.onsubmit = async event => {
      event.preventDefault()
      const button = form.querySelector<HTMLButtonElement>('button[type=submit]')!
      if (button.disabled) return
      button.disabled = true
      try {
        if (!(await Promise.all(inputs.map(valid))).every(Boolean)) return
        const answer = await fetch(form.action, { method: 'POST', headers: { 'x-shop': '1' }, body: new FormData(form) })
        const to = answer.headers.get('x-to')
        if (answer.ok && to) { location.assign(to); return }
        const key = await answer.text()
        status.textContent = key === 'content' || key === 'invalid' || key === 'refused' || key === 'size' ? w[key] : w.failed
      } catch { status.textContent = w.failed }
      finally { button.disabled = false }
    }
  }
}
