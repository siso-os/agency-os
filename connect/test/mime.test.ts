// origin: siso build. Tests for the Cloudflare Email Routing MIME reader and worker:
// Gmail nested multipart + quote + inline picture, Outlook windows-1258 & iso-8859-1 + unknown charset fallback,
// Apple Mail PDF + folded headers + RFC 2231 filename, Vietnamese RFC 2047 subject/name, bounce, calendar invite,
// forwarded message/rfc822, >3 MB size budget with omitted file names/sizes, and throw on non-200.
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { encodeUtf8, toBase64, verifyCloudflareEmail } from '../src/index.ts'
import worker, { buildCloudflareForwardPayload, parseRawEmail } from '../workers/cloudflare-email-worker.ts'
import { decodeRfc2047, parseMimeEmail } from '../workers/mime.ts'

function concatBytes(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const total = parts.reduce((n, p) => n + p.byteLength, 0)
  const out = new Uint8Array(new ArrayBuffer(total))
  let offset = 0
  for (const p of parts) {
    out.set(p, offset)
    offset += p.byteLength
  }
  return out
}

const ascii = (s: string): Uint8Array<ArrayBuffer> => {
  const out = new Uint8Array(new ArrayBuffer(s.length))
  for (let i = 0; i < s.length; i += 1) out[i] = s.charCodeAt(i) & 0xff
  return out
}

