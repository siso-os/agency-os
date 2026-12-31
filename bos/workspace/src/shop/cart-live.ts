import type { readShare } from './lib/cart.ts'

// The link stays local. Only unique product codes are looked up, without quantities.
export function cartLive(read: typeof readShare) {
  let generation = 0
  async function show() {
    const form = document.querySelector<HTMLFormElement>('form[data-received]')
    if (!form || !location.hash.startsWith('#gio=')) return
    const lines = read(location.hash), request = ++generation
    history.replaceState(history.state, '', location.pathname + location.search)
    const list = form.querySelector('ul')!, error = form.querySelector<HTMLElement>('[data-share-error]')!, actions = form.querySelector<HTMLElement>('[data-share-actions]')!
    form.hidden = false; error.hidden = actions.hidden = true; list.replaceChildren()
    form.querySelector<HTMLButtonElement>('[data-dismiss-share]')!.onclick = () => { form.hidden = true }
    const body = new URLSearchParams({ do: 'inspect' })
    for (const line of lines) body.append('sku', line.sku)
    try {
      if (!lines.length) { error.hidden = false; return }
      const answer = await fetch(form.action, { method: 'POST', headers: { 'x-shop': '1' }, body })
      if (!answer.ok) throw new Error()
      const items: { id: string; sku: string; label: string; ok: boolean; max: number }[] = await answer.json()
      if (request !== generation) return
      for (const { sku, qty } of lines) {
        const item = items.find(one => one.sku === sku), li = document.createElement('li')
        li.textContent = qty + ' × ' + (item?.label ?? sku)
        if (item?.ok && qty <= item.max) {
          for (const [name, value] of Object.entries({ id: item.id, sku, qty: String(qty) })) {
            const input = document.createElement('input')
            input.type = 'hidden'; input.name = name; input.value = value; li.append(input)
          }
        } else error.hidden = false
        list.append(li)
      }
      actions.hidden = !error.hidden
    } catch { if (request === generation) error.hidden = false }
  }
  addEventListener('hashchange', show)
  void show()
}
