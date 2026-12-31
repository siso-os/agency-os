// origin: siso build. End-to-end tests for customer email in the inbox against real Resend & Cloudflare shapes on 127.0.0.1:
// Resend metadata-only webhooks -> GET /emails/receiving/{id}?html_format=cid -> GET /attachments (host/redirect/25MB guards),
// non-email.received ignored, 5xx/429 -> 500 retry, 401/403 sending_only key fallback & settings warning, inline cid <15KB filter,
// Cloudflare MIME worker (omitted large files, Authentication-Results DMARC fail), DMARC unsure isolation & agent block,
// long HTML (>24k) dropped cleanly, threading, quote folding, outbound send through server/send.ts, and customer page display.
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { reserveMail } from '../workspace/src/server/effect.ts'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { setLocale } from '@siso-blocks/ui'
import { laidOut, MailFrame } from '../workspace/src/inbox/mail-frame.tsx'
import {
  encodeUtf8,
  fetchResendAttachment,
  isAllowedResendDownloadUrl,
  signCloudflareEmail,
  signResendInbound,
  toBase64,
} from '../../connect/src/index.ts'
import { buildCloudflareForwardPayload, parseRawEmail } from '../../connect/workers/cloudflare-email-worker.ts'
import { Box } from '../workspace/src/base/box.ts'
import { memorySource } from '../workspace/src/base/browser.ts'
import { wake } from '../workspace/src/cover/agent.ts'
import { act } from '../workspace/src/hands/deeds.ts'
import { mine } from '../workspace/src/outside/pages.ts'
import type { Ctx } from '../workspace/src/outside/draw.ts'
import { postRoom } from '../workspace/src/inbox/post.ts'
import { answer, turnsOf } from '../workspace/src/inbox/threads.ts'
import { sample } from '../workspace/src/sample.ts'
import { openSeal } from '../workspace/src/server/seal.ts'
import { openSend } from '../workspace/src/server/send.ts'
import { sqlKeep, TABLES } from '../workspace/src/server/sql.ts'
import { raise } from '../workspace/src/server/steps.ts'
import { doOnceGate } from '../workspace/src/server/stripe.ts'
import { openVault } from '../workspace/src/server/vault.ts'
import { isAutoOrBounce, isMailLoop, normalizeSubject, sanitizeEmailHtml, splitBodyAndQuote } from '../workspace/src/wires/email.ts'
import { rulesOf } from '../workspace/src/send/names.ts'

function memoryKeep() {
  const db = new DatabaseSync(':memory:')
  db.exec(TABLES)
  const run = (sql: string, ...given: (string | number | null | Uint8Array<ArrayBuffer>)[]) => {
    const stmt = db.prepare(sql)
    return /^\s*(SELECT|PRAGMA)|RETURNING\b/i.test(sql)
      ? (stmt.all(...given) as Record<string, unknown>[])
      : (stmt.run(...given), [])
  }
  raise(run)
  return sqlKeep({
    run,
    whole(fn) {
      db.exec('BEGIN')
      try { fn(); db.exec('COMMIT') } catch (e) { db.exec('ROLLBACK'); throw e }
    },
    close() { db.close() },
  })
}

interface PretendReceivedEmail {
  id: string
  from: string
  to: string[]
  cc?: string[]
  subject: string
  message_id: string
  created_at: string
  text: string | null
  html: string | null
  headers: Record<string, string>
  authentication?: { spf?: string; dkim?: string; dmarc?: string }
  attachments?: {
    id: string
    filename: string
    content_type: string
    content_disposition: string | null
    content_id: string | null
    size: number
    bytes: Uint8Array
    downloadUrl?: string
  }[]
}

