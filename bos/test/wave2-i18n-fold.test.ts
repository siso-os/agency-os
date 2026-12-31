// Proof suite for canonical Vietnamese diacritic folding, BCP-47 locale resolution, and locale-aware Intl formatting.
import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { beforeEach, describe, expect, it } from 'vitest'
import { setLocale } from '@siso-blocks/ui'
import { alike, forgive } from '../workspace/src/base/alike.ts'
import { fold, foldVi, stripDiacritics, vietnameseKeys } from '../workspace/src/base/fold.ts'
import { localeFallbackChain, normalizeLocaleTag, resolveLang, resolveWords } from '../workspace/src/base/kind.ts'
import { formatPercent } from '../workspace/src/base/unknown-not-zero.ts'
import { formatCurrency, formatDate, formatNumber } from '../workspace/src/base/words.ts'
import { plainName } from '../workspace/src/agents/lines.ts'
import { parseDirection } from '../workspace/src/bank/csv.ts'
import { findsIn, langOf, startsIn } from '../workspace/src/finds.tsx'
import { normalize as normalizeAdvert } from '../workspace/src/marketing/adverts/names.ts'
import { bare as bareCopy } from '../workspace/src/marketing/copy/rules.ts'
import { cashOn, paperDay } from '../workspace/src/print/papers.ts'
import { arrival } from '../workspace/src/shop/lib/delivery.ts'
import { foldText } from '../workspace/src/snags/risk.ts'
import { sumIn } from '../workspace/src/till/slip.ts'
import { plainly } from '../workspace/src/trade/note.ts'
import { flat as flatVnAddress } from '../workspace/src/where/vn/read.ts'

const WORKSPACE_SRC = resolve(fileURLToPath(new URL('../workspace/src', import.meta.url)))

function walkTs(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'unit-notes') continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walkTs(full, out)
    else if (/\.(?:ts|tsx)$/.test(entry.name)) out.push(full)
  }
  return out
}

beforeEach(() => {
  setLocale('en')
})

describe('canonical base/fold.ts: Vietnamese diacritics, NFC/NFD, and vietnameseKeys', () => {
  it('folds full Vietnamese vowel, horn, breve, circumflex, tone, and đ/Đ sets', () => {
    expect(foldVi('à á ả ã ạ ă ằ ắ ẳ ẵ ặ â ầ ấ ẩ ẫ ậ')).toBe('a a a a a a a a a a a a a a a a a')
    expect(foldVi('è é ẻ ẽ ẹ ê ề ế ể ễ ệ')).toBe('e e e e e e e e e e e')
    expect(foldVi('ì í ỉ ĩ ị')).toBe('i i i i i')
    expect(foldVi('ò ó ỏ õ ọ ô ồ ố ổ ỗ ộ ơ ờ ớ ở ỡ ợ')).toBe('o o o o o o o o o o o o o o o o o')
    expect(foldVi('ù ú ủ ũ ụ ư ừ ứ ử ữ ự')).toBe('u u u u u u u u u u u')
    expect(foldVi('ỳ ý ỷ ỹ ỵ')).toBe('y y y y y')
    expect(foldVi('đ Đ Đường ĐỒNG')).toBe('d d duong dong')
    expect(stripDiacritics('Đặng Quốc Việt — Ước Ơn Ăn Âm Êm Ôm')).toBe('Dang Quoc Viet — Uoc On An Am Em Om')
  })

  it('produces identical output for NFC and NFD forms and collapses whitespace in foldVi', () => {
    const nfc = '  Nguyễn   Văn\tĐức\n  phở   bò   đặc   biệt  '
    const nfd = nfc.normalize('NFD')
    expect(foldVi(nfc)).toBe('nguyen van duc pho bo dac biet')
    expect(foldVi(nfd)).toBe('nguyen van duc pho bo dac biet')
    expect(fold('  Đà Nẵng  ')).toBe('  da nang  ')
    expect(fold('ệ'.normalize('NFC'))).toBe('e')
    expect(fold('ệ'.normalize('NFD'))).toBe('e')
  })

  it('vietnameseKeys emits tone-stripped + original tokens and preserves 1-2 char monosyllables', () => {
    const keys = vietnameseKeys('Áo ly đá')
    expect(keys).toEqual(expect.arrayContaining(['ao', 'áo', 'ly', 'da', 'đá']))
    expect(keys.filter((k) => k === 'ly')).toHaveLength(1)

    // Identical tokens whether input is NFC or NFD
    expect(vietnameseKeys('a\u0301o ly \u0111a\u0301')).toEqual(keys)

    // Preserves 1-char tokens and strips punctuation
    expect(vietnameseKeys('A, ơ, ư! 2L')).toEqual(expect.arrayContaining(['a', 'o', 'ơ', 'u', 'ư', '2l']))
    expect(vietnameseKeys('   ---   ')).toEqual([])
    expect(vietnameseKeys('')).toEqual([])
  })

  it('unified workspace helpers delegate cleanly to canonical folding', () => {
    expect(forgive('Đặng Quốc Việt — Nồi cơm điện', ['dang', 'viet', 'noi', 'dien'])).toBeGreaterThan(0)
    expect(alike('Áo khoác đá', ['ao', 'da'])).toBe(true)
    expect(plainName('Tiệm Cà Phê Đá')).toBe('tiem-ca-phe-da')
    expect(foldText('Đổi Giá Vốn')).toBe('doi gia von')
    expect(parseDirection('Ghi Có')).toBe('credit')
    expect(parseDirection('Ghi Nợ')).toBe('debit')
    expect(flatVnAddress('Phường Đa Kao, Quận 1')).toBe('phuong da kao quan 1')
    expect(plainly('ĐH-001/Áo')).toBe('DH-001Ao')
    expect(bareCopy('Đồ Điện Tử')).toBe('do dien tu')
    expect(normalizeAdvert('Đơn hàng ảnh')).toBe('DON HANG ANH')
  })
})