describe('Cloudflare Email Worker MIME reader', () => {
  it('reads a Gmail nested multipart/mixed -> multipart/alternative reply with quoted-printable and inline picture', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4])
    const raw = [
      'From: "Minh Tran" <minh@buyer.test>',
      'To: hello@shop.test',
      'Subject: Re: Studio booking',
      'Message-ID: <gmail-1@example.com>',
      'In-Reply-To: <orig-1@shop.test>',
      'Authentication-Results: mx.cloudflare.net; spf=pass; dkim=pass; dmarc=pass',
      'MIME-Version: 1.0',
      'Content-Type: multipart/mixed; boundary="mix_001"',
      '',
      '--mix_001',
      'Content-Type: multipart/related; boundary="rel_002"',
      '',
      '--rel_002',
      'Content-Type: multipart/alternative; boundary="alt_003"',
      '',
      '--alt_003',
      'Content-Type: text/plain; charset="UTF-8"',
      'Content-Transfer-Encoding: quoted-printable',
      '',
      'Xin ch=C3=A0o! Can we move to 3pm?=',
      ' Thanks.',
      '',
      'On Thu, Dec 25, 2026 at 10:00 AM Shop wrote:',
      '> See you at 2pm.',
      '--alt_003',
      'Content-Type: text/html; charset="UTF-8"',
      'Content-Transfer-Encoding: quoted-printable',
      '',
      '<p>Xin ch=C3=A0o! Can we move to 3pm?</p><img src=3D"cid:sig-logo"><div class=3D"gmail_quote">See you at 2pm.</div>',
      '--alt_003--',
      '--rel_002',
      'Content-Type: image/png; name="logo.png"',
      'Content-Transfer-Encoding: base64',
      'Content-Disposition: inline; filename="logo.png"',
      'Content-ID: <sig-logo>',
      '',
      toBase64(png),
      '--rel_002--',
      '--mix_001--',
    ].join('\r\n')

    const parsed = parseMimeEmail(raw)
    expect(parsed.headers['message-id']).toBe('<gmail-1@example.com>')
    expect(parsed.text).toContain('Xin chào! Can we move to 3pm? Thanks.')
    expect(parsed.text).toContain('> See you at 2pm.')
    expect(parsed.html).toContain('Xin chào!')
    expect(parsed.html).toContain('cid:sig-logo')
    expect(parsed.attachments).toHaveLength(1)
    expect(parsed.attachments[0]).toMatchObject({
      filename: 'logo.png',
      contentType: 'image/png',
      contentDisposition: 'inline',
      contentId: 'sig-logo',
      size: png.byteLength,
    })
    expect([...parsed.attachments[0]!.bytes]).toEqual([...png])
  })

  it('decodes Outlook windows-1258, iso-8859-1, and falls back cleanly on unknown charsets', () => {
    // ISO-8859-1: "Café résumé" -> 0xE9 = é
    const latinBody = new Uint8Array([0x43, 0x61, 0x66, 0xe9, 0x20, 0x72, 0xe9, 0x73, 0x75, 0x6d, 0xe9])
    const isoRaw = concatBytes(
      ascii('From: Claire <claire@outlook.test>\r\nSubject: Menu\r\nContent-Type: text/plain; charset=iso-8859-1\r\nContent-Transfer-Encoding: 8bit\r\n\r\n'),
      latinBody,
    )
    expect(parseMimeEmail(isoRaw).text).toBe('Café résumé')

    // Windows-1258: 0xD0 = Đ, 0xF0 = đ, 0x6F + 0xEC (combining acute) = ó
    const win1258Body = new Uint8Array([0xd0, 0x61, 0x6e, 0x67, 0x20, 0x63, 0x6f, 0xec, 0x20, 0xf0, 0x6f, 0x6e])
    const winRaw = concatBytes(
      ascii('From: Lan <lan@outlook.test>\r\nSubject: Order\r\nContent-Type: text/plain; charset=windows-1258\r\nContent-Transfer-Encoding: 8bit\r\n\r\n'),
      win1258Body,
    )
    const decoded1258 = parseMimeEmail(winRaw).text.normalize('NFC')
    expect(decoded1258).toBe('Đang có đon')

    // Unknown charset falls back to utf-8 without throwing
    const unknownRaw = 'From: a@b.test\r\nContent-Type: text/plain; charset=x-mystery-999\r\n\r\nStill readable'
    expect(parseMimeEmail(unknownRaw).text).toBe('Still readable')
  })

  it('reads Apple Mail with folded headers, base64 PDF attachment, RFC 2231 filename, and Vietnamese RFC 2047 subject/name', () => {
    const subjWord1 = toBase64(encodeUtf8('Báo giá đơn hàng '))
    const subjWord2 = toBase64(encodeUtf8('tháng 12'))
    const nameWord = toBase64(encodeUtf8('Nguyễn Thu Hà'))
    const pdfBytes = ascii('%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF\n')

    const raw = [
      `From: =?UTF-8?B?${nameWord}?= <ha@apple.test>`,
      'To: hello@shop.test',
      `Subject: =?UTF-8?B?${subjWord1}?=`,
      ` =?UTF-8?B?${subjWord2}?=`,
      'Message-ID: <apple-pdf-1@icloud.test>',
      'Content-Type: multipart/mixed; boundary="Apple-Mail=_12345"',
      '',
      '--Apple-Mail=_12345',
      'Content-Type: text/plain; charset=utf-8',
      'Content-Transfer-Encoding: base64',
      '',
      toBase64(encodeUtf8('Gửi bạn bản thiết kế đính kèm.')),
      '--Apple-Mail=_12345',
      'Content-Type: application/pdf',
      'Content-Disposition: attachment; filename*=UTF-8\'\'Bao%20gia%202026.pdf',
      'Content-Transfer-Encoding: base64',
      '',
      toBase64(pdfBytes),
      '--Apple-Mail=_12345--',
    ].join('\r\n')

    const parsed = parseRawEmail(raw)
    expect(parsed.headers.subject).toBe('Báo giá đơn hàng tháng 12')
    expect(parsed.headers.from).toBe('Nguyễn Thu Hà <ha@apple.test>')
    expect(parsed.text).toBe('Gửi bạn bản thiết kế đính kèm.')
    expect(parsed.attachments).toHaveLength(1)
    expect(parsed.attachments[0]?.filename).toBe('Bao gia 2026.pdf')
    expect(parsed.attachments[0]?.contentType).toBe('application/pdf')
    expect(new TextDecoder().decode(parsed.attachments[0]!.bytes)).toContain('%PDF-1.4')

    // RFC 2047 Q-encoding with underscores -> spaces
    expect(decodeRfc2047('=?UTF-8?Q?Xin_ch=C3=A0o?=')).toBe('Xin chào')
  })

  it('reads a delivery bounce, a calendar invitation, and a forwarded message/rfc822', () => {
    // 1. Bounce (multipart/report)
    const bounceRaw = [
      'Return-Path: <>',
      'From: Mail Delivery Subsystem <mailer-daemon@mx.test>',
      'Subject: Delivery Status Notification (Failure)',
      'Content-Type: multipart/report; report-type=delivery-status; boundary="b_1"',
      '',
      '--b_1',
      'Content-Type: text/plain; charset=utf-8',
      '',
      'Address not found: nobody@gone.test',
      '--b_1',
      'Content-Type: message/delivery-status',
      '',
      'Action: failed\r\nStatus: 5.1.1',
      '--b_1--',
    ].join('\r\n')
    const bounce = parseMimeEmail(bounceRaw)
    expect(bounce.headers['return-path']).toBe('<>')
    expect(bounce.text).toContain('Address not found')

    // 2. Calendar invitation (.ics)
    const ics = 'BEGIN:VCALENDAR\r\nMETHOD:REQUEST\r\nBEGIN:VEVENT\r\nSUMMARY:Walkthrough\r\nEND:VEVENT\r\nEND:VCALENDAR'
    const calRaw = [
      'From: Sam <sam@cal.test>',
      'Subject: Invitation: Walkthrough',
      'Content-Type: multipart/mixed; boundary="cal_1"',
      '',
      '--cal_1',
      'Content-Type: text/plain; charset=utf-8',
      '',
      'Please accept the calendar invite.',
      '--cal_1',
      'Content-Type: text/calendar; charset=utf-8; method=REQUEST; name="invite.ics"',
      'Content-Transfer-Encoding: base64',
      '',
      toBase64(encodeUtf8(ics)),
      '--cal_1--',
    ].join('\r\n')
    const cal = parseMimeEmail(calRaw)
    expect(cal.text).toBe('Please accept the calendar invite.')
    expect(cal.attachments).toHaveLength(1)
    expect(cal.attachments[0]?.contentType).toBe('text/calendar')
    expect(cal.attachments[0]?.filename).toBe('invite.ics')
    expect(new TextDecoder().decode(cal.attachments[0]!.bytes)).toContain('SUMMARY:Walkthrough')

    // 3. Forwarded message/rfc822
    const inner = [
      'From: Supplier <sup@vendor.test>',
      'To: buyer@client.test',
      'Subject: Original quote',
      'Content-Type: text/plain; charset=utf-8',
      '',
      'Unit price is $12.',
    ].join('\r\n')
    const fwdRaw = [
      'From: Buyer <buyer@client.test>',
      'Subject: Fwd: Original quote',
      'Content-Type: multipart/mixed; boundary="fwd_1"',
      '',
      '--fwd_1',
      'Content-Type: text/plain; charset=utf-8',
      '',
      'Can you match this quote?',
      '--fwd_1',
      'Content-Type: message/rfc822',
      '',
      inner,
      '--fwd_1--',
    ].join('\r\n')
    const fwd = parseMimeEmail(fwdRaw)
    expect(fwd.text).toContain('Can you match this quote?')
    expect(fwd.text).toContain('Original quote')
    expect(fwd.text).toContain('Unit price is $12.')
  })

  it('keeps words and lists omitted file names + sizes when attachments exceed the 3 MB door cap', () => {
    const small = new Uint8Array(new ArrayBuffer(64))
    const huge = new Uint8Array(new ArrayBuffer(2_500_000))
    const parsed = {
      headers: { from: 'Ada <ada@buyer.test>', subject: 'Large video', 'message-id': '<big-1@buyer.test>' },
      text: 'Here are the files.',
      attachments: [
        { filename: 'notes.txt', contentType: 'text/plain', bytes: small, size: small.byteLength },
        { filename: 'walkthrough.mov', contentType: 'video/quicktime', bytes: huge, size: huge.byteLength },
      ],
    }
    const { body } = buildCloudflareForwardPayload(parsed, { from: 'ada@buyer.test', to: 'hello@shop.test' }, 200_000)
    expect(new TextEncoder().encode(body).byteLength).toBeLessThanOrEqual(200_000)
    const json = JSON.parse(body) as { text: string; attachments?: { filename: string }[]; omittedAttachments?: { filename: string; size: number }[] }
    expect(json.text).toBe('Here are the files.')
    expect(json.attachments?.map((a) => a.filename)).toEqual(['notes.txt'])
    expect(json.omittedAttachments).toEqual([{ filename: 'walkthrough.mov', contentType: 'video/quicktime', size: 2_500_000 }])
  })
})

