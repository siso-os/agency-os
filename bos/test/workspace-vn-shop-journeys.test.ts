// From packages/siso-blocks with Chrome installed (or CHROME_PATH set):
// npx vitest run --project blocks --maxWorkers=1 bos/test/workspace-vn-shop-journeys.test.ts
// The adoption run counts flows and G1 lists modules. Neither enumerates the 112 written rows.
// Each verified item below requires the shipped screen and the real authenticated SQLite service.
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { Browser } from 'playwright-core'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { launch } from '../bin/look/run.mjs'
import type { Held } from '../workspace/src/base/model.ts'
import { buildShop, openShop } from './vn-shop-journeys-fixture.ts'
import { secondYes, waiting } from './second-yes.ts'

let root: string, browser: Browser
beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), 'vn-shop-'))
  buildShop(root)
  browser = await launch()
})
afterAll(async () => {
  try { await browser?.close() }
  finally { if (root) rmSync(root, { recursive: true, force: true }) }
})

const lamp = 'Đèn bàn gốm Bát Tràng'
const protectedCode = '.notranslate[translate="no"]'
const sizes = [{ width: 390, height: 844 }, { width: 1440, height: 900 }]
it('Vietnamese working day at 390 × 844 and 1440 × 900', async () => {
  const runViewport = async (viewport: (typeof sizes)[number]) => {
    const errors: string[] = []
    const failures: Error[] = []
    const runSide = async (vn: boolean) => {
      const verified: string[] = [], gaps: string[] = [], failed: string[] = []
      const { os, url, close } = await openShop(root, vn)
      const page = await browser.newPage({
        viewport, locale: 'vi-VN', timezoneId: 'Asia/Ho_Chi_Minh', reducedMotion: 'reduce', serviceWorkers: 'block',
      }).catch(async error => { await close(); throw error })
      page.setDefaultTimeout(20000)
      page.on('pageerror', err => errors.push(err.message))
      page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()) })
      page.on('response', res => { if (res.status() >= 500) errors.push(res.status() + ' ' + new URL(res.url()).pathname) })
      const button = (name: string) => page.getByRole('button', { name, exact: true })
      const go = async (path: string) => { await page.goto(url + '#/' + path) }
      const fits = async () => {
        expect(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll(
          '.ws-page,.ws-sheet,.ws-work,.ws-sold,.ws-order,.ws-buy-items',
        )]
          .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => [el.className, el.scrollWidth, el.clientWidth]))).toEqual([])
      }
      const saved = async () => {
        const res = await page.request.get(url + 'api/all')
        expect(res.status()).toBe(200)
        return (await res.json() as { held: Held }).held
      }
      const check = async (name: string, run: () => Promise<void>) => {
        try {
          await run()
          await fits()
          verified.push(name)
        } catch (error) {
          failed.push(name)
          failures.push(error instanceof Error ? error : new Error(String(error)))
        }
      }
      try {
      // Check for an empty frame between first content and settled Home on the post-login document.
      await page.addInitScript(() => {
        let seen = false
        const watch = () => {
          const root = document.getElementById('root')
          if (root?.innerText.trim()) seen = true
          else if (seen && !root?.querySelector('svg, img, [data-outline], [aria-busy=true]')) {
            performance.mark('blank-frame')
          }
          if (!performance.getEntriesByName('home-ready').length) requestAnimationFrame(watch)
        }
        requestAnimationFrame(watch)
      })
      await page.goto(url + await os.link('linh'))
      await button('Mở').waitFor({ timeout: 30000 })
      const [login] = await Promise.all([
        page.waitForResponse(r => r.url().endsWith('/api/door') && r.request().method() === 'POST', { timeout: 30000 }),
        button('Mở').click({ timeout: 30000 }),
      ])
      expect(login.ok()).toBe(true)
      await page.waitForURL('**/#/home')
      await page.getByText('Hôm nay', { exact: true }).first().waitFor({ timeout: 30000 })
      expect(await page.evaluate(() => ({ width: innerWidth, height: innerHeight }))).toEqual(viewport)
      expect(await page.locator('html').getAttribute('lang')).toBe('vi')
      const hello = await (await page.request.get(url + 'api/hello')).json()
      expect(hello.who).toBe('linh')
      if (vn) {
        await page.getByText('Tiền vào hôm nay', { exact: true }).waitFor()
        // What was handed over, before tax. The third order of the day is agreed and still to be made: that is no sale yet.
        expect(await page.locator('body').innerText()).toMatch(/8\.200\.000\s*₫/)
        expect(hello.pack).toMatchObject({ id: 'pack-vn-sea', currency: 'VND', transferQr: true, addresses: true, taxLookup: true })
      } else expect(hello.pack).toBeUndefined()
      expect(await page.evaluate(async () => {
        await document.fonts.ready
        await new Promise<void>(done => requestAnimationFrame(() => done()))
        performance.mark('home-ready')
        return performance.getEntriesByName('blank-frame').length
      })).toBe(0)
      await fits()
      verified.push(vn ? 'sign-in, Home, VND' : 'non-VN sign-in, no pack')

      if (vn && viewport.width === 390) await check('all mobile tabs', async () => {
        const bar = page.locator('nav.kit-tabbar')
        const links = bar.getByRole('link')
        expect(await links.count()).toBe(3)
        for (const index of [1, 2, 0]) {
          const tab = links.nth(index)
          const href = await tab.getAttribute('href')
          await tab.click()
          await page.waitForURL(url + href)
          await expect.poll(() => tab.getAttribute('aria-current')).toBe('page')
          await page.locator('[data-outline]').first().waitFor({ state: 'hidden' })
          await fits()
        }
        await bar.getByRole('button', { name: 'Hỏi', exact: true }).click()
        // It fills the whole glass, the bar under it as well, and has its own way out.
        await page.locator('.ask').waitFor()
        await page.locator('.ws-side-page').getByRole('button', { name: 'Đóng', exact: true }).click()
        await page.locator('.ask').waitFor({ state: 'hidden' })
        await bar.getByRole('button', { name: /^Thêm\b/ }).click()
        await page.locator('.ws-side-find:visible').waitFor()
        await page.keyboard.press('Escape')
        await bar.waitFor()
      })
      await check(vn ? 'VN carriers and address' : 'no VN carriers or address suggestion', async () => {
        await go('deliver/make/ship')
        const form = page.locator('form.ws-dlv-form')
        await form.getByText('Ai nhận giao').waitFor()
        if (vn) {
          await form.getByText('GHTK', { exact: true }).click()
          await form.getByText(/Chưa đặt khoá API cho GHTK/).waitFor()
          await form.getByText('Viettel Post', { exact: true }).waitFor()
          await button('Dùng địa chỉ này').click()
          expect(await form.getByLabel('Địa chỉ', { exact: true }).inputValue()).toContain('Thành phố Hồ Chí Minh')
        } else {
          expect(await form.innerText()).not.toMatch(/GHTK|Viettel Post|Dùng địa chỉ này/)
        }
      })
      await check(vn ? 'Vietnamese tax field' : 'non-VN letterhead inspected', async () => {
        await go('settings/papers')
        await page.locator('.ws-print-head').waitFor()
        const tax = page.getByLabel('Mã số thuế', { exact: true })
        if (vn) {
          await tax.fill('MST 0000000000')
          await tax.blur()
          await expect.poll(() => os.box.one('house', 'house')?.paper?.tax).toBe('MST 0000000000')
        } else {
          await page.locator('.ws-print-head textarea').first().waitFor()
          if (await tax.isVisible()) gaps.push('Letterhead tax field also visible without the Vietnam pack')
          else verified.push('no VN tax field')
        }
      })
      await check(vn ? 'VietQR and transfer' : 'no VietQR', async () => {
        const [built] = await Promise.all([
          vn ? page.waitForResponse('**/pack/transfer-qr/build') : undefined, go('money/qr'),
        ])
        await page.getByText('Ly mẫu', { exact: true }).first().waitFor()
        const card = page.locator('[data-pack-qr="invoice"]')
        if (!built) { expect(await card.count()).toBe(0); return }
        expect(await built.json()).toMatchObject({ ready: true, reference: 'INV HD-QR', amountMinor: 250000 })
        await card.locator('svg[aria-label="Mã QR chuyển khoản"]').waitFor()
        expect(await card.innerText()).toMatch(/250\.000\s*₫/)
        await card.locator('input').fill('FT-TEST-01')
        await button('Tiền đã về').click()
        await card.getByText('Đã nhận chuyển khoản').waitFor()
        const held = await saved()
        expect(held.bill?.find(b => b.id === 'qr')?.state).toBe('paid')
        expect(held.payment?.filter(p => p.bill === 'qr')).toMatchObject([{ amount: 250000, currency: 'VND', way: 'transfer' }])
      })
      if (!vn) return { verified, gaps, failed }
      await check('SKU search and inventory', async () => {
        await go('goods')
        const list = page.locator('.gd-page')
        await list.getByPlaceholder('Tên hoặc mã').fill('8936001000010')
        await list.locator('.gd-total').waitFor()
        await list.getByText(lamp, { exact: true }).first().waitFor()
        expect(await list.innerText()).not.toContain('Nồi gang')
        expect(await list.innerText()).toMatch(/\b10\b/)
        expect(await list.innerText()).toMatch(/1\.200\.000\s*₫/)
      })
      await check('customer lookup and staff roles', async () => {
        await go('customers')
        await page.getByPlaceholder('Tên, số điện thoại, email hoặc mã tài khoản').fill('0901234502')
        await page.getByText('0901234501', { exact: false }).first().waitFor({ state: 'hidden' })
        await page.getByText('Anh Tuấn Bùi', { exact: true }).first().click()
        await page.getByRole('link', { name: 'Mở toàn trang' }).click()
        await page.waitForURL('**/#/customers/c-tuan')
        await fits()
        await go('people')
        for (const role of ['Chủ cửa hàng', 'Thủ kho', 'Kế toán', 'Nhân viên bán hàng']) {
          await page.getByText(role, { exact: true }).first().waitFor()
        }
      })
      await check('quote to sale, protected codes, dealer price, issue lock and credit', async () => {
        await go('orders/chat/th-hoa-1')
        await button('Lấy những mục này').click()
        await button('Tạo báo giá').click()
        await page.locator('.ws-co-made').getByRole('button', { name: 'Mở' }).click()
        await button('Đã gửi khách').click()
        await button('Chốt đơn').click()
        await button('Mở đơn').click()
        await expect.poll(() => os.box.all('order').find(o => o.quote)?.state).toBe('confirmed')
        const sale = (await saved()).order!.find(o => o.quote)!
        expect(sale).toMatchObject({ row: 'c-hoa', quote: { step: 'yes' }, lines: [{ stock: 'p-lamp', price: 1200000 }] })
        await button('Đã làm xong').click()
        await button('Giao hàng').click()
        await button('Để sau').click()
        await button('Sửa hoá đơn đã bán').click()
        await button('Giá đại lý · ' + lamp).click()
        await page.locator('.ws-sale-code ' + protectedCode).filter({ hasText: '8936001000010' }).first().waitFor()
        await page.getByLabel('Lý do sửa').fill('Áp giá đại lý')
        await fits()
        await button('Lưu hoá đơn').click()
        const order = () => os.box.one('order', sale.id)!
        await expect.poll(() => order().lines[0]?.price).toBe(990000)
        await button('Ghi nhận hoá đơn đã phát hành').click()
        await page.getByLabel('Số hoá đơn điện tử đã phát hành').fill('HDĐT-TEST-11')
        await button('Xác nhận và khoá đơn').click()
        await expect.poll(() => order().einvoice).toBe('HDĐT-TEST-11')
        // A direct save through the same signed-in session must return the business refusal.
        const was = (await saved()).order!.find(o => o.id === sale.id)!
        const now = { ...was, lines: was.lines.map(line => ({ ...line, price: 900000 })) }
        const refused = await page.request.post(url + 'api/changes', {
          headers: { origin: new URL(url).origin },
          data: { changes: [{ id: crypto.randomUUID(), by: 'linh', at: Date.now(), of: 'order', item: sale.id, was, now }] },
        })
        expect(refused.status()).toBe(403)
        expect(await refused.json()).toMatchObject({ why: expect.stringContaining('Đã phát hành hoá đơn điện tử') })
        expect(order().lines[0]?.price).toBe(990000)
        await go('orders/' + sale.id + '/pay')
        const take = page.locator('.ws-ord-take')
        await take.getByText('Chuyển khoản', { exact: true }).click()
        await take.locator('button[type=submit]').click()
        await expect.poll(() => os.box.all('payment').find(p => p.order === sale.id)?.amount).toBe(990000)
        await page.waitForURL('**/#/orders/' + sale.id)
        await page.reload()
        await page.locator('.ws-sold ' + protectedCode).filter({ hasText: 'HDĐT-TEST-11' }).first().waitFor()
        expect(await button('Sửa hoá đơn đã bán').count()).toBe(0)
        await button('Điều chỉnh / trả hàng').click()
        await page.locator('.ws-sale-back button').last().click()
        await page.getByText('Giữ cho khách', { exact: true }).click()
        await page.locator('#ws-sale-why').fill('Giao sai màu')
        // What goes back takes a second person, the owner's own return too.
        os.box.put('person', { id: 'thu', name: 'Thu Lê', role: 'Đồng chủ', team: '', email: 'thu@shop.example', access: 'owner' }); await os.box.settled()
        await button('Tạo phiếu trả').click()
        await expect.poll(() => waiting(os).length).toBe(1)
        expect(order().back).toBeUndefined()
        await secondYes(os, 'thu')
        await expect.poll(() => order().back?.[0]?.credit).toBe(990000)
        expect((await saved()).order?.find(o => o.id === sale.id)).toMatchObject({ einvoice: 'HDĐT-TEST-11', back: [{ why: 'Giao sai màu', credit: 990000 }] })
      })
      await check('place PO and receive split colours', async () => {
        await go('buying/colours')
        const items = page.locator('.ws-buy-items ' + protectedCode)
        await items.first().waitFor()
        expect(await items.allTextContents()).toEqual([expect.stringContaining('NX-10-0 · Đỏ'), expect.stringContaining('NX-10-1 · Xanh')])
        await button('Việc khác').click()
        await page.getByText('Đã đặt hàng', { exact: true }).click()
        await button('Đánh dấu đã đặt').click()
        await expect.poll(() => os.box.one('buy', 'colours')?.placed).toBeDefined()
        await button('Nhập kho').click()
        await expect.poll(() => os.box.one('buy', 'colours')?.state).toBe('in')
        const held = await saved(), buy = held.buy!.find(b => b.id === 'colours')!
        expect(buy.lines.map(l => held.trip?.find(t => t.batch === l.batch && t.do === 'in')?.n)).toEqual([1, 2])
        expect(buy.lines.map(l => held.batch?.find(b => b.id === l.batch)?.code)).toEqual(['PO-TEST · Đỏ · 1', 'PO-TEST · Xanh · 2'])
      })
      await check('supplier credit settlement', async () => {
        await go('buying/credits')
        await page.getByText('Ghi có', { exact: true }).click()
        await page.getByPlaceholder('Chọn nhà cung cấp').click()
        await page.getByText('Xưởng Gốm Sông Hồng', { exact: true }).click()
        await page.getByLabel('Số tiền', { exact: true }).fill('125000')
        await page.getByLabel('Số chứng từ NCC').fill('GC-TEST')
        await button('Lưu ghi có').click()
        await button('Cấn vào phiếu nợ cũ nhất').click()
        await page.getByText(/Đã cấn trừ: 125\.000/).waitFor()
        expect((await saved()).buy?.find(b => b.id === 'buy-gom-1')?.credits).toMatchObject([{ kind: 'credit_note', cents: 125000 }])
      })
      await check('bank reconciliation', async () => {
        await go('money/bank')
        await page.locator('.ws-bank-guess').getByText(/HD-1002 còn thiếu 2\.500\.000/).waitFor()
        await button('Đúng').click()
        await expect.poll(() => os.box.one('entry', 'be-hotel-1')?.did).toBeDefined()
        const held = await saved(), entry = held.entry![0]!
        const booked = held.payment!.find(p => p.id === entry.did!.acts[0]!.id)!
        expect(booked).toMatchObject({ amount: 2000000, currency: 'VND', way: 'transfer' })
        expect(entry.cents).toBe(booked.amount)
        const bill = held.bill!.find(b => b.number === 'HD-1002')!
        expect(bill.lines.reduce((sum, line) => sum + line.count * line.price, 0) - booked.amount).toBe(2500000)
      })
      return { verified, gaps, failed }
    } catch (error) {
      failed.push(vn ? 'VN workspace' : 'non-VN workspace')
      failures.push(error instanceof Error ? error : new Error(String(error)))
      return { verified, gaps, failed }
    } finally {
      try { await page.close() } finally { await close() }
    }
  }
    // Run the two viewports in parallel (2 tabs total) while keeping VN/non-VN sequential per viewport,
    // avoiding a 4-tab compositor/SQLite startup burst that can starve rAF stability on loaded 2-vCPU CI runners.
    const vnSide = await runSide(true)
    const usdSide = await runSide(false)
    const verified = [...vnSide.verified, ...usdSide.verified]
    const gaps = [...vnSide.gaps, ...usdSide.gaps]
    const failed = [...vnSide.failed, ...usdSide.failed]
    const line = JSON.stringify({
      suite: 'vn-shop', viewport, verified, failed, gaps, errors,
      unverified: ['112 individual rows not listed in source records', 'VN tax lookup', 'external e-invoice issuance', 'marketing and channels', 'dealer and token portals'],
    }) + '\n'
    return { line, errors, failures, failed }
  }
  const results = await Promise.all(sizes.map(runViewport))
  for (const res of results) process.stdout.write(res.line)
  for (const res of results) {
    expect(res.errors).toEqual([])
    if (res.failures.length) throw new AggregateError(res.failures, res.failed.join(', '))
  }
}, 240_000)
