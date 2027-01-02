// origin: siso build. The post room of the server: what knocks at `/in/<wire>` is read and put into the workspace, what is on its way is
// sent, once. Before a message goes out that is written down, so after a power cut nobody guesses: one that may have gone says so.
import type { Box } from '../base/box.ts'
import type { Lang, Saying, Turn, Wire, Wired } from '../base/model.ts'
import { limits } from '../server/limits.ts'
import { answered, keepAnswer } from '../server/once.ts'
import type { Seal } from '../server/seal.ts'
import type { Post, Send } from '../server/send.ts'
import type { Keep, Run } from '../server/sql.ts'
import { lookAt } from '../care/last.ts'
import { arrive, forward, threadOf, type Wanted } from './mail.ts'
import { samePhone } from '../base/phones.ts'
import { isFree, isOpen } from './threads.ts'
import { emailWire, type EmailWireKeys, type EmailWireOptions } from '../wires/email.ts'
import { OPEN, readWeb, script, seenUp, shownTo, slowed, visitor } from '../wires/web.ts'
import { heard as serviceResult, retryAt, spread } from '../server/foundation.ts'
import { metaWire, type MetaChannel, type MetaKeys } from '../wires/meta.ts'
import { whatsapp, type Keys } from '../wires/whatsapp.ts'
import { plainly, type Came, type Mail, type Sent, type WireOut } from '../wires/wire.ts'
import { handleOmnichannelWebhook, type OmnichannelSecrets, type OmnichannelSource } from './omnichannel.ts'
export { routeThread } from './agent-router.ts'

export interface Room { keep: Keep; /** Whether one may leave this moment: its switch, the agents, the night (`server/send.ts`). */ may?: Send['talk']; /** Sends an outbound email reply through `server/send.ts` (switches, quiet hours, stop list). */ sendEmail?: (post: Post) => Promise<{ id: string } | { not: 'twice' | 'address' | 'stopped' }>; /** Our own outbound email address(es) for mail-loop prevention. */ ourEmails?: () => Promise<readonly string[]>; /** Resend API key from the vault (`email`), used to fetch received emails and attachments. */ resendKey?: () => Promise<string | undefined>; /** Override Resend API base URL for tests on 127.0.0.1. */ resendApiBase?: string; /** Persistent once-gate so inbound email webhooks return 200 only after work is written down. */ once?: EmailWireOptions['once']; /** Its keys are kept sealed where the server has something to seal with. */ seal?: Seal; /** Takes out what our own people said to us there; the rest is from customers (`server/chats.ts`). */ staff?: (came: Came[]) => Promise<Came[]>; /** Answers somebody from the web by itself, where that is on (`masks/reply.ts`). */ came?: (turn: Turn, at: string) => unknown; /** Fallback WhatsApp wire from a self-declared connect block (e.g., whatsapp-link). */ link?: () => Promise<(WireOut & { line?: string }) | null>; box: Box; /** One after the other, with everybody else's edits. */ inTurn: <T>(run: () => Promise<T>) => Promise<T>; /** Reads a body, or null when it is too long. */ body: (request: Request, most: number) => Promise<Uint8Array<ArrayBuffer> | null>; /** Writes this with the next step of the box, or not at all; nothing takes it back. */ beside: (also?: (run: Run) => void) => void; /** For a test: another way out. */ fetch?: (input: string, init?: RequestInit) => Promise<Response> }
/** Clocks differ, and an answer may be written before theirs arrives: the last minutes are told again, and their page knows what it has. */
const SLACK = 600_000
const MOST_WEB = 20_000, MOST_KNOCK = 3_000_000
export const FIELDS = ['number', 'account', 'key', 'secret'] as const
const web = (value: unknown, status = 200) => new Response(JSON.stringify(value), { status, headers: { ...OPEN, 'content-type': 'application/json; charset=utf-8' } })

