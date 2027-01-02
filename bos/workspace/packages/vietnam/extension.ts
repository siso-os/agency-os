// origin: siso build. What the Vietnam pack brings, declared. The core finds this file where it stands and names no country:
// a business that is not given `packages/vietnam` runs the very same core without it.
import { defineExtension } from '../sdk/index.ts'
import { createVietnamCountryPack } from './country-pack.ts'

const pack = createVietnamCountryPack(), MOST = 300
const part = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim().slice(0, MOST) : undefined)
function tidied(given: Readonly<Record<string, unknown>>) {
  const line = part(given.line), ward = part(given.ward), district = part(given.district), province = part(given.province)
  return pack.addresses.clean({ ...(line ? { line } : {}), ...(ward ? { ward } : {}), ...(district ? { district } : {}), ...(province ? { province } : {}) })
}

export default defineExtension({
  contract: 1,
  id: 'vietnam',
  version: '1.0.0',
  name: { en: 'Vietnam', vi: 'Việt Nam' },
  when: { currency: pack.currency },
  services: { 'country-pack': pack },
  routes: [{
    method: 'POST', path: '/address/tidy',
    async handle(request, { caller }) {
      // The core asks this before anybody gets here. It is asked again, so the route stays shut by itself wherever it is mounted.
      if (!caller?.id) return Response.json({ why: 'Sign in first.' }, { status: 401 })
      if (caller.access === 'guest') return Response.json({ why: 'That is not open to you.' }, { status: 403 })
      const given: unknown = await request.json().catch(() => null)
      if (!given || typeof given !== 'object' || Array.isArray(given)) return Response.json({ why: 'That could not be read.' }, { status: 400 })
      return Response.json(tidied(given as Record<string, unknown>))
    },
  }],
  tools: [{
    name: 'address_tidy',
    about: 'Brings a Vietnamese address to the wards and provinces that hold since July 2025. It changes nothing in the books.',
    input: { properties: {
      line: { type: 'string', description: 'House number and street' }, ward: { type: 'string' }, district: { type: 'string', description: 'As it was before July 2025' }, province: { type: 'string' },
    } },
    run: (input) => JSON.parse(JSON.stringify(tidied(input))),
  }],
})
