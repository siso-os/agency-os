// @vitest-environment node
// Nothing secret in what is kept of a fault: secrets are planted wherever an error can come from, and looked for in all that was written down.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { saysNot, typeFor, whyNot } from '../workspace/src/outside/take.ts'
import { openJobs } from '../workspace/src/server/jobs.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { mind } from '../workspace/src/server/mind.ts'
import { hide, safely } from '../workspace/src/server/say.ts'
import { noticed } from '../workspace/src/snags/snags.ts'
import { clean, GONE } from '../workspace/src/watch/clean.ts'
import { folder, open, shutAll } from './workspace-ways-kit.ts'

afterEach(shutAll)
// Put together here, so that no line of this file looks like a key to whoever searches for them.
const j = (...parts: string[]) => parts.join(''), MADE = 'Qx7Lm2Vt9Rb4Kc8Wd3Zp'
const PLANTED: [what: string, line: string, secret: string][] = [
  ['a key', `401 from the bank with ${j('sk', '_live_', MADE)}`, MADE], ['a key by name', `api_key=${j('ab', 'cd12')}`, 'abcd12'], ['a key in a header', `x-api-key: ${j('zz', '9981')}`, 'zz9981'],
  ['a password', 'login failed, password: "three warm loaves"', 'three warm'], ['a password in JSON', '{"user":"bob","password":"o\\"pen 12"}', 'pen 12'], ['a password in Vietnamese', 'mật khẩu là conmeo77', 'conmeo77'],
  ['a password in an address', 'could not open postgres://shop:l0afs@db.example/shop', 'l0afs'], ['a token', `Authorization: Bearer ${MADE}`, MADE], ['a token in an address', `GET https://api.example/v1/me?token=${MADE}&a=1 gave 500`, MADE],
  ['a ticket', `bad ${j('ey', 'JhbGciOi', 'JIUzI1')}.eyJzdWIiOiIxIn0.c2lnbmF0dXJl`, 'eyJzdWIi'], ['a cookie', 'Cookie: way=abc123; other=x', 'abc123'], ['a cookie that is set', 'Set-Cookie: way=abc123; Path=/', 'abc123'],
  ['the token of a bot', `https://api.telegram.org/bot${j('123456789', ':', 'AAF', MADE, 'abcdefgh')}/send`, MADE], ['a link that opens a door', `https://shop.example/#/door/${MADE}`, MADE], ['the address of what reports', `/in/beat/${MADE}`, MADE],
  ['a card', 'refused 4242 4242 4242 4242 at the till', '4242 4242'], ['a card without gaps', 'refused 5555555555554444', '55555555'], ['an account', 'account number 12345678 is closed', '12345678'], ['an account in Vietnamese', 'số tài khoản 0071000123456', '0071000123456'], ['an IBAN', 'to GB82 WEST 1234 5698 7654 32 today', '5698'],
  ['a private key', `${j('-----BEGIN ', 'PRIVATE KEY-----')}\nMIIEvQ\nabc\n${j('-----END ', 'PRIVATE KEY-----')}`, 'MIIEvQ'],
]
describe('the one function', () => {
  it.each(PLANTED)('takes out %s', (_, line, secret) => { const said = clean(line); expect(said).not.toContain(secret); expect(said).not.toBe(line); expect(said.length).toBeGreaterThan(2) })
  it('leaves what says where it went wrong', () => { for (const line of ['TypeError: Cannot read properties of undefined (reading \'id\')', 'at save (https://a.test/assets/tables-h7Kq2mXa.js:12:900)', 'SW-1002 of 2026-12-01 09:30, 1,240.50 USD', 'ENOENT: no such file, open \'/srv/shop/copies/os-2026-12-01.db\'', 'Order 1000234 was not found', 'database is locked', 'https://shop.example/api/changes answered 500']) expect(clean(line)).toBe(line) })
  it('knows by heart what the server holds itself, also inside an address', () => { hide('plain words 7'); expect(safely('sent plain words 7 to a?b=plain%20words%207')).toBe(`sent ${GONE} to a?b=${GONE}`) })
  it('is quick, also for what is long and strange', () => { const long = `${'password '.repeat(4_000)}${'a1B'.repeat(8_000)}${'4 '.repeat(8_000)}${'"'.repeat(4_000)}`, from = performance.now(); clean(long); expect(performance.now() - from).toBeLessThan(1_500) })
})
describe('every place an error can come from', () => {
  const all = PLANTED.map(([, line]) => line).join('\n'), holds = (text: string) => PLANTED.filter(([, , secret]) => text.includes(secret)).map(([what]) => what)
  it('a job that failed: its line, the list, and the file on the disk', async () => {
    for (const [what, line, secret] of PLANTED) { const data = folder(), keep = sqliteKeep(data), told: unknown[] = [], jobs = await openJobs({ keep, jobs: [{ id: 'a', every: 60_000, most: 500, run: async () => { throw new Error(line) } }], tell: (one) => { told.push(one) } }); await jobs.look(1_000_000); expect(JSON.stringify([jobs.list(1_000_001), await jobs.lines('a'), told]), what).not.toContain(secret); await keep.close(); for (const name of readdirSync(data)) if (/\.db|-wal/.test(name)) expect(readFileSync(join(data, name), 'latin1').includes(secret), what).toBe(false) }
  })
  it('what the server prints, as words, as an error, or as a thing', () => {
    const out: string[] = [], to = { log: (...a: unknown[]) => { out.push(a.join(' ')) }, info: (...a: unknown[]) => { out.push(a.join(' ')) }, warn: (...a: unknown[]) => { out.push(a.join(' ')) }, error: (...a: unknown[]) => { out.push(a.join(' ')) } }, end = mind(to)
    to.log(all); to.warn('it broke', new Error(all)); to.error({ headers: { authorization: `Bearer ${MADE}`, cookie: 'way=abc123' }, password: 'conmeo77' }); to.info(new Error('one', { cause: new Error(all) })); expect(holds(out.join('\n'))).toEqual([]); expect(out).toHaveLength(4); expect(out[1]).toContain('it broke'); end(); to.log('mật khẩu là conmeo77'); expect(out[4]).toContain('conmeo77')
  })
  it('a page that broke, for one of us or for a customer', async () => { const os = await open(); for (const [n, [, line]] of PLANTED.entries()) { noticed(os.box, 'broke', `#/a${n}`, new Error(line), 'Tables', 'bob'); noticed(os.box, 'outside', `/o${n}`, new Error(line), undefined, '', Date.now(), { who: '10.0.0.9', sent: true }) } const kept = JSON.stringify(os.box.all('snag')); expect(os.box.all('snag').length).toBeGreaterThan(10); expect(holds(kept)).toEqual([]); expect(kept).not.toContain('10.0.0.9') })
})
describe('a file that is not taken', () => {
  it('is said by its name, why, and what to do', () => { expect(typeFor({ name: 'Plan.PDF', type: '' })).toBe('application/pdf'); expect(whyNot({ name: 'plan.pdf', type: 'application/octet-stream', size: 10 }, 0, 5)).toBeNull(); expect(whyNot({ name: 'a.exe', type: '', size: 10 }, 0, 5)).toBe('kind'); expect(whyNot({ name: 'a.jpg', type: 'image/jpeg', size: 1e10 }, 0, 5)).toBe('big'); const says = saysNot([{ name: 'house.mov', why: 'big' }, { name: 'a.exe', why: 'kind' }], 5, false); expect(says).toContain('“house.mov” is larger than'); expect(says).toContain('“a.exe” is a kind'); expect(says).toContain('Nothing was sent yet') })
})
