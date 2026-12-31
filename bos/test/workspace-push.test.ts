// Words to a sleeping phone. What is sealed for one is opened here the way the phone's browser does it, by the steps of RFC 8291.
import { createDecipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto'
import { expect, it } from 'vitest'
import { makeKeys, pass, readLine, seal } from '../workspace/src/server/push.ts'

const back = (words: string) => new Uint8Array(Buffer.from(words, 'base64url'))
const phone = () => { const pair = createECDH('prime256v1'), auth = randomBytes(16); pair.generateKeys(); return { pair, auth, line: { p256dh: pair.getPublicKey('base64url'), auth: auth.toString('base64url') } } }
function open(sealed: Uint8Array, { pair, auth }: ReturnType<typeof phone>) {
  const all = Buffer.from(sealed), salt = all.subarray(0, 16), from = all.subarray(21, 21 + all[20]!), body = all.subarray(21 + all[20]!), part = (key: Buffer, by: Buffer, info: string | Buffer, long: number) => Buffer.from(hkdfSync('sha256', key, by, info, long))
  const mid = part(pair.computeSecret(from), auth, Buffer.concat([Buffer.from('WebPush: info\0'), pair.getPublicKey(), from]), 32)
  const lock = createDecipheriv('aes-128-gcm', part(mid, salt, 'Content-Encoding: aes128gcm\0', 16), part(mid, salt, 'Content-Encoding: nonce\0', 12)); lock.setAuthTag(body.subarray(-16))
  const plain = Buffer.concat([lock.update(body.subarray(0, -16)), lock.final()])
  return { words: plain.subarray(0, -1).toString(), end: plain.at(-1), record: all.readUInt32BE(16) }
}
const ONE = phone(), UA = ONE.line

it('seals words that only that phone can open', async () => {
  const words = 'Hana: Xin nghỉ, thứ Sáu', sealed = await seal(words, UA)
  expect(open(sealed, ONE)).toMatchObject({ words, end: 2 }); expect(open(sealed, ONE).record).toBeGreaterThan(sealed.length - 86)
  expect(() => open(sealed, phone())).toThrow(); expect(Buffer.from(sealed).equals(Buffer.from(await seal(words, UA)))).toBe(false)
})
it('signs who sends it, so that the phone\'s maker can check it', async () => {
  const keys = await makeKeys(), said = await pass('https://web.push.apple.com/abc', keys, 'https://quay.example', 1_800_000_000_000), [head, body, sign] = said.split('.')
  expect(back(keys.pub)).toHaveLength(65); expect(JSON.parse(Buffer.from(body!, 'base64url').toString())).toEqual({ aud: 'https://web.push.apple.com', exp: 1_800_043_200, sub: 'https://quay.example' })
  const check = await crypto.subtle.importKey('raw', back(keys.pub), { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'])
  expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, check, back(sign!), new TextEncoder().encode(`${head}.${body}`))).toBe(true)
})
it('posts to the phone makers\' own houses and nowhere else', () => {
  const line = (endpoint: string, keys: object = UA) => readLine({ endpoint, keys })
  for (const fine of ['https://fcm.googleapis.com/fcm/send/x', 'https://jmt17.google.com/fcm/send/x', 'https://web.push.apple.com/x', 'https://updates.push.services.mozilla.com/wpush/v2/x', 'https://wns2-par02p.notify.windows.com/w/?token=x']) expect(line(fine)?.endpoint).toBe(fine)
  for (const bad of ['http://fcm.googleapis.com/x', 'https://localhost/x', 'https://accounts.google.com/x', 'https://jmt17.google.com.evil.example/x', 'https://169.254.169.254/latest', 'https://fcm.googleapis.com:8443/x', 'https://fcm.googleapis.com.evil.example/x', 'https://evilpush.apple.com.example/x', 'https://notpush.apple.com@evil.example/x', 'file:///etc/passwd', 'nothing']) expect(line(bad)).toBeNull()
  expect(line('https://fcm.googleapis.com/x', { p256dh: 'short', auth: UA.auth })).toBeNull(); expect(readLine(null)).toBeNull(); expect(readLine({ endpoint: 4 })).toBeNull()
})
