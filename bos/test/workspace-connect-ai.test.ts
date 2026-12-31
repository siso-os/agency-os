// @vitest-environment jsdom
// Connecting model services in Settings -> Connected apps and selecting who does the thinking on an agent page.
import { act, createElement as h } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, describe, expect, it } from 'vitest'
import { ToastProvider } from '@siso-blocks/ui'
import { HOUSE } from '../workspace/src/bare.ts'
import { Box, BoxContext } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import type { Person, Source } from '../workspace/src/base/model.ts'
import { Mind } from '../workspace/src/agents/mind.tsx'
import { ModelKeys } from '../workspace/src/keys/keys.tsx'
import { AI_SERVICE_IDS, SERVICES, type Joined } from '../workspace/src/keys/services.ts'
import { tryOut } from '../workspace/src/server/try-key.ts'

Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true })

let cleanup = async () => {}
afterEach(async () => { await cleanup(); cleanup = async () => {} })

const person = (id: string, part: Partial<Person> = {}): Person => ({
  id, name: id, role: '', team: '', email: `${id}@example.com`, access: 'member', ...part,
})

function joinedAll(onIds: string[] = []): Joined[] {
  return SERVICES.map((service) => ({
    id: service.id,
    on: onIds.includes(service.id),
    fields: service.fields.map((f) => ({ id: f.id, set: onIds.includes(service.id) })),
  }))
}

async function mount(box: Box, node: ReturnType<typeof h>) {
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  cleanup = async () => { await act(async () => root.unmount()); host.remove() }
  await act(async () => { root.render(h(ToastProvider, null, h(BoxContext, { value: box }, node))) })
  await act(async () => { await Promise.resolve() })
  return host
}

describe('model service definitions and key checks', () => {
  it('registers Anthropic, OpenAI, OpenRouter, Google, and custom model service in SERVICES', () => {
    expect([...AI_SERVICE_IDS]).toEqual(['ai-anthropic', 'ai-openai', 'ai-openrouter', 'ai-google', 'ai-custom'])
    for (const id of AI_SERVICE_IDS) {
      const one = SERVICES.find((s) => s.id === id)
      expect(one, id).toBeDefined()
      expect(one!.fields.some((f) => f.secret)).toBe(true)
      expect(one!.steps.length).toBeGreaterThanOrEqual(2)
    }
  })

  it('tries a model key before saving and rejects wrong keys without throwing', async () => {
    const okFetch = (async () => Response.json({ data: [{ id: 'm1' }] })) as unknown as typeof fetch
    const badFetch = (async () => new Response(JSON.stringify({ error: { message: 'nope' } }), { status: 401 })) as unknown as typeof fetch
    expect(await tryOut('ai-anthropic', { key: 'sk-ant-valid-test-key-0001' }, okFetch)).toEqual({ line: '1 models' })
    expect(await tryOut('ai-openai', { key: 'sk-bad-key-0001' }, badFetch)).toEqual({ no: true })
    expect(await tryOut('ai-custom', { address: 'https://models.example.com/v1', key: 'tok-custom-0001' }, okFetch)).toEqual({ line: '1 models' })
  })
})

describe('Connected apps model keys and Agent thinking row', () => {
  it('shows all five model services in ModelKeys in English and Vietnamese', async () => {
    for (const [lang, heading, customLabel] of [['en', 'Models for your agents', 'Another model service'], ['vi', 'Mô hình cho trợ lý', 'Dịch vụ mô hình khác']] as const) {
      const source: Source = { ...memorySource(), services: { list: async () => ({ ready: true, all: joinedAll(['ai-anthropic']) }), put: async () => joinedAll(['ai-anthropic'])[0]!, end: async () => {} } }
      const box = new Box(source, { house: [{ ...HOUSE, lang, me: 'ann' }], person: [person('ann', { access: 'owner' })] })
      const host = await mount(box, h(ModelKeys))
      expect(host.textContent).toContain(heading)
      for (const name of ['Anthropic', 'OpenAI', 'OpenRouter', 'Google', customLabel]) expect(host.textContent).toContain(name)
      await cleanup(); cleanup = async () => {}
    }
  })

  it('shows one plain missing-key line when no model service is connected, and selector + prices when connected', async () => {
    const scout = person('scout', { name: 'Scout', agent: true })
    // Without any key connected
    const noKeySource: Source = { ...memorySource(), services: { list: async () => ({ ready: true, all: joinedAll([]) }), put: async () => joinedAll([])[0]!, end: async () => {} } }
    const boxEmpty = new Box(noKeySource, { house: [{ ...HOUSE, lang: 'en', me: 'ann' }], person: [person('ann', { access: 'owner' }), scout] })
    const emptyHost = await mount(boxEmpty, h(Mind, { agent: scout }))
    expect(emptyHost.textContent).toContain('Connect a model service in Settings')
    expect(emptyHost.querySelector('a[href="#/settings/apps"]')).not.toBeNull()
    await cleanup(); cleanup = async () => {}

    // With Anthropic connected
    const withKeySource: Source = { ...memorySource(), services: { list: async () => ({ ready: true, all: joinedAll(['ai-anthropic']) }), put: async () => joinedAll(['ai-anthropic'])[0]!, end: async () => {} } }
    const boxReady = new Box(withKeySource, { house: [{ ...HOUSE, lang: 'en', me: 'ann' }], person: [person('ann', { access: 'owner' }), scout] })
    const readyHost = await mount(boxReady, h(Mind, { agent: scout }))
    expect(readyHost.textContent).toContain('Who does the thinking')
    expect(readyHost.textContent).toContain('Words go to Anthropic, with personal details hidden first.')
    expect(readyHost.textContent).toContain('per 1M tokens')
  })
})
