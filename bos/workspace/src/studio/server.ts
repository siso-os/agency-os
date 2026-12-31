// origin: siso build. Server-only rules for Studio: who sees clips, who may write them, and forget rules. Never imported by pages.
import type { ForgetFor, SeesFor, WritesFor } from '../base/server-kind.ts'
import { KEY } from '../doors/keys.ts'
import { canPublishItem } from '../files/consent.ts'
import type { studio } from './kinds.ts'
import { renderChange } from './render-jobs.ts'

export const sees: SeesFor<typeof studio> = {
  clip: (me, _one, { inside }) => inside(me),
}

export const writes: WritesFor<typeof studio> = {
  clip: ({ me, was, now, here, isOwner, same }) => {
    if (!now) return !was!.approvals.length || isOwner(me) || 'fixed'
    if (me.agent && ((now.share && !same(was?.share, now.share)) || (now.upload && !same(was?.upload, now.upload)))) return 'open'
    if (now.share && !same(was?.share, now.share) && !KEY.test(now.share.key)) return 'fixed'
    if (now.upload && !same(was?.upload, now.upload) && !KEY.test(now.upload.key)) return 'fixed'
    // Consent gate: cannot move a clip to ready/out while a linked consent is withdrawn or expired.
    if ((now.state === 'ready' || now.state === 'out') && was?.state !== now.state) {
      const refs = [`clip:${now.id}`, ...now.shots.flatMap((s) => (s.file ? [`file:${s.file}`] : [])), ...now.versions.flatMap((v) => (v.file ? [`file:${v.file}`] : []))]
      const use = now.kind === 'ad' ? 'ads' : 'social'
      if (refs.some((ref) => !canPublishItem(here, ref, use).ok)) return 'unready'
    }
    // A film is asked for, taken, brought or given up one step at a time, by whoever does it.
    const job = renderChange(was, now, me.id, (id) => here.one('file', id))
    if (job) return job
    if (was && now.approvals.slice(0, was.approvals.length).some((one, n) => !same(one, was.approvals[n]))) return 'fixed'
    if (now.approvals.slice(was?.approvals.length ?? 0).some((one) => !one.outside && one.by !== me.id)) return 'name'
    return was ? (was.by === now.by || isOwner(me) || now.by === me.id ? true : 'fixed') : now.by === me.id || 'name'
  },
}

export const forget: ForgetFor<typeof studio> = {
  clip: 'open',
}
