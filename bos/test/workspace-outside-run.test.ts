// @vitest-environment jsdom
// The page of a customer while they use it: what they just did is said at the top, and that is where they look next.
import { afterEach, expect, it, vi } from 'vitest'
import { run } from '../workspace/src/outside/run.ts'

const page = (inside: string) => `<div class="ws-o" lang="en">${inside}</div>`, form = '<form data-to="key/sign"><input name="name" value="Ann"><button type="submit">Sign</button></form>', done = '<section data-done tabindex="-1">Signed by Ann</section>'
afterEach(() => { document.body.replaceChildren() })
async function press(start: string, answer: string) {
  document.body.innerHTML = page(start); const top = vi.fn(); Element.prototype.scrollIntoView = top
  const runs = run(document.body, { ask: async () => ({ html: page(answer), to: 'key' }), most: 1, many: 1 }, 'key'); document.querySelector('form')!.dispatchEvent(new SubmitEvent('submit', { bubbles: true, cancelable: true }))
  await vi.waitFor(() => { expect(document.body.innerHTML).toContain(answer.slice(0, 12)) }); runs.stop(); return top.mock.calls.length
}
it('goes to the top once something is done, and puts the reader there', async () => { expect(await press(form, `${done}<p>Quote</p>`)).toBe(1); expect(document.activeElement?.textContent).toBe('Signed by Ann') })
it('stays where they are when nothing was done, or when it stood there before', async () => { expect(await press(form, `<p>Say your name.</p>${form}`)).toBe(0); expect(await press(`${done}${form}`, `${done}<p>More</p>`)).toBe(0) })
