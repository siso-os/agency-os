import { createServer } from 'node:http'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'
import { build, type Rolldown } from 'vite'
import { chromePath, launch } from '../bin/look/run.mjs'

it.skipIf(!chromePath())('Vietnamese shop at 390px: lookup, split receipt, dealer price, edit, issue and correct', async () => {
  const bundle = await build({
    configFile: false, logLevel: 'error', mode: 'development', oxc: { jsx: { runtime: 'automatic', development: false } },
    build: { write: false, minify: false, rolldownOptions: {
      input: fileURLToPath(new URL('./shop-browser.tsx', import.meta.url)),
      output: { format: 'es' },
    } },
  }) as Rolldown.RolldownOutput
  const entry = bundle.output.find(f => f.type === 'chunk' && f.isEntry)!
  const css = bundle.output.flatMap(f => f.type === 'asset' && f.fileName.endsWith('.css') ? [f.source] : []).join('\n')
  const html = '<!doctype html><html lang="vi"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>' + css +
    '</style><main class="ws"></main><script type="module" src="/' + entry.fileName + '"></script></html>'
  const server = createServer((req, res) => {
    const path = req.url!.slice(1)
    if (!path) { res.setHeader('content-type', 'text/html; charset=utf-8'); res.end(html); return }
    const chunk = bundle.output.find(f => f.fileName === path)
    if (chunk?.type === 'asset') { res.setHeader('content-type', 'text/css'); res.end(chunk.source); return }
    if (chunk?.type === 'chunk') {
      res.setHeader('content-type', 'text/javascript; charset=utf-8')
      res.end(chunk.code)
    } else res.writeHead(404).end()
  })
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve))
  const { port } = server.address() as { port: number }
  const browser = await launch()
  try {
    const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'vi-VN' })
    const errors: string[] = []
    page.on('pageerror', error => errors.push(error.message))
    page.setDefaultTimeout(6000)
    await page.goto('http://127.0.0.1:' + port)
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const protectedText = (selector: string) => page.locator(selector + ' [translate="no"].notranslate').allTextContents()
    const fits = async () => {
      expect(await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('.ws-order, .ws-sold, .ws-buy-items')]
        .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => [el.tagName, el.className, el.scrollWidth, el.clientWidth]))).toEqual([])
      expect(errors).toEqual([])
    }
    expect(errors).toEqual([])
    await page.getByLabel('Tra mã hàng').fill('noi-đỏ-12')
    const answer = JSON.parse(await page.locator('output').innerText())
    expect(answer.items[0]).toMatchObject({ stock: 12, price: 125000, currency: 'VND' })
    expect(answer.items[0].variants).toHaveLength(4)
    expect(await protectedText('.gd-table')).toContain('NOI-ĐỎ-12')
    expect(await protectedText('.ws-buy-items')).toEqual([expect.stringContaining('NX-10-0 · Đỏ'), expect.stringContaining('NX-10-1 · Xanh')])
    expect(await page.locator('.ws-sale-lines').innerText()).toContain('Giá đại lý')
    expect(await protectedText('.ws-sale-lines')).toContain('NOI-ĐỎ-12;8930000000015')
    expect(await protectedText('.ws-order')).toContain('NOI-ĐỎ-12;8930000000015')
    expect(await protectedText('main')).toContain('HD-TEST-001')
    expect(await page.locator('.ws-print-pages.notranslate[translate="no"] text').textContent()).toBe('HD-TEST-001')
    await fits()
    // Nobody has asked for anything yet, so nothing has failed.
    expect(await page.locator('.ws-sold [role="alert"]').allTextContents()).toEqual([])
    await button('Sửa hoá đơn đã bán').click()
    // While it is typed in, the name has the whole row and the sum stands under it: beside it, a sum in millions lay over the box.
    expect(await page.locator('.ds-card-head').evaluateAll(heads => heads.flatMap(head => {
      const name = head.querySelector('textarea')?.getBoundingClientRect(), sum = head.querySelector('.ds-card-aside')?.getBoundingClientRect(), row = head.getBoundingClientRect()
      return name && sum ? [{ row: name.width > row.width * .8 && name.right <= row.right, under: sum.top >= name.bottom }] : []
    }))).toEqual([{ row: true, under: true }])
    // Typed with its marks or without, an amount is the same amount, and stands there with them.
    const price = page.getByRole('textbox', { name: 'Đơn giá', exact: true })
    for (const typed of ['1.250.000', '1250000']) {
      await price.fill('7'); await price.blur(); await price.fill(typed); await price.blur()
      expect(await price.inputValue()).toBe('1.250.000')
      expect(await page.locator('.ds-card-aside').first().innerText()).toMatch(/^[1-9][\d.]*\.000\s*₫$/)
    }
    await button('Giá đại lý · Nồi nhỏ').click()
    expect(await page.getByRole('textbox', { name: 'Đơn giá', exact: true }).inputValue()).toBe('99.000')
    await page.getByLabel('Lý do sửa').fill('Áp giá đại lý')
    await fits()
    await button('Lưu hoá đơn').click()
    expect(await page.getByTestId('record').innerText()).toContain('99000')
    await button('Ghi nhận hoá đơn đã phát hành').click()
    await page.getByLabel('Số hoá đơn điện tử đã phát hành').fill('HDĐT-TEST-11')
    await button('Xác nhận và khoá đơn').click()
    await button('Điều chỉnh / trả hàng').waitFor()
    expect(await button('Sửa hoá đơn đã bán').count()).toBe(0)
    expect(await protectedText('.ws-sold')).toContain('HDĐT-TEST-11')
    for (const [width, height] of [[390, 844], [768, 1024], [1440, 900]] as const) {
      await page.setViewportSize({ width, height })
      for (const colorScheme of ['light', 'dark'] as const) {
        await page.emulateMedia({ colorScheme })
        await fits()
      }
    }
    await page.setViewportSize({ width: 390, height: 844 })
    await button('Điều chỉnh / trả hàng').click()
    expect(page.url()).toContain('/orders/sale/return')
    await page.locator('.ws-sale-back button').last().click()
    await page.locator('#ws-sale-why').fill('Giao sai màu')
    await fits()
    await button('Tạo phiếu trả').click()
    await page.getByText('99000 · Giao sai màu').waitFor()
    expect(await protectedText('.ws-sold')).toContain('HDĐT-TEST-11')
  } finally { await browser.close(); server.close() }
})