describe('static guard: zero duplicate Vietnamese diacritic-folding helpers in bos/workspace/src', () => {
  it('keeps canonical NFD diacritic-stripping exclusively in base/fold.ts', () => {
    const files = walkTs(WORKSPACE_SRC)
    const duplicateFoldViDefs: string[] = []
    const inlineNfdStrippers: string[] = []

    const foldViDefRe = /\b(?:function|const|let|var)\s+foldVi\b/
    const nfdStripRe = /\.normalize\(\s*['"]NFD['"]\s*\)[\s\S]{0,160}?\.replace\(/

    for (const file of files) {
      const rel = relative(WORKSPACE_SRC, file).replace(/\\/g, '/')
      const src = readFileSync(file, 'utf8')
      if (rel === 'base/fold.ts') {
        expect(src).toMatch(/export function foldVi\b/)
        expect(src).toMatch(/export function vietnameseKeys\b/)
        expect(src).toMatch(/export function stripDiacritics\b/)
        expect(src).toMatch(/export const fold\b/)
        continue
      }
      if (foldViDefRe.test(src)) duplicateFoldViDefs.push(rel)
      if (nfdStripRe.test(src)) inlineNfdStrippers.push(rel)
    }

    expect(duplicateFoldViDefs).toEqual([])
    expect(inlineNfdStrippers).toEqual([])
  })

  it('removes hardcoded en-US and string-hacked decimal formatting from touched Intl modules', () => {
    const deliverySrc = readFileSync(join(WORKSPACE_SRC, 'shop/lib/delivery.ts'), 'utf8')
    const heardSrc = readFileSync(join(WORKSPACE_SRC, 'shop/ui/product-page/sections/heard.tsx'), 'utf8')
    const unknownSrc = readFileSync(join(WORKSPACE_SRC, 'base/unknown-not-zero.ts'), 'utf8')

    expect(deliverySrc).not.toContain('en-US')
    expect(heardSrc).not.toContain('.replace(".", ",")')
    expect(unknownSrc).not.toContain("locale = 'en-US'")
  })
})

describe('BCP-47 Lang resolution and deterministic fallback', () => {
  it('canonicalizes arbitrary BCP-47 locale tags while preserving EN/VI defaults', () => {
    expect(normalizeLocaleTag('en')).toBe('en-GB')
    expect(normalizeLocaleTag('vi')).toBe('vi-VN')
    expect(normalizeLocaleTag('en-GB')).toBe('en-GB')
    expect(normalizeLocaleTag('en-US')).toBe('en-US')
    expect(normalizeLocaleTag('vi-VN')).toBe('vi-VN')
    expect(normalizeLocaleTag('vi_vn')).toBe('vi-VN')
    expect(normalizeLocaleTag('th')).toBe('th')
    expect(normalizeLocaleTag('id')).toBe('id')
    expect(normalizeLocaleTag('ja')).toBe('ja')
    expect(normalizeLocaleTag('zh-Hans')).toBe('zh-Hans')
    expect(normalizeLocaleTag('zh-hans')).toBe('zh-Hans')
    expect(normalizeLocaleTag('')).toBe('en-GB')
    expect(normalizeLocaleTag('not!!valid')).toBe('en-GB')
    expect(normalizeLocaleTag(undefined)).toBe('en-GB')
  })

  it('resolves built-in catalog language and fallback chain deterministically to en', () => {
    expect(resolveLang('vi')).toBe('vi')
    expect(resolveLang('vi-VN')).toBe('vi')
    expect(resolveLang('VI_vn')).toBe('vi')
    expect(resolveLang('en')).toBe('en')
    expect(resolveLang('en-GB')).toBe('en')
    expect(resolveLang('th')).toBe('en')
    expect(resolveLang('id')).toBe('en')
    expect(resolveLang('ja')).toBe('en')
    expect(resolveLang('zh-Hans')).toBe('en')
    expect(resolveLang('invalid!!')).toBe('en')

    expect(localeFallbackChain('zh-Hans-SG')).toEqual(['zh-Hans-SG', 'zh-Hans', 'zh', 'en'])
    expect(localeFallbackChain('vi-VN')).toEqual(['vi-VN', 'vi', 'en'])
    expect(localeFallbackChain('th')).toEqual(['th', 'en'])
    expect(localeFallbackChain('en')).toEqual(['en'])
  })

  it('falls back key-by-key to en for missing UI strings across BCP-47 locales', () => {
    const catalogs = {
      en: { add: 'Add item', save: 'Save', cancel: 'Cancel' },
      vi: { add: 'Thêm mục', save: 'Lưu', cancel: 'Huỷ' },
      th: { add: 'เพิ่มรายการ' },
      ja: { save: '保存' },
      'en-GB': { cancel: 'Cancel order' },
    }

    expect(resolveWords(catalogs, 'vi')).toEqual(catalogs.vi)
    expect(resolveWords(catalogs, 'vi-VN')).toEqual(catalogs.vi)
    expect(resolveWords(catalogs, 'th')).toEqual({ add: 'เพิ่มรายการ', save: 'Save', cancel: 'Cancel' })
    expect(resolveWords(catalogs, 'ja')).toEqual({ add: 'Add item', save: '保存', cancel: 'Cancel' })
    expect(resolveWords(catalogs, 'en-GB')).toEqual({ add: 'Add item', save: 'Save', cancel: 'Cancel order' })
    expect(resolveWords(catalogs, 'zh-Hans')).toEqual(catalogs.en)
    expect(resolveWords(catalogs, 'id')).toEqual(catalogs.en)
  })

  it('search helpers accept BCP-47 tags cleanly while keeping EN/VI behavior', () => {
    const fakeBox = (lang: string) => ({ one: () => ({ lang }) }) as unknown as Parameters<typeof langOf>[0]
    expect(langOf(fakeBox('vi-VN'))).toBe('vi')
    expect(langOf(fakeBox('th'))).toBe('en')
    expect(langOf(fakeBox('ja'))).toBe('en')
    expect(startsIn('ja').day?.[0]?.label).toBe('New task')
    expect(startsIn('vi-VN').day?.[0]?.label).toBe('Việc mới')
    expect(Object.keys(findsIn('th'))).toEqual(Object.keys(findsIn('en')))
  })
})

describe('locale-aware Intl currency, number, and date formatting', () => {
  it('formats zero-decimal VND and JPY without fractional digits vs 2-decimal USD and GBP', () => {
    const vndVi = formatCurrency(150_000, 'VND', 'vi-VN')
    const vndEn = formatCurrency(150_000, 'VND', 'en-GB')
    const jpyJa = formatCurrency(1_500, 'JPY', 'ja')
    const jpyEn = formatCurrency(1_500, 'JPY', 'en-US')
    const usdUs = formatCurrency(1_250, 'USD', 'en-US')
    const usdWhole = formatCurrency(1_200, 'USD', 'en-US')
    const gbpGb = formatCurrency(1_250, 'GBP', 'en-GB')
    const gbpVi = formatCurrency(1_250, 'GBP', 'vi-VN')

    // Zero-decimal currencies: no fractional decimal separator (vi-VN uses ',' decimal, en/ja use '.' decimal)
    expect(vndVi).toContain('150.000')
    expect(vndVi).not.toContain(',')
    expect(vndEn).toContain('150,000')
    expect(vndEn).not.toContain('.')
    expect(formatCurrency(150_123, 'VND', 'vi-VN')).toContain('150.123')
    expect(jpyJa).toContain('1,500')
    expect(jpyJa).not.toContain('.')
    expect(jpyEn).toContain('1,500')
    expect(jpyEn).not.toContain('.')

    // Two-decimal currencies: exact 2 fractional digits
    expect(usdUs).toBe('$12.50')
    expect(usdWhole).toBe('$12.00')
    expect(gbpGb).toBe('£12.50')
    expect(gbpVi).toContain('12,50')

    // Till slip sumIn and print cashOn honor zero-decimal VND/JPY and BCP-47 locales
    expect(sumIn('VND', 'vi-VN')(250_000)).toContain('250.000')
    expect(sumIn('VND', 'vi-VN')(250_000)).not.toContain(',')
    expect(sumIn('JPY', 'ja')(2_500)).toContain('2,500')
    expect(sumIn('JPY', 'ja')(2_500)).not.toContain('.')
    expect(sumIn('USD', 'en-US')(1_250)).toBe('$12.50')
    expect(sumIn('GBP', 'en-GB')(1_250)).toBe('£12.50')

    const vndPaper = cashOn({ lang: 'vi', currency: 'VND' }, 'VND', [150_000])
    expect(vndPaper(150_000)).toContain('150.000')
    expect(vndPaper(150_000)).not.toContain(',')
    const gbpPaper = cashOn({ lang: 'en', currency: 'GBP' }, 'GBP', [1_250, 2_000])
    expect(gbpPaper(2_000)).toBe('£20.00')
  })

  it('formats numbers, percents, and dates using active or explicit BCP-47 locales', () => {
    expect(formatNumber(1234.5, 'en-GB')).toBe('1,234.5')
    expect(formatNumber(1234.5, 'vi-VN')).toBe('1.234,5')
    expect(formatNumber(4.8, 'vi-VN', { maximumFractionDigits: 1 })).toBe('4,8')
    expect(formatNumber(4.8, 'th', { maximumFractionDigits: 1 })).toBe('4.8')

    // formatPercent follows active locale when locale option is omitted
    setLocale('en')
    expect(formatPercent(0.125).text).toBe('12.5%')
    setLocale('vi')
    expect(formatPercent(0.125).text).toBe('12,5%')

    const ts = Date.UTC(2026, 11, 29, 10, 0)
    expect(formatDate(ts, 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })).toContain('Dec')
    expect(formatDate(ts, 'ja', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })).toContain('2026')
    expect(paperDay('2026-12-29', 'ja')).toContain('2026')
    expect(paperDay('2026-12-29', 'vi-VN')).toContain('2026')

    // Shop delivery arrival uses Intl.DateTimeFormat across arbitrary BCP-47 locales
    const enArrival = arrival('en-GB', ts, [1, 2], 18, 'UTC')
    const viArrival = arrival('vi-VN', ts, [1, 2], 18, 'UTC')
    const jaArrival = arrival('ja', ts, [1, 2], 18, 'UTC')
    const thArrival = arrival('th', ts, [1, 2], 18, 'UTC')
    expect(enArrival.tomorrow).toBe(false)
    expect(enArrival.days).toContain('–')
    expect(viArrival.days).toContain('–')
    expect(jaArrival.days).toContain('月')
    expect(thArrival.days).toContain('–')
  })

  it('calls what a customer orders "Đơn hàng" on every page: "Đơn đặt hàng" is an order to a supplier', () => {
    const wrong = walkTs(WORKSPACE_SRC).filter((file) => readFileSync(file, 'utf8').includes('Đơn đặt hàng')).map((file) => relative(WORKSPACE_SRC, file))
    expect(wrong).toEqual(['print/papers.ts'])
  })
})