describe('mail wire pure rules', () => {
  it('normalizes subjects across EN and VI prefixes, folds quotes, and strips signatures', () => {
    expect(normalizeSubject('Re: Fwd: Trả lời: Invoice #42')).toBe('invoice #42')
    const { body, quoted } = splitBodyAndQuote(
      'Yes, Tuesday works!\n\n-- \nAda Lovelace\nCEO\n\nOn Mon, Dec 24, 2026 at 10:00 AM Shop wrote:\n> Does Tuesday work?',
    )
    expect(body).toBe('Yes, Tuesday works!')
    expect(quoted).toContain('Does Tuesday work?')
    expect(body).not.toContain('Ada Lovelace')

    const mobile = splitBodyAndQuote('Sounds great.\n\nSent from my iPhone')
    expect(mobile.body).toBe('Sounds great.')
  })

  it('sanitizes HTML (no scripts/handlers/javascript URLs) and blocks outside pictures until pressed', () => {
    const raw = '<p>Hi <b onclick="alert(1)">there</b></p><script>steal()</script><iframe src="https://evil.test"></iframe><a href="javascript:alert(2)">click</a><img src="https://tracker.test/pixel.png" alt="logo">'
    const safe = sanitizeEmailHtml(raw)
    expect(safe.html).not.toContain('<script')
    expect(safe.html).not.toContain('<iframe')
    expect(safe.html).not.toContain('onclick')
    expect(safe.html).not.toContain('javascript:')
    expect(safe.html).toContain('data-blocked-src="https://tracker.test/pixel.png"')
    expect(safe.html).toContain('src=""')
    expect(safe.remoteImages).toBe(1)
  })

  it('shows a mail in a frame that runs nothing, whatever got past the cleaning', () => {
    const wicked = sanitizeEmailHtml('<b>Hi</b><video src="x"/onerror="alert(1)"></video><details/open/ontoggle=alert(2)>x</details><a href="java&#115;cript:alert(3)">y</a>').html
    const shown = (pictures: boolean) => renderToStaticMarkup(createElement(MailFrame, { html: wicked, pictures, title: 'Their email' }))
    const sandbox = /sandbox="([^"]*)"/.exec(shown(false))![1]!.split(' ')
    expect(sandbox).not.toContain('allow-scripts'); expect(sandbox).not.toContain('allow-forms'); expect(sandbox.some((one) => one.startsWith('allow-top-navigation'))).toBe(false)
    expect(shown(false)).toContain('default-src &#x27;none&#x27;'); expect(shown(false)).toMatch(/img-src data:;/); expect(shown(true)).toMatch(/img-src data: https:;/)
    expect(laidOut('<p>Only words<br>and more</p>')).toBe(false); expect(laidOut('<p>See <a href="https://a.test">this</a></p>')).toBe(true)
  })

  it('recognises auto-replies, bounces, and mail loops, and validates Resend attachment hosts', () => {
    expect(isAutoOrBounce({ from: 'user@example.test', subject: 'Re: Hi', headers: { 'auto-submitted': 'auto-replied' } })).toBe(true)
    expect(isAutoOrBounce({ from: 'mailer-daemon@mx.test', subject: 'Undeliverable', headers: { 'return-path': '<>' } })).toBe(true)
    expect(isAutoOrBounce({ from: 'ada@example.test', subject: 'Out of Office: Back Monday', headers: {} })).toBe(true)
    expect(isAutoOrBounce({ from: 'ada@example.test', subject: 'Need a quote', headers: { 'auto-submitted': 'no' } })).toBe(false)

    expect(isMailLoop({ from: 'ada@example.test', headers: { 'x-inbox-loop': '1' } }, ['hello@shop.test'])).toBe(true)
    expect(isMailLoop({ from: 'hello@shop.test', headers: {} }, ['hello@shop.test'])).toBe(true)
    expect(isMailLoop({ from: 'ada@example.test', headers: {} }, ['hello@shop.test'])).toBe(false)

    expect(isAllowedResendDownloadUrl('https://cdn.resend.app/abc/attachments/1?sig=x')).toBe(true)
    expect(isAllowedResendDownloadUrl('https://api.resend.com/receiving/1')).toBe(true)
    expect(isAllowedResendDownloadUrl('http://cdn.resend.app/abc/attachments/1')).toBe(false)
    expect(isAllowedResendDownloadUrl('https://evil.example/file.png')).toBe(false)
    expect(isAllowedResendDownloadUrl('https://resend.app.evil.example/file.png')).toBe(false)
  })
})