describe('Cloudflare Email Worker HTTP delivery', () => {
  let server: Server
  let baseUrl: string
  let nextStatus = 200
  const secret = ['cf', 'worker', 'test', '1234567890'].join('_')
  let verifiedOk = false

  beforeAll(async () => {
    server = createServer(async (req, res) => {
      const chunks: Buffer[] = []
      for await (const chunk of req) chunks.push(Buffer.from(chunk))
      const raw = new Uint8Array(Buffer.concat(chunks))
      const headers = new Headers()
      for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
      const check = await verifyCloudflareEmail(new Request(`${baseUrl}/in/email/cloudflare`, { method: 'POST', headers }), raw, secret)
      verifiedOk = check.ok
      res.writeHead(nextStatus, { 'content-type': 'text/plain' })
      res.end(nextStatus === 200 ? 'ok' : 'fail')
    })
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
    baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  })

  afterAll(async () => {
    await new Promise<void>((resolve, reject) => server.close((e) => (e ? reject(e) : resolve())))
  })

  it('signs and delivers on 200, and throws on non-200 so the sending server retries', async () => {
    const raw = encodeUtf8('From: Ada <ada@buyer.test>\r\nSubject: Hi\r\nMessage-ID: <w1@buyer.test>\r\n\r\nHello!')
    const makeMessage = () => ({
      from: 'ada@buyer.test',
      to: 'hello@shop.test',
      headers: new Headers({ 'authentication-results': 'mx.cloudflare.net; dmarc=pass' }),
      raw: new ReadableStream<Uint8Array>({ start(c) { c.enqueue(raw); c.close() } }),
      rawSize: raw.byteLength,
    })

    nextStatus = 200
    await worker.email(makeMessage(), { INBOUND_URL: `${baseUrl}/in/email/cloudflare`, INBOUND_SECRET: secret })
    expect(verifiedOk).toBe(true)

    nextStatus = 500
    await expect(
      worker.email(makeMessage(), { INBOUND_URL: `${baseUrl}/in/email/cloudflare`, INBOUND_SECRET: secret }),
    ).rejects.toThrow(/500/)

    nextStatus = 202
    await expect(
      worker.email(makeMessage(), { INBOUND_URL: `${baseUrl}/in/email/cloudflare`, INBOUND_SECRET: secret }),
    ).rejects.toThrow(/202/)
  })
})
