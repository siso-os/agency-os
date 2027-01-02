import type { ModuleRequest, SeesFn } from '../base/server-kind.ts'
import type { Kinds } from '../base/model.ts'
import { limitsOf, seesCell } from '../roles/rights.ts'
import {
  assignLeadToSeller,
  captureAttributedLead,
  getLeadSlaReport,
  recordLeadFirstReply,
} from '../ad-attribution/api.ts'

type Other = 'outlet' | 'pitch' | 'advert' | 'copy'
export const otherSees: { [K in Other]: SeesFn<Kinds[K]> } = {
  outlet: (me, _item, { inside }) => inside(me),
  pitch: (me, _item, { inside }) => inside(me),
  advert: (me, _item, { tills }) => tills(me),
  copy: (me, one, { here, sees }) => {
    const row = here.one('row', one.good)
    return !!row && sees(here, me.id, 'row', row) && Object.keys(one.facts ?? {}).every(field => seesCell(here, limitsOf(here, me), row.table, field, row))
  },
}
export const requests: ModuleRequest[] = [
  {
    method: 'GET', path: '/modules/marketing/today', who: 'person',
    async run({ here }) {
      const { workOf } = await import('./adverts/today.ts')
      return { value: workOf(here.all('advert'), here.one('house', 'house')!.currency) }
    },
  },
  {
    method: 'POST', path: '/modules/marketing/adverts', who: 'person', fresh: true, raw: true, write: 'held',
    async run({ here, who, query, bytes, commit }) {
      const { advertCall } = await import('./adverts/door.ts')
      return { response: await advertCall(here, who, query, bytes ?? null, commit!) }
    },
  },
  {
    method: 'POST', path: '/modules/marketing/article-links', who: 'person', write: 'held',
    async run({ here, who, body, commit }) {
      const { reportArticleLinks } = await import('./copy/article-links.ts')
      const me = here.one('person', who)
      const res = reportArticleLinks(here, me, {
        text: typeof body.text === 'string' ? body.text : undefined,
        entries: Array.isArray(body.entries) ? (body.entries as never) : undefined,
        channel: typeof body.channel === 'string' ? body.channel : undefined,
      })
      if (!res.ok) {
        const status = res.stop === 'denied' ? 403 : 400
        return { response: Response.json({ ok: false, why: res.stop }, { status }) }
      }
      if (res.changes.length && commit) {
        if (!(await commit(res.changes))) return { response: Response.json({ ok: false, why: 'waiting' }, { status: 409 }) }
      }
      return { value: { ok: true, summary: res.summary, items: res.items } }
    },
  },
  {
    method: 'POST', path: '/modules/marketing/post-links', who: 'person', write: 'held',
    async run({ here, who, body, commit }) {
      const { recordPostLinks } = await import('./post-links.ts')
      const me = here.one('person', who)
      const res = recordPostLinks(here, me, {
        items: Array.isArray(body.items) ? (body.items as never) : undefined,
        text: typeof body.text === 'string' ? body.text : undefined,
        channel: typeof body.channel === 'string' ? body.channel : undefined,
        via: body.via === 'ui' || body.via === 'mcp' ? body.via : 'api',
      })
      if (!res.ok) {
        const status = res.stop === 'denied' ? 403 : 400
        return { response: Response.json({ ok: false, why: res.stop }, { status }) }
      }
      if (res.changes.length && commit) {
        if (!(await commit(res.changes))) return { response: Response.json({ ok: false, why: 'waiting' }, { status: 409 }) }
      }
      return { value: { ok: true, batchId: res.batchId, undoUntil: res.undoUntil, summary: res.summary, items: res.items } }
    },
  },
  {
    method: 'POST', path: '/modules/marketing/post-links/undo', who: 'person', write: 'held',
    async run({ here, who, body, commit }) {
      const { undoPostLink } = await import('./post-links.ts')
      const me = here.one('person', who)
      const res = undoPostLink(here, me, {
        id: typeof body.id === 'string' ? body.id : undefined,
        batchId: typeof body.batchId === 'string' ? body.batchId : undefined,
      })
      if (!res.ok) {
        const status = res.stop === 'denied' ? 403 : res.stop === 'not_found' ? 404 : res.stop === 'window_expired' ? 409 : 400
        return { response: Response.json({ ok: false, why: res.stop }, { status }) }
      }
      if (res.changes.length && commit) {
        if (!(await commit(res.changes))) return { response: Response.json({ ok: false, why: 'waiting' }, { status: 409 }) }
      }
      return { value: { ok: true, undoneIds: res.undoneIds } }
    },
  },
  {
    method: 'POST', path: '/modules/marketing/post-links/revoke', who: 'person', write: 'held',
    async run({ here, who, body, commit }) {
      const { revokePostLink } = await import('./post-links.ts')
      const me = here.one('person', who)
      const res = revokePostLink(here, me, { id: typeof body.id === 'string' ? body.id : '' })
      if (!res.ok) {
        const status = res.stop === 'denied' ? 403 : res.stop === 'not_found' ? 404 : 400
        return { response: Response.json({ ok: false, why: res.stop }, { status }) }
      }
      if (res.changes.length && commit) {
        if (!(await commit(res.changes))) return { response: Response.json({ ok: false, why: 'waiting' }, { status: 409 }) }
      }
      return { value: { ok: true, revokedId: res.revokedId } }
    },
  },
  {
    method: 'GET', path: '/modules/marketing/post-links/report', who: 'person',
    async run({ here, who, query }) {
      const { postLinksReportOf } = await import('./post-links.ts')
      const me = here.one('person', who)
      const rawLimit = query.get('limit')
      const res = postLinksReportOf(here, me, {
        actorId: query.get('actor') ?? undefined,
        channel: query.get('channel') ?? undefined,
        day: query.get('day') ?? undefined,
        limit: rawLimit ? Number(rawLimit) : undefined,
      })
      if (!res.ok) {
        const status = res.stop === 'denied' ? 403 : 400
        return { response: Response.json({ ok: false, why: res.stop }, { status }) }
      }
      return { value: { ok: true, ...res.report } }
    },
  },
  {
    method: 'GET', path: '/modules/marketing/lead-sla', who: 'person', files: 'lead-sla/',
    async run({ here, who, query, files }) {
      return { response: await getLeadSlaReport(here, who, query, files) }
    },
  },
  {
    method: 'POST', path: '/modules/marketing/lead-sla/capture', who: 'person', files: 'lead-sla/',
    async run({ here, who, body, files }) {
      return { response: await captureAttributedLead(here, who, body, files) }
    },
  },
  {
    method: 'POST', path: '/modules/marketing/lead-sla/assign', who: 'person', files: 'lead-sla/', write: 'direct',
    async run({ here, who, body, files, commit }) {
      return { response: await assignLeadToSeller(here, who, body, files, commit) }
    },
  },
  {
    method: 'POST', path: '/modules/marketing/lead-sla/reply', who: 'person', files: 'lead-sla/',
    async run({ here, who, body, files }) {
      return { response: await recordLeadFirstReply(here, who, body, files) }
    },
  },
]