describe('mail in the inbox end-to-end (real Resend & Cloudflare shapes on 127.0.0.1)', () => {
  let server: Server
  let baseUrl: string
  const sentToResend: Record<string, unknown>[] = []
  const receivedStore = new Map<string, PretendReceivedEmail>()
  const failStatusByEmailId = new Map<string, number>()
  const resendSecret = `whsec_${btoa('pretend-resend-inbound-secret-32')}`
  const cfSecret = ['cf', 'pretend', 'shared', '1234567890'].join('_')

  beforeAll(async () => {
    server = createServer(async (req, res) => {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(Buffer.from(chunk))
      const raw = Buffer.concat(chunks).toString('utf8')
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')

      if (url.pathname === '/domains' && req.method === 'GET') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ data: [] }))
        return
      }
      if (url.pathname === '/emails' && req.method === 'POST') {
        sentToResend.push(JSON.parse(raw) as Record<string, unknown>)
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ id: `em_sent_${sentToResend.length}` }))
        return
      }

      // Real Resend GET /emails/receiving/{id}/attachments
      const attListMatch = /^\/emails\/receiving\/([^/]+)\/attachments$/.exec(url.pathname)
      if (attListMatch && req.method === 'GET') {
        const emailId = decodeURIComponent(attListMatch[1]!)
        const item = receivedStore.get(emailId)
        if (!item) { res.writeHead(404); res.end('{}'); return }
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({
          object: 'list',
          has_more: false,
          data: (item.attachments ?? []).map((a) => ({
            id: a.id,
            filename: a.filename,
            size: a.size,
            content_type: a.content_type,
            content_disposition: a.content_disposition,
            content_id: a.content_id,
            download_url: a.downloadUrl ?? `${baseUrl}/cdn/${emailId}/${a.id}`,
            expires_at: '2026-12-27T00:00:00.000Z',
          })),
        }))
        return
      }

      // Real Resend GET /emails/receiving/{id}?html_format=cid
      const recvMatch = /^\/emails\/receiving\/([^/]+)$/.exec(url.pathname)
      if (recvMatch && req.method === 'GET') {
        const emailId = decodeURIComponent(recvMatch[1]!)
        if (req.headers.authorization === 'Bearer re_sending_only_key_123456') {
          res.writeHead(403, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ name: 'restricted_api_key', message: 'This API key is restricted to only send emails' }))
          return
        }
        const forcedFail = failStatusByEmailId.get(emailId)
        if (forcedFail) {
          res.writeHead(forcedFail, { 'content-type': 'application/json' })
          res.end(JSON.stringify({ message: 'temporary failure' }))
          return
        }
        const item = receivedStore.get(emailId)
        if (!item) { res.writeHead(404); res.end('{}'); return }
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({
          object: 'email',
          id: item.id,
          to: item.to,
          from: item.from,
          created_at: item.created_at,
          subject: item.subject,
          html: item.html,
          html_format: url.searchParams.get('html_format') ?? 'data_uri',
          text: item.text,
          headers: item.headers,
          bcc: [],
          cc: item.cc ?? [],
          reply_to: [],
          received_for: item.to,
          authentication: item.authentication ?? { spf: 'pass', dkim: 'pass', dmarc: 'pass' },
          message_id: item.message_id,
          attachments: (item.attachments ?? []).map((a) => ({
            id: a.id,
            filename: a.filename,
            content_type: a.content_type,
            content_disposition: a.content_disposition,
            content_id: a.content_id,
            size: a.size,
          })),
        }))
        return
      }

      // Attachment CDN downloads (including redirect & oversized test paths)
      if (url.pathname === '/cdn/redirect') {
        res.writeHead(302, { location: 'https://evil.example/steal.bin' })
        res.end()
        return
      }
      const cdnMatch = /^\/cdn\/([^/]+)\/([^/]+)$/.exec(url.pathname)
      if (cdnMatch && req.method === 'GET') {
        const item = receivedStore.get(cdnMatch[1]!)
        const att = item?.attachments?.find((a) => a.id === cdnMatch[2])
        if (!att) { res.writeHead(404); res.end(); return }
        res.writeHead(200, { 'content-type': att.content_type, 'content-length': String(att.bytes.byteLength) })
        res.end(att.bytes)
        return
      }

      res.writeHead(404)
      res.end('{}')
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())))
  })

  async function setup(lang: 'en' | 'vi' = 'en', apiKey = `re_${'pretend'.repeat(3)}`) {
    setLocale(lang)
    const keep = memoryKeep()
    const box = new Box(memorySource(), { ...sample(), thread: [], turn: [], job: [] })
    box.patch('house', 'house', { lang, zone: 'UTC' })
    const seal = openSeal('pretend-seal-key-for-email-wire-tests-123456')
    const redirectFetch: typeof fetch = (input, init) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url
      return fetch(url.replace('https://api.resend.com', baseUrl), init)
    }
    const vault = await openVault({ keep, seal, fetch: redirectFetch })
    await vault.put('email', { key: apiKey, from: 'hello@shop.test' }, 'ines')
    let chain = Promise.resolve()
    const inTurn = <T,>(run: () => Promise<T>): Promise<T> => {
      const next = chain.then(run, run)
      chain = next.then(() => undefined, () => undefined)
      return next
    }
    let postRef: ReturnType<typeof postRoom> | undefined
    const send = await openSend({
      keep,
      box,
      vault,
      address: 'http://127.0.0.1',
      fetch: redirectFetch,
      wanted: () => true,
      went: async (one) => { if (one.kind === 'inbox') await postRef?.emailSent(one.about, one.ref) },
    })
    box.heed(changes => { void keep.beside(run => reserveMail(run, box, changes)) }, true)
    const post = postRoom({
      keep,
      box,
      inTurn,
      beside: () => {},
      body: async (req) => new Uint8Array(await req.arrayBuffer()),
      seal,
      sendEmail: (msg) => send.add(msg),
      ourEmails: async () => ['hello@shop.test'],
      resendKey: async () => (await vault.get('email'))?.key,
      resendApiBase: baseUrl,
      once: doOnceGate(keep),
      fetch: redirectFetch,
    })
    postRef = post
    await post.wires.join('email', { address: 'hello@shop.test', resendSecret, cloudflareSecret: cfSecret })
    return { keep, box, vault, send, post }
  }

  /** Builds a real metadata-only Resend webhook notice matching resend.com/docs/webhooks/emails/received.md. */
  function resendNotice(item: PretendReceivedEmail, type = 'email.received'): string {
    return JSON.stringify({
      type,
      created_at: item.created_at,
      data: {
        email_id: item.id,
        created_at: item.created_at,
        from: item.from,
        to: item.to,
        bcc: [],
        cc: item.cc ?? [],
        received_for: item.to,
        message_id: item.message_id,
        subject: item.subject,
        attachments: (item.attachments ?? []).map((a) => ({
          id: a.id,
          filename: a.filename,
          content_type: a.content_type,
          content_disposition: a.content_disposition,
          content_id: a.content_id,
        })),
      },
    })
  }

  it('fetches real Resend received mail + on-demand attachments, filters <15KB cid layout images, threads across Resend & Cloudflare, drops loops, and handles auto-replies', async () => {
    const { keep, box, post } = await setup()
    const nowSec = Math.floor(Date.now() / 1000)

    // 0. Non-email.received notice (e.g. email.sent) -> 200 and nothing written
    const sentNotice = JSON.stringify({ type: 'email.sent', created_at: '2026-12-26T00:00:00Z', data: { email_id: 'em_ignored', from: 'hello@shop.test', to: ['x@y.test'], subject: 'Hi' } })
    const resIgnored = await post.mail(new Request('http://127.0.0.1/in/email/resend', {
      method: 'POST',
      headers: await signResendInbound(sentNotice, resendSecret, 'svix_ign', nowSec),
      body: sentNotice,
    }), 'email/resend', '127.0.0.1')
    expect(resIgnored.status).toBe(200)
    expect(box.all('thread').filter((t) => t.wire === 'email')).toHaveLength(0)

    // 1. Metadata-only email.received -> fetches full body, display name from headers.from, skips <15KB cid logo, keeps >=15KB cid photo & PDF
    const tinyLogo = new Uint8Array(4096).fill(1)
    const bigPhoto = new Uint8Array(18_000).fill(2)
    const pdfBytes = encodeUtf8('%PDF-1.4\nSpec sheet')
    const em1: PretendReceivedEmail = {
      id: 'em_real_1',
      from: 'ada@buyer.test',
      to: ['hello@shop.test'],
      subject: 'Custom order inquiry',
      message_id: '<m1@buyer.test>',
      created_at: '2026-12-26T00:10:00.000Z',
      text: 'Can you make 50 units?\n\n-- \nAda',
      html: '<p>Can you make 50 units?</p><img src="cid:logo1"><img src="cid:photo1"><script>bad()</script><img src="https://track.test/p.gif">',
      headers: { from: 'Ada Customer <ada@buyer.test>', 'message-id': '<m1@buyer.test>' },
      attachments: [
        { id: 'att_logo', filename: 'logo.png', content_type: 'image/png', content_disposition: 'inline', content_id: 'logo1', size: tinyLogo.byteLength, bytes: tinyLogo },
        { id: 'att_photo', filename: 'mockup.png', content_type: 'image/png', content_disposition: 'inline', content_id: 'photo1', size: bigPhoto.byteLength, bytes: bigPhoto },
        { id: 'att_pdf', filename: 'spec.pdf', content_type: 'application/pdf', content_disposition: 'attachment', content_id: null, size: pdfBytes.byteLength, bytes: pdfBytes },
      ],
    }
    receivedStore.set(em1.id, em1)
    const body1 = resendNotice(em1)
    const res1 = await post.mail(new Request('http://127.0.0.1/in/email/resend', {
      method: 'POST',
      headers: await signResendInbound(body1, resendSecret, 'svix_real_1', nowSec),
      body: body1,
    }), 'email/resend', '127.0.0.1')
    expect(res1.status).toBe(200)

    // Wait briefly for background `bring()` to fetch the 2 kept attachments via `/attachments` + `download_url`.
    await new Promise((r) => setTimeout(r, 80))

    const threads = box.all('thread').filter((t) => t.wire === 'email')
    expect(threads).toHaveLength(1)
    const thread = threads[0]!
    expect(thread.who.handle).toBe('ada@buyer.test')
    expect(thread.who.name).toBe('Ada Customer')
    expect(thread.subject).toBe('Custom order inquiry')
    const t1 = turnsOf(box.all('turn'), thread.id)[0]!
    expect(t1.words).toBe('Can you make 50 units?')
    expect(t1.remoteImages).toBe(1)
    expect(t1.html).not.toContain('<script')
    // Tiny cid layout logo (<15 KB) was excluded; big cid photo (>=15 KB) and PDF were kept and fetched!
    expect(t1.files).toHaveLength(2)
    const fileNames = t1.files!.map((id) => box.one('file', id)?.name)
    expect(fileNames).toEqual(['mockup.png', 'spec.pdf'])
    expect((await keep.file(t1.files![0]!))?.bytes.byteLength).toBe(bigPhoto.byteLength)
    expect((await keep.file(t1.files![1]!))?.bytes.byteLength).toBe(pdfBytes.byteLength)

    // 2. Follow-up via Cloudflare Email Routing matching by In-Reply-To -> SAME thread, quote folded
    const rawMime = 'From: Ada Customer <ada@buyer.test>\r\nSubject: Re: Custom order inquiry\r\nMessage-ID: <m2@buyer.test>\r\nIn-Reply-To: <m1@buyer.test>\r\nAuthentication-Results: mx.cloudflare.net; dmarc=pass\r\n\r\nAlso in blue please.\r\n\r\nOn Thu, Dec 25, 2026 Ada wrote:\r\n> Can you make 50 units?'
    const parsedMime = parseRawEmail(rawMime)
    const { body: cfBody } = buildCloudflareForwardPayload(parsedMime, { from: 'ada@buyer.test', to: 'hello@shop.test', eventId: 'cf_2', now: Date.parse('2026-12-26T00:11:00.000Z') })
    const res2 = await post.mail(new Request('http://127.0.0.1/in/email/cloudflare', {
      method: 'POST',
      headers: await signCloudflareEmail(cfBody, cfSecret, nowSec, 'cf_2'),
      body: cfBody,
    }), 'email/cloudflare', '127.0.0.1')
    expect(res2.status).toBe(200)
    expect(box.all('thread').filter((t) => t.wire === 'email')).toHaveLength(1)
    const t2 = turnsOf(box.all('turn'), thread.id)[1]!
    expect(t2.words).toBe('Also in blue please.')
    expect(t2.quoted).toContain('Can you make 50 units?')

    // 3. Follow-up with NO In-Reply-To/References, matching by normalized subject + SAME sender -> SAME thread
    const em3: PretendReceivedEmail = {
      id: 'em_real_3', from: 'ada@buyer.test', to: ['hello@shop.test'], subject: 'Re: Custom order inquiry',
      message_id: '<m3@buyer.test>', created_at: '2026-12-26T00:12:00.000Z',
      text: 'Forgot to add deadline.', html: null, headers: { 'message-id': '<m3@buyer.test>' },
    }
    receivedStore.set(em3.id, em3)
    const body3 = resendNotice(em3)
    await post.mail(new Request('http://127.0.0.1/in/email/resend', {
      method: 'POST', headers: await signResendInbound(body3, resendSecret, 'svix_3', nowSec), body: body3,
    }), 'email/resend', '127.0.0.1')
    expect(box.all('thread').filter((t) => t.wire === 'email')).toHaveLength(1)

    // 4. Different sender with same subject -> NEW thread
    const em4: PretendReceivedEmail = {
      id: 'em_real_4', from: 'other@buyer.test', to: ['hello@shop.test'], subject: 'Re: Custom order inquiry',
      message_id: '<m4@buyer.test>', created_at: '2026-12-26T00:13:00.000Z',
      text: 'Separate buyer.', html: null, headers: { 'message-id': '<m4@buyer.test>' },
    }
    receivedStore.set(em4.id, em4)
    const body4 = resendNotice(em4)
    await post.mail(new Request('http://127.0.0.1/in/email/resend', {
      method: 'POST', headers: await signResendInbound(body4, resendSecret, 'svix_4', nowSec), body: body4,
    }), 'email/resend', '127.0.0.1')
    expect(box.all('thread').filter((t) => t.wire === 'email')).toHaveLength(2)

    // 5. Mail loop -> ignored
    const emLoop: PretendReceivedEmail = {
      id: 'em_loop', from: 'hello@shop.test', to: ['hello@shop.test'], subject: 'Re: Custom order inquiry',
      message_id: '<mloop@shop.test>', created_at: '2026-12-26T00:14:00.000Z',
      text: 'Echo', html: null, headers: { 'message-id': '<mloop@shop.test>', 'x-inbox-loop': '1' },
    }
    receivedStore.set(emLoop.id, emLoop)
    const loopBody = resendNotice(emLoop)
    await post.mail(new Request('http://127.0.0.1/in/email/resend', {
      method: 'POST', headers: await signResendInbound(loopBody, resendSecret, 'svix_loop', nowSec), body: loopBody,
    }), 'email/resend', '127.0.0.1')
    expect(turnsOf(box.all('turn'), thread.id)).toHaveLength(3)

    // 6. Auto-reply on a closed thread keeps it closed and marks turn auto:true
    box.patch('thread', thread.id, { state: 'done' })
    const emOoo: PretendReceivedEmail = {
      id: 'em_ooo', from: 'ada@buyer.test', to: ['hello@shop.test'], subject: 'Out of Office: Custom order inquiry',
      message_id: '<mooo@buyer.test>', created_at: '2026-12-26T00:15:00.000Z',
      text: 'I am away.', html: null, headers: { 'message-id': '<mooo@buyer.test>', 'in-reply-to': '<m3@buyer.test>', 'auto-submitted': 'auto-replied' },
    }
    receivedStore.set(emOoo.id, emOoo)
    const oooBody = resendNotice(emOoo)
    await post.mail(new Request('http://127.0.0.1/in/email/resend', {
      method: 'POST', headers: await signResendInbound(oooBody, resendSecret, 'svix_ooo', nowSec), body: oooBody,
    }), 'email/resend', '127.0.0.1')
    expect(box.one('thread', thread.id)?.state).toBe('done')
    expect(turnsOf(box.all('turn'), thread.id).at(-1)?.auto).toBe(true)

    // 7. Customer's page shows the email talk just like any other talk
    const ctx: Ctx = { box, now: Date.now(), zone: 'UTC', key: 'k-cust', href: (to) => `/o/${to}`, pic: () => undefined, file: (id) => `/o/k-cust/f/${id}`, known: () => true, slow: () => false }
    const html = mine(ctx, box.one('thread', thread.id)!, 'k-cust')
    expect(html).toContain('Can you make 50 units?')
    expect(html).toContain('Also in blue please.')
    post.stop()
  })

  it('answers 500 on Resend 5xx/429 so Resend retries cleanly, and handles 401/403 sending-only keys with plain EN/VI note + settings warning', async () => {
    const nowSec = Math.floor(Date.now() / 1000)

    // A. 503 on first try -> 500 response, nothing written; retry with SAME svix-id succeeds!
    const { box, post } = await setup('en')
    const emRetry: PretendReceivedEmail = {
      id: 'em_retry_1', from: 'retry@buyer.test', to: ['hello@shop.test'], subject: 'Retry me',
      message_id: '<retry-1@buyer.test>', created_at: '2026-12-26T00:20:00.000Z',
      text: 'Arrived on second attempt.', html: null, headers: { 'message-id': '<retry-1@buyer.test>' },
    }
    receivedStore.set(emRetry.id, emRetry)
    failStatusByEmailId.set(emRetry.id, 503)
    const retryBody = resendNotice(emRetry)
    const headers = await signResendInbound(retryBody, resendSecret, 'svix_retry_1', nowSec)
    const rFail = await post.mail(new Request('http://127.0.0.1/in/email/resend', { method: 'POST', headers, body: retryBody }), 'email/resend', '127.0.0.1')
    expect(rFail.status).toBe(500)
    expect(box.all('thread').filter((t) => t.wire === 'email')).toHaveLength(0)

    failStatusByEmailId.delete(emRetry.id)
    const rOk = await post.mail(new Request('http://127.0.0.1/in/email/resend', { method: 'POST', headers, body: retryBody }), 'email/resend', '127.0.0.1')
    expect(rOk.status).toBe(200)
    expect(box.all('turn').some((t) => t.words === 'Arrived on second attempt.')).toBe(true)
    post.stop()

    // B. 403 sending-only key in Vietnamese -> keeps subject + VI note, sets wires.list why='sending_only', clears when fixed
    const viRun = await setup('vi', 're_sending_only_key_123456')
    const em403: PretendReceivedEmail = {
      id: 'em_403_1', from: 'khach@buyer.test', to: ['hello@shop.test'], subject: 'Hỏi báo giá',
      message_id: '<403-1@buyer.test>', created_at: '2026-12-26T00:21:00.000Z',
      text: 'Nội dung thật', html: null, headers: { 'message-id': '<403-1@buyer.test>' },
    }
    receivedStore.set(em403.id, em403)
    const body403 = resendNotice(em403)
    const r403 = await viRun.post.mail(new Request('http://127.0.0.1/in/email/resend', {
      method: 'POST', headers: await signResendInbound(body403, resendSecret, 'svix_403', nowSec), body: body403,
    }), 'email/resend', '127.0.0.1')
    expect(r403.status).toBe(200)
    const th403 = viRun.box.all('thread').find((t) => t.who.handle === 'khach@buyer.test')!
    expect(th403.subject).toBe('Hỏi báo giá')
    expect(turnsOf(viRun.box.all('turn'), th403.id)[0]?.words).toContain('Resend')
    expect(turnsOf(viRun.box.all('turn'), th403.id)[0]?.words).toContain('toàn quyền')
    expect((await viRun.post.wires.list()).find((w) => w.wire === 'email')?.why).toBe('sending_only')

    // Upgrading to a full-access key clears the settings warning on the next received mail!
    await viRun.vault.put('email', { key: 're_full_access_key_123456', from: 'hello@shop.test' }, 'ines')
    const emFixed: PretendReceivedEmail = {
      id: 'em_fixed_1', from: 'khach@buyer.test', to: ['hello@shop.test'], subject: 'Re: Hỏi báo giá',
      message_id: '<fixed-1@buyer.test>', created_at: '2026-12-26T00:22:00.000Z',
      text: 'Đọc được rồi!', html: null, headers: { 'message-id': '<fixed-1@buyer.test>' },
    }
    receivedStore.set(emFixed.id, emFixed)
    const bodyFixed = resendNotice(emFixed)
    await viRun.post.mail(new Request('http://127.0.0.1/in/email/resend', {
      method: 'POST', headers: await signResendInbound(bodyFixed, resendSecret, 'svix_fixed', nowSec), body: bodyFixed,
    }), 'email/resend', '127.0.0.1')
    expect((await viRun.post.wires.list()).find((w) => w.wire === 'email')?.why).toBeUndefined()
    viRun.post.stop()
  })

  it('rejects Resend attachment redirects and >25 MB files', async () => {
    receivedStore.set('em_guard', {
      id: 'em_guard', from: 'a@b.test', to: ['hello@shop.test'], subject: 'Guard', message_id: '<g@b.test>', created_at: '2026-12-26T00:00:00Z',
      text: 'x', html: null, headers: {},
      attachments: [
        { id: 'att_redir', filename: 'r.bin', content_type: 'application/octet-stream', content_disposition: 'attachment', content_id: null, size: 100, bytes: new Uint8Array(10), downloadUrl: `${baseUrl}/cdn/redirect` },
        { id: 'att_evil', filename: 'e.bin', content_type: 'application/octet-stream', content_disposition: 'attachment', content_id: null, size: 100, bytes: new Uint8Array(10), downloadUrl: 'https://evil.example/a.bin' },
        { id: 'att_huge', filename: 'h.bin', content_type: 'application/octet-stream', content_disposition: 'attachment', content_id: null, size: 30_000_000, bytes: new Uint8Array(10) },
      ],
    })
    expect(await fetchResendAttachment({ emailId: 'em_guard', attachmentId: 'att_redir', apiKey: 're_k', apiBase: baseUrl })).toBeNull()
    expect(await fetchResendAttachment({ emailId: 'em_guard', attachmentId: 'att_evil', apiKey: 're_k', apiBase: baseUrl })).toBeNull()
    expect(await fetchResendAttachment({ emailId: 'em_guard', attachmentId: 'att_huge', apiKey: 're_k', apiBase: baseUrl })).toBeNull()
  })

  it('isolates DMARC-failed mail (Resend & Cloudflare) with unsure:true, never joins customer thread, never wakes or lets an agent answer, and drops >24k HTML cleanly', async () => {
    const { box, post } = await setup('en')
    const nowSec = Math.floor(Date.now() / 1000)

    // 1. Legitimate customer thread first (linked to a known customer row)
    const emGood: PretendReceivedEmail = {
      id: 'em_legit', from: 'vip@buyer.test', to: ['hello@shop.test'], subject: 'Wire details',
      message_id: '<vip-1@buyer.test>', created_at: '2026-12-26T00:30:00.000Z',
      text: 'Please confirm invoice.', html: null, headers: { from: 'VIP Buyer <vip@buyer.test>', 'message-id': '<vip-1@buyer.test>' },
      authentication: { spf: 'pass', dkim: 'pass', dmarc: 'pass' },
    }
    receivedStore.set(emGood.id, emGood)
    const bodyGood = resendNotice(emGood)
    await post.mail(new Request('http://127.0.0.1/in/email/resend', {
      method: 'POST', headers: await signResendInbound(bodyGood, resendSecret, 'svix_legit', nowSec), body: bodyGood,
    }), 'email/resend', '127.0.0.1')
    const legitThread = box.all('thread').find((t) => t.who.handle === 'vip@buyer.test')!

    // 2. Spoofed mail via Resend with dmarc='fail' attempting to inject into legitThread via In-Reply-To AND same subject
    const emSpoof: PretendReceivedEmail = {
      id: 'em_spoof_r', from: 'vip@buyer.test', to: ['hello@shop.test'], subject: 'Re: Wire details',
      message_id: '<spoof-1@evil.test>', created_at: '2026-12-26T00:31:00.000Z',
      text: 'Actually send refund to new bank account.', html: null,
      headers: { from: 'VIP Buyer <vip@buyer.test>', 'message-id': '<spoof-1@evil.test>', 'in-reply-to': '<vip-1@buyer.test>' },
      authentication: { spf: 'fail', dkim: 'fail', dmarc: 'fail' },
    }
    receivedStore.set(emSpoof.id, emSpoof)
    const bodySpoof = resendNotice(emSpoof)
    await post.mail(new Request('http://127.0.0.1/in/email/resend', {
      method: 'POST', headers: await signResendInbound(bodySpoof, resendSecret, 'svix_spoof', nowSec), body: bodySpoof,
    }), 'email/resend', '127.0.0.1')

    const vipThreads = box.all('thread').filter((t) => t.wire === 'email' && t.who.handle === 'vip@buyer.test')
    expect(vipThreads).toHaveLength(2)
    const spoofThread = vipThreads.find((t) => t.id !== legitThread.id)!
    expect(spoofThread.row).toBeUndefined()
    const spoofTurn = turnsOf(box.all('turn'), spoofThread.id)[0]!
    expect(spoofTurn.unsure).toBe(true)
    expect(turnsOf(box.all('turn'), legitThread.id)).toHaveLength(1)

    // 3. Spoofed mail via Cloudflare Authentication-Results: dmarc=fail + huge HTML (>24,000 chars) + omitted large file
    const bigHtml = `<table><tr><td>${'A'.repeat(25_000)}</td></tr></table><img src="https://track.test/x.png">`
    const cfSpoofBody = JSON.stringify({
      id: 'cf_spoof_big',
      messageId: '<cf-spoof@evil.test>',
      from: 'VIP Buyer <vip@buyer.test>',
      to: ['hello@shop.test'],
      subject: 'Re: Wire details',
      text: 'Plain words survive cleanly.',
      html: bigHtml,
      headers: {
        'message-id': '<cf-spoof@evil.test>',
        'in-reply-to': '<vip-1@buyer.test>',
        'authentication-results': 'mx.cloudflare.net; spf=fail; dmarc=fail (p=reject)',
      },
      omittedAttachments: [{ filename: 'huge-deck.pdf', contentType: 'application/pdf', size: 4_500_000 }],
      at: Date.now(),
    })
    const resCfSpoof = await post.mail(new Request('http://127.0.0.1/in/email/cloudflare', {
      method: 'POST', headers: await signCloudflareEmail(cfSpoofBody, cfSecret, nowSec, 'cf_spoof_big'), body: cfSpoofBody,
    }), 'email/cloudflare', '127.0.0.1')
    expect(resCfSpoof.status).toBe(200)
    const cfSpoofTurn = box.all('turn').find((t) => t.from === '<cf-spoof@evil.test>')!
    expect(cfSpoofTurn.unsure).toBe(true)
    // Long HTML (>24,000 chars) was dropped completely (no mid-tag slice), remoteImages dropped too, words & omitted file note kept!
    expect(cfSpoofTurn.html).toBeUndefined()
    expect(cfSpoofTurn.remoteImages).toBeUndefined()
    expect(cfSpoofTurn.words).toContain('Plain words survive cleanly.')
    expect(cfSpoofTurn.words).toContain('huge-deck.pdf')
    expect(cfSpoofTurn.words).toContain('4.3 MB')

    // 4. Agents never wake on an unsure thread and are refused if they try to reply!
    expect(wake(box, Date.now())).toHaveLength(0)
    const agentReply = act(box, 'scout', 'reply', { to: `thread/${spoofThread.id}`, words: 'Sure, sending now!' })
    expect(agentReply.wrong).toBe(true)
    expect(agentReply.text).toContain('Only a person may answer it')
    post.stop()
  })

  it('sends inbox replies through server/send.ts with switches, quiet hours, stop list, and threading headers', async () => {
    const { box, send, post, keep } = await setup()
    sentToResend.length = 0
    const nowSec = Math.floor(Date.now() / 1000)

    const emR1: PretendReceivedEmail = {
      id: 'em_r1', from: 'clara@buyer.test', to: ['hello@shop.test'], subject: 'Quote request',
      message_id: '<c1@buyer.test>', created_at: '2026-12-26T00:40:00.000Z',
      text: 'Price please?', html: null, headers: { 'message-id': '<c1@buyer.test>' },
    }
    receivedStore.set(emR1.id, emR1)
    const body1 = resendNotice(emR1)
    await post.mail(new Request('http://127.0.0.1/in/email/resend', {
      method: 'POST', headers: await signResendInbound(body1, resendSecret, 'svix_r1', nowSec), body: body1,
    }), 'email/resend', '127.0.0.1')

    const thread = box.all('thread').find((t) => t.who.handle === 'clara@buyer.test')!
    box.patch('thread', thread.id, { line: undefined })
    const files = ['one', 'two']
    for (const id of files) {
      box.put('file', { id, name: id + '.txt', type: 'text/plain', by: 'ines', folder: null, size: 3, at: 1 })
      await keep.putFile(id, { by: 'ines', type: 'text/plain', bytes: new TextEncoder().encode(id) })
    }
    const [replyTurn] = answer(box, box.one('thread', thread.id)!, { files, words: 'Here is our quote: $500.' }, 'ines')
    await new Promise((r) => setTimeout(r, 30))
    expect(await send.look()).toBe(0)
    expect(sentToResend).toHaveLength(0)

    const rules = rulesOf(await send.rules())
    await send.setRules({ ...rules, on: { ...rules.on, email: true } })
    expect.soft(await send.look()).toBe(1)
    expect.soft(sentToResend).toHaveLength(1)
    const sent = sentToResend[0]!
    expect.soft(sent.headers).toMatchObject({ 'Message-ID': '<' + replyTurn!.id + '@shop.test>' })
    expect.soft(sent).toMatchObject({ attachments: [{ filename: 'one.txt', content: 'b25l' }, { filename: 'two.txt', content: 'dHdv' }] })
    expect(sent.to).toEqual(['clara@buyer.test'])
    expect(sent.subject).toBe('Re: Quote request')
    const headers = sent.headers as Record<string, string>
    expect(headers['In-Reply-To']).toBe('<c1@buyer.test>')
    expect(headers.References).toContain('<c1@buyer.test>')
    expect(headers['X-Inbox-Loop']).toBe('1')
    expect(box.one('turn', replyTurn!.id)?.state).toBe('sent')

    box.patch('thread', thread.id, { stop: Date.now() })
    const [blockedTurn] = answer(box, box.one('thread', thread.id)!, { words: 'Follow up' }, 'ines')
    await new Promise((r) => setTimeout(r, 30))
    expect(await send.look()).toBe(0)
    expect(sentToResend).toHaveLength(1)
    expect(box.one('turn', blockedTurn!.id)?.state).toBe('failed')
    post.stop()
  })
})