export function postRoom({ keep, box, inTurn, body, beside, seal, may, sendEmail, ourEmails, resendKey, resendApiBase, once, came: heardOne, staff, link, fetch: way }: Room) {
  const { secrets } = keep, busy = new Set<string>(), queues = new Map<string, Promise<unknown>>(), kept = limits(keep, 'chat'), often = kept.slowed('often', 20, 600_000), loud = kept.slowed('loud', 100, 600_000), looks = slowed(400, 600_000), begins = kept.slowed('begins', 20, 3_600_000)
  const lang = (): Lang => box.one('house', 'house')?.lang ?? 'en'
  const WIRE = 'wire/whatsapp', keepKeys = async (keys: Keys) => { const text = JSON.stringify(keys); await secrets.put(WIRE, seal?.ready ? await seal.shut(WIRE, text) : text) }
  const keysOf = async (): Promise<Keys | null> => { const kept = await secrets.get(WIRE), text = kept?.startsWith('v1:') ? await seal?.open(WIRE, kept) : kept; return text ? (JSON.parse(text) as Keys) : null }
  const EMAIL_WIRE = 'wire/email', EMAIL_ACCESS = 'wire/email/access', keepEmailKeys = async (keys: EmailWireKeys) => { const text = JSON.stringify(keys); await secrets.put(EMAIL_WIRE, seal?.ready ? await seal.shut(EMAIL_WIRE, text) : text) }
  const emailKeysOf = async (): Promise<EmailWireKeys | null> => { const kept = await secrets.get(EMAIL_WIRE), text = kept?.startsWith('v1:') ? await seal?.open(EMAIL_WIRE, kept) : kept; return text ? (JSON.parse(text) as EmailWireKeys) : null }
  const metaSecret = (channel: MetaChannel) => `wire/${channel}`, metaLine = (channel: MetaChannel) => `wire/${channel}/line`
  const keepMetaKeys = async (channel: MetaChannel, keys: MetaKeys) => { const name = metaSecret(channel), text = JSON.stringify(keys); await secrets.put(name, seal?.ready ? await seal.shut(name, text) : text) }
  const metaKeysOf = async (channel: MetaChannel): Promise<MetaKeys | null> => { const name = metaSecret(channel), kept = await secrets.get(name), text = kept?.startsWith('v1:') ? await seal?.open(name, kept) : kept; return text ? (JSON.parse(text) as MetaKeys) : null }
  const readSealedJson = async <T>(name: string): Promise<T | null> => {
    const kept = await secrets.get(name)
    if (!kept) return null
    const text = kept.startsWith('v1:') ? await seal?.open(name, kept) : kept
    if (!text) return null
    try { return JSON.parse(text) as T } catch { return null }
  }
  const omnichannelSecrets = async (): Promise<OmnichannelSecrets> => {
    const ms = await metaKeysOf('messenger')
    const zalo = await readSealedJson<{ appId?: string; oaSecretKey?: string }>('wire/zalo_oa')
    const tiktok = await readSealedJson<{ appSecret?: string }>('wire/tiktok')
    const website = await readSealedJson<{ webhookSecret?: string }>('wire/website_webhook')
    return {
      ...(ms ? { messenger: { appSecret: ms.secret, verifyToken: ms.check } } : {}),
      ...(zalo ? { zalo_oa: zalo } : {}),
      ...(tiktok ? { tiktok } : {}),
      ...(website ? { website } : {}),
    }
  }
  const metaOut = async (channel: MetaChannel) => { const keys = await metaKeysOf(channel); return keys && metaWire(channel, keys, way) }
  // One from before keys were sealed.
  void secrets.get(WIRE).then((text) => (text?.startsWith('{') && seal?.ready ? keepKeys(JSON.parse(text) as Keys) : undefined)).catch((error) => console.error(error))
  const wire = async () => { const keys = await keysOf(); return keys && whatsapp(keys, way, (shown) => box.all('desk').some((one) => !one.off && !!one.number && one.channels.includes('whatsapp') && samePhone(one.number, shown))) }
  const mailWire = async (deliver?: EmailWireOptions['deliver']) => {
    const keys = await emailKeysOf()
    if (!keys) return null
    return emailWire(keys, {
      ourAddresses: ourEmails,
      resendKey,
      ...(resendApiBase ? { resendApiBase } : {}),
      lang,
      ...(once ? { once } : {}),
      ...(deliver ? { deliver } : {}),
      onAccessProblem: async (problem) => {
        if (problem) await secrets.put(EMAIL_ACCESS, problem)
        else await secrets.take(EMAIL_ACCESS)
      },
      fetch: way,
    })
  }
  const own = (run: () => unknown) => inTurn(async () => { await run(); await box.settled() })

  /** A picture is there as soon as its message is; what is in it follows. Until then it stands on a list, so a restart fetches it. */
  async function bring(out: WireOut, { id, file }: Wanted) {
    for (let tries = 0; tries < 3; tries += 1) {
      try {
        const got = await out.bring?.(file)
        if (got) { await keep.putFile(id, { bytes: got.bytes, type: got.type, by: 'server' }); await own(() => box.quietly(() => box.patch('file', id, { size: got.bytes.length, type: got.type }))) }
        await secrets.take(`bring/${id}`)
        return
      } catch { await new Promise((done) => { setTimeout(done, 1_000 * 4 ** tries) }) }
    }
  }
  async function take(which: Wire, mail: Omit<Mail, 'answer'>, out?: WireOut | null) {
    let wanted: Wanted[] = []
    const arrivedIds = mail.came?.map((one) => one.id) ?? []
    await own(async () => {
      wanted = await arrive(box, which, mail, lang())
      for (const one of wanted) {
        if (one.file.inlineBytes) continue
        await secrets.put(`bring/${one.id}`, JSON.stringify(one.file))
      }
    })
    for (const one of wanted) {
      if (one.file.inlineBytes) {
        await keep.putFile(one.id, { bytes: one.file.inlineBytes, type: one.file.type, by: 'server' })
        await own(() => box.quietly(() => box.patch('file', one.id, { size: one.file.inlineBytes!.length, type: one.file.type })))
      } else if (out) {
        void bring(out, one)
      }
    }
    if (heardOne) {
      for (const fromId of arrivedIds) {
        const turn = box.all('turn').find((one) => one.way === 'in' && one.from === fromId)
        if (turn) void heardOne(turn, '')
      }
    }
  }

  const became = (turn: Turn, sent: Sent) => own(() => { const now = box.one('turn', turn.id), next = 'id' in sent ? 'sent' : 'failed'; if (!now) return; box.quietly(() => box.patch('turn', turn.id, { ...(forward(now.state, next) ? { state: next } : {}), ...('id' in sent ? { from: sent.id } : forward(now.state, next) ? { error: sent.error } : {}) })) })
  async function send(id: string) {
    const turn = box.one('turn', id), thread = box.one('thread', turn?.thread)
    if (turn?.state !== 'sending' || !thread) return
    // The last look, for what a rule or the house itself wrote too. What a person was asked about has had its yes.
    const { verdict } = lookAt(box, { of: 'turn', was: null, now: turn }); if (verdict === 'stop' || (verdict === 'hold' && turn.via)) return became(turn, { error: 'private', sure: true })
    if (thread.wire === 'email') {
      const dest = thread.who.handle?.trim().toLowerCase()
      if (!dest || !dest.includes('@')) return became(turn, { error: 'nobody', sure: true })
      if (!sendEmail) return became(turn, { error: 'off', sure: true })
      const inReplyTo = box.one('turn', turn.to)?.from ?? thread.refs?.at(-1)
      const refs = [...new Set([...(thread.refs ?? []), ...(inReplyTo ? [inReplyTo] : [])])].slice(-20)
      // The number of a mail ends in the domain it is from, as every mail server expects.
      const fromLine = thread.line?.trim() || (await ourEmails?.())?.find((one) => one.includes('@'))?.trim()
      const msgId = `<${turn.id}@${fromLine?.split('@')[1]?.trim().toLowerCase() || 'mail.invalid'}>`
      const subjectBase = thread.subject?.trim() || (box.one('house', 'house')?.name ?? 'Message')
      const head = /^re:/i.test(subjectBase) ? subjectBase : `Re: ${subjectBase}`
      const headers: Record<string, string> = {
        'Message-ID': msgId,
        'X-Inbox-Loop': '1',
        ...(inReplyTo ? { 'In-Reply-To': inReplyTo } : {}),
        ...(refs.length ? { References: refs.join(' ') } : {}),
      }
      const files: NonNullable<Post['files']> = []
      for (const fileId of turn.files ?? []) {
        const kept = await keep.file(fileId)
        if (!kept) return became(turn, { error: '131053', sure: true })
        let raw = ''; for (let i = 0; i < kept.bytes.length; i += 0x8000) raw += String.fromCharCode(...kept.bytes.subarray(i, i + 0x8000))
        files.push({ name: box.one('file', fileId)?.name ?? 'file', content: btoa(raw), type: kept.type })
      }
      const queued = await sendEmail({
        once: `inbox/${turn.id}.${turn.tries ?? 0}`,
        way: 'email',
        to: dest,
        head,
        words: turn.words,
        headers,
        ...(files.length ? { files } : {}),
        kind: 'inbox',
        about: turn.id,
        by: turn.by,
        alone: !!turn.via,
      })
      if ('not' in queued) {
        if (queued.not === 'stopped') return became(turn, { error: '131050', sure: true })
        if (queued.not === 'address') return became(turn, { error: 'nobody', sure: true })
      } else {
        await own(() => box.quietly(() => {
          box.patch('turn', turn.id, { from: msgId })
          box.patch('thread', thread.id, { refs: [...new Set([...(thread.refs ?? []), msgId])].slice(-20) })
        }))
      }
      return
    }
    if (thread.wire === 'messenger' || thread.wire === 'instagram') {
      const channel = thread.wire
      if (turn.tries) await new Promise(resolve => setTimeout(resolve, spread(250)))
      if (box.one('turn', id) !== turn) return
      const mark = `sent/${id}.${turn.tries ?? 0}`
      if (await secrets.get(mark)) return became(turn, { error: 'unsure', sure: false })
      const out = await metaOut(channel)
      if (!out) return became(turn, { error: 'off', sure: true })
      if (!isFree(thread)) return became(turn, { error: '2018278', sure: true })
      const now = Date.now(), word = (await may?.({ by: turn.by, alone: !!turn.via, answers: now - (thread.heard ?? 0) < 3_600_000 }, now)) ?? 'go'
      if (word === 'later') return
      if (word !== 'go') return became(turn, { error: word === 'off' ? 'switched' : word, sure: true })
      if (await retryAt(keep, channel, !!turn.tries)) return
      await secrets.put(mark, String(Date.now()))
      const sent: Sent = await out.send({ turn, thread }).catch(() => ({ error: 'unsure', sure: false }))
      await serviceResult(keep, channel, 'id' in sent || (sent.sure && !/^(?:429|5\d\d|4|613)$/.test(sent.error)))
      await became(turn, sent)
      await secrets.take(mark)
      return
    }
    if (thread.wire !== 'whatsapp') return became(turn, { id })
    if (turn.tries) await new Promise(resolve => setTimeout(resolve, spread(250)))
    if (box.one('turn', id) !== turn) return
    const mark = `sent/${id}.${turn.tries ?? 0}`
    if (await secrets.get(mark)) return became(turn, { error: 'unsure', sure: false })
    const meta = await wire(), out = meta ?? (await link?.()), ready = turn.ready && box.one('saying', turn.ready.id), fileId = turn.files?.[0]
    if (!out) return became(turn, { error: 'off', sure: true })
    if (meta && !ready && !isFree(thread)) return became(turn, { error: '131047', sure: true })
    if (ready && thread.stop) return became(turn, { error: '131050', sure: true })
    if (turn.ready && !ready?.ready) return became(turn, { error: '132001', sure: true })
    const kept = fileId ? await keep.file(fileId) : null, to = box.one('turn', turn.to)?.from
    if (fileId && !kept) return became(turn, { error: '131053', sure: true })
    // Read again as the last thing before it leaves. One nobody pressed for waits; what somebody pressed for says that it did not go.
    const now = Date.now(), word = (await may?.({ by: turn.by, alone: !!turn.via, answers: now - (thread.heard ?? 0) < 3_600_000 }, now)) ?? 'go'
    if (word === 'later') return
    if (word !== 'go') return became(turn, { error: word === 'off' ? 'switched' : word, sure: true })
    if (await retryAt(keep, 'whatsapp', !!turn.tries)) return
    await secrets.put(mark, String(Date.now()))
    const sent: Sent = await out.send({ turn, thread, ...(to ? { to } : {}), ...(ready?.ready ? { ready: { name: ready.name, lang: ready.ready.lang, words: ready.words } } : {}), ...(kept ? { file: { bytes: kept.bytes, type: kept.type, name: box.one('file', fileId)?.name ?? 'file' } } : {}) })
      .catch(() => ({ error: 'unsure', sure: false }))
    await serviceResult(keep, 'whatsapp', 'id' in sent || (sent.sure && !/^(?:429|5\d\d|131016|130429)$/.test(sent.error)))
    await became(turn, sent)
    await secrets.take(mark)
  }
  /** One customer gets their messages in order; another's do not wait for that. */
  const look = () => {
    for (const { id, thread, state } of box.all('turn')) {
      if (state !== 'sending' || busy.has(id)) continue
      busy.add(id)
      const next = (queues.get(thread) ?? Promise.resolve()).then(() => send(id)).catch((error) => console.error(error)).finally(() => { busy.delete(id); if (queues.get(thread) === next) queues.delete(thread) })
      queues.set(thread, next)
    }
  }
  let soon = false
  const heard = () => { if (!soon) { soon = true; setTimeout(() => { soon = false; look() }, 0) } }
  const stop = box.subscribe(heard)
  heard()
  void secrets.list('bring/').then(async (some) => {
    if (!some.length) return
    const wa = await wire(), em = await mailWire()
    for (const [key, rawFile] of some) {
      const file = JSON.parse(rawFile) as Wanted['file']
      const out = file.at.startsWith('resend:') ? em : wa
      if (out) void bring(out, { id: key.slice(6), file })
    }
  }).catch((error) => console.error(error))

  async function site(request: Request, path: string, from: string): Promise<Response> {
    const house = box.one('house', 'house')!
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: OPEN })
    if (path === 'web.js') return new Response(script(house), { headers: { ...OPEN, 'cache-control': 'public, max-age=300', 'content-type': 'text/javascript; charset=utf-8' } })
    if (await secrets.get('wire/web') === null) return web({ why: 'off' }, 404)
    const user = await visitor(request), thread = user ? threadOf(box, 'web', { user }) : undefined, here = isOpen(house)
    if (looks(from)) return web({ why: 'slow' }, 429)
    const file = /^web\/file\/([\w-]{1,80})$/.exec(path)?.[1]
    if (file) {
      const kept = thread && box.all('turn').some((one) => one.thread === thread.id && one.way === 'out' && one.files?.includes(file)) ? await keep.file(file) : null
      return kept ? new Response(kept.bytes, { headers: { ...OPEN, 'content-type': kept.type, 'content-disposition': 'attachment', 'content-security-policy': 'sandbox' } }) : web({ why: 'gone' }, 404)
    }
    if (path !== 'web') return web({ why: 'gone' }, 404)
    if (request.method === 'GET') {
      const said = new URL(request.url).searchParams, all = shownTo(box, thread, (Number(said.get('after')) || 0) - SLACK)
      if (thread) { const some = seenUp(box, thread, said.get('seen') === '1'); if (some.length) await take('web', { became: some }) }
      return web({ turns: all, here })
    }
    if (!user) return web({ why: 'who' }, 400)
    const bytes = await body(request, MOST_WEB); let given: unknown
    try { given = JSON.parse(new TextDecoder().decode(bytes ?? new Uint8Array())) } catch { given = null }
    const came = given && typeof given === 'object' ? readWeb(user, given as Record<string, unknown>) : null
    if (!came) return web({ why: 'words' }, 400)
    // Sent again because the answer got lost: the same answer, however often it was tried. The key is the visitor's own.
    const ask = { key: `web/${user}/${came.id}`, fingerprint: came.words }, shown = () => { const turn = box.all('turn').find((one) => one.from === came.id); return shownTo(box, threadOf(box, 'web', { user })).find((one) => one.id === turn?.id) }, first = { id: came.id, in: true, at: came.at, words: came.words }
    await kept.ready()
    const got = await inTurn(async () => {
      const before = await answered<typeof first>(keep, ask)
      if (before) return before === 'other' ? 409 : before.kept
      // One visitor writes so much, and all of them behind one address a good deal more.
      if (often(`one ${user}`) || loud(from) || (!thread && begins(from))) return 429
      beside(keepAnswer(ask, first))
      try { await arrive(box, 'web', { came: [came] }, lang()); const saved = await box.settled(); if (saved.state === 'refused') throw new Error(`From the website, not kept: ${saved.why}`) } finally { beside() }
      const turn = box.all('turn').find((one) => one.from === came.id); if (turn) void heardOne?.(turn, new URL(request.url).origin)
      return first
    })
    if (typeof got === 'number') return web({ why: got === 409 ? 'other' : 'slow' }, got)
    return web({ turn: shown() ?? got, here })
  }

  return {
    async mail(request: Request, path: string, from: string): Promise<Response> {
      const omniChannel: OmnichannelSource | null =
        path === 'zalo-oa' || path === 'omnichannel/zalo_oa' ? 'zalo_oa'
          : path === 'tiktok' || path === 'omnichannel/tiktok' ? 'tiktok'
            : path === 'omnichannel/messenger' ? 'messenger'
              : path === 'omnichannel/website' ? 'website'
                : null
      if (omniChannel) {
        const raw = request.method === 'POST' ? await body(request, MOST_KNOCK) : new Uint8Array()
        if (!raw) return plainly('No.', 413)
        const secretsConfig = await omnichannelSecrets()
        const { response } = handleOmnichannelWebhook({
          channel: omniChannel,
          request,
          rawBody: raw,
          secrets: secretsConfig,
        })
        return response
      }
      if (path === 'web' || path === 'web.js' || path.startsWith('web/')) return site(request, path, from)
      if (path === 'email' || path === 'email/resend' || path === 'email/cloudflare') {
        if (request.method !== 'POST') return plainly('No.', 404)
        let out: WireOut | null = null
        out = await mailWire(async (came) => { await take('email', { came: [came] }, out) })
        if (!out) return plainly('No.', 404)
        const raw = await body(request, MOST_KNOCK)
        if (!raw) return plainly('No.', 413)
        const { answer } = await out.read(request, raw)
        return answer
      }
      if (path === 'messenger' || path === 'instagram') {
        const out = await metaOut(path)
        if (!out || !['GET', 'POST'].includes(request.method)) return plainly('No.', 404)
        const raw = request.method === 'POST' ? await body(request, MOST_KNOCK) : new Uint8Array()
        if (!raw) return plainly('No.', 413)
        const { answer, ...mail } = await out.read(request, raw)
        if (answer.ok && (mail.came?.length || mail.became?.length || mail.marks?.length || mail.moved?.length)) await take(path, mail, out)
        return answer
      }
      const out = path === 'whatsapp' ? await wire() : null
      if (!out || !['GET', 'POST'].includes(request.method)) return plainly('No.', 404)
      const raw = request.method === 'POST' ? await body(request, MOST_KNOCK) : new Uint8Array()
      if (!raw) return plainly('No.', 413)
      const { answer, ...mail } = await out.read(request, raw)
      if (answer.ok && mail.came?.length && staff) mail.came = await staff(mail.came)
      // Meta hears "ok" once it is written down: anything else, and it knocks again.
      if (answer.ok && (mail.came?.length || mail.became?.length || mail.marks?.length || mail.moved?.length)) await take('whatsapp', mail, out)
      return answer
    },
    /** Called by `server/send.ts` when a queued inbox email reply has actually been sent. */
    async emailSent(turnId: string, ref?: string) {
      const turn = box.one('turn', turnId)
      if (turn) await became(turn, { id: turn.from ?? ref ?? turnId })
    },
    /** For whoever else writes from this number. */
    async keys() { const keys = await keysOf(); return keys && { number: keys.number, key: keys.key, line: (await secrets.get('wire/whatsapp/line')) ?? '' } },
    wires: {
      async list(): Promise<Wired[]> {
        const keys = await keysOf(), line = await secrets.get('wire/whatsapp/line'), linked = !keys ? await link?.() : null, em = await emailKeysOf(), emailAccess = await secrets.get(EMAIL_ACCESS)
        const msKeys = await metaKeysOf('messenger'), msLine = await secrets.get(metaLine('messenger'))
        const igKeys = await metaKeysOf('instagram'), igLine = await secrets.get(metaLine('instagram'))
        return [
          { wire: 'whatsapp', on: !!keys || !!linked, path: '/in/whatsapp', ...(line ? { line } : linked?.line ? { line: linked.line } : {}), ...(keys ? { check: keys.check } : {}) },
          { wire: 'messenger', on: !!msKeys, path: '/in/messenger', ...(msLine ? { line: msLine } : {}), ...(msKeys ? { check: msKeys.check } : {}) },
          { wire: 'instagram', on: !!igKeys, path: '/in/instagram', ...(igLine ? { line: igLine } : {}), ...(igKeys ? { check: igKeys.check } : {}) },
          { wire: 'email', on: !!(em?.resendSecret || em?.cloudflareSecret), path: '/in/email/resend', ...(em?.address ? { line: em.address } : {}), ...(em?.cloudflareSecret ? { check: '/in/email/cloudflare' } : {}), ...(emailAccess ? { why: emailAccess } : {}) },
          { wire: 'web', on: await secrets.get('wire/web') !== null, path: '/in/web.js' },
        ]
      },
      /** Tried before it is kept: a wrong key is said at once, and not when a customer waits. */
      async join(which: Wire, given: Record<string, unknown>): Promise<Wired> {
        if (which === 'web') { await secrets.put('wire/web', '{}'); return { wire: 'web', on: true, path: '/in/web.js' } }
        if (which === 'email') {
          const had = await emailKeysOf()
          const resendSecret = String(given.resendSecret ?? '').trim() || had?.resendSecret || ''
          const cloudflareSecret = String(given.cloudflareSecret ?? '').trim() || had?.cloudflareSecret || ''
          const address = String(given.address ?? '').trim() || had?.address || ''
          const base = { wire: 'email' as const, path: '/in/email/resend' }
          if (!resendSecret && !cloudflareSecret) return { ...base, on: !!(had?.resendSecret || had?.cloudflareSecret), why: 'short' }
          await keepEmailKeys({ ...(resendSecret ? { resendSecret } : {}), ...(cloudflareSecret ? { cloudflareSecret } : {}), ...(address ? { address } : {}) })
          return { ...base, on: true, ...(address ? { line: address } : {}), ...(cloudflareSecret ? { check: '/in/email/cloudflare' } : {}) }
        }
        if (which === 'messenger' || which === 'instagram') {
          const had = await metaKeysOf(which), base = { wire: which, path: `/in/${which}` }
          const pageId = String(given.pageId ?? '').trim() || had?.pageId || ''
          const key = String(given.key ?? '').trim() || had?.key || ''
          const secret = String(given.secret ?? '').trim() || had?.secret || ''
          const check = had?.check ?? crypto.randomUUID().replaceAll('-', '')
          if (!/^\d{5,32}$/.test(pageId) || !key || !secret) return { ...base, on: !!had, why: 'short' }
          const { line, why } = await metaWire(which, { pageId, key, secret, check }, way).state()
          if (why) return { ...base, on: !!had, why }
          await keepMetaKeys(which, { pageId, key, secret, check }); await secrets.put(metaLine(which), line ?? '')
          return { ...base, on: true, check, ...(line ? { line } : {}) }
        }
        const said = Object.fromEntries(FIELDS.map((one) => [one, String(given[one] ?? '').trim()])) as Omit<Keys, 'check'>, had = await keysOf()
        const keys: Keys = { ...said, key: said.key || had?.key || '', secret: said.secret || had?.secret || '', check: had?.check ?? crypto.randomUUID().replaceAll('-', '') }, base = { wire: 'whatsapp' as const, path: '/in/whatsapp' }
        if (!/^\d{5,25}$/.test(keys.number) || !/^\d{5,25}$/.test(keys.account) || !keys.key || !keys.secret) return { ...base, on: !!had, why: 'short' }
        const { line, why } = await whatsapp(keys, way).state()
        if (why) return { ...base, on: !!had, why }
        await keepKeys(keys); await secrets.put('wire/whatsapp/line', line ?? '')
        return { ...base, on: true, check: keys.check, ...(line ? { line } : {}) }
      },
      async end(which: Wire) { await secrets.take(`wire/${which}`); if (which === 'whatsapp') await secrets.take('wire/whatsapp/line'); if (which === 'messenger' || which === 'instagram') await secrets.take(metaLine(which)); if (which === 'email') await secrets.take(EMAIL_ACCESS) },
      /** The ready messages as WhatsApp has them now; one it no longer has goes here too. */
      async fetch(by: string): Promise<number> {
        const keys = await keysOf()
        if (!keys) return 0
        const some = await whatsapp(keys, way).ready(), now = Date.now(), idOf = (one: { name: string; lang: string }) => `wa-${one.name}-${one.lang}`
        await own(() => box.quietly(() => {
          for (const one of some) box.put('saying', { id: idOf(one), name: one.name, words: one.words, by, at: now, ready: { lang: one.lang, state: one.state, ...(one.why ? { why: one.why } : {}) } } satisfies Saying)
          for (const old of box.all('saying')) if (old.ready && old.id.startsWith('wa-') && !some.some((one) => idOf(one) === old.id)) box.drop('saying', old.id)
        }))
        return some.length
      },
    },
    stop, look,
  }
}
