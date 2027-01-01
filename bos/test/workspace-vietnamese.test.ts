// Check the copy as written, including screens that need a live provider to open.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { parseSync, Visitor, type ESTree } from 'rolldown/utils'
import { expect, it } from 'vitest'

const root = join(import.meta.dirname, '../workspace/src')
const retired = /(?<!\p{L})(?:hủy|xóa|khóa|hóa đơn|phê duyệt|xin đồng ý|mình còn \{v\} chưa thanh toán|Một ngày tại|Nhịp này thì chưa tới|Chưa vào giờ|Đã ghi ngược|cần bạn quyết|Hơn hôm qua giờ này|Hơn \{p\} \{n\}%|Kém \{p\} \{n\}%|Những gì tự chạy|Phía sau ứng dụng này|Kém hôm qua giờ này|Không phải trả tiền: khách còn nợ|Có hàng nằm trên kệ mà vai trò|Không còn đủ hàng để bán\. Có thể một phần|ví dụ 1\.0825)(?!\p{L})/iu
// Product, provider, language and standard names stay recognisable in both locales.
const names = new Set(['WhatsApp', 'Facebook Messenger', 'Instagram Direct', 'Instagram', 'Messenger', 'Google Sheets', 'SePay', 'Shopify', 'WooCommerce', 'VietQR', 'Bluetooth', 'Rates By Exchange Rate API', 'Singapore', 'English', 'Tiếng Việt', 'USB', 'PDF', 'SMS', 'COD'])
const shared = new Set([
  'Email', // The contact field is conventionally called Email.
  'Video', // The Vietnamese media type has the same spelling.
  'Logo', // Common Vietnamese label for a brand mark.
  'Marketing', // Department name used in the navigation.
])
// The server owner is editing these messages. Keep checking the rest of the file
// and fail if more instances are introduced.
const pending = new Map<string, [RegExp, number]>([
  ['server/server.ts', [/khóa/i, 3]], // Configuration messages
])

const literal = (node?: ESTree.Node) => node?.type === 'Literal' && typeof node.value === 'string' ? node.value
  : node?.type === 'TemplateLiteral' ? node.quasis.map(part => part.value.raw).join('{}') : undefined
function entries(node: ESTree.Node) {
  const values = new Map<string, ESTree.Node>()
  if (node.type === 'ObjectExpression') for (const item of node.properties) {
    if (item.type === 'Property' && item.key.type === 'Identifier') values.set(item.key.name, item.value)
  }
  return values
}

it('uses Vietnamese shop language in bilingual copy', { timeout: 30000 }, () => {
  const errors = new Set<string>()
  let checked = 0
  for (const file of readdirSync(root, { recursive: true, encoding: 'utf8' })) {
    if (!/\.tsx?$/.test(file) || file.startsWith('sample/')) continue // Fixtures include slugs, document IDs and user data.
    const source = readFileSync(join(root, file), 'utf8')
    if (file === 'watch/watch.tsx' && /(?<!\$)\{\s*one\.waitsFor\s*\}/.test(source)) errors.add(file + ' raw wait label')
    if (!/\bVI\b|MST_REASONS|words\(|\bvi:|\b(?:t|say)\(|\bSAYS\b|LABELS/.test(source)) continue
    const allowance = pending.get(file)
    let known = 0
    const check = (a?: ESTree.Node, b?: ESTree.Node) => {
      if (!a || !b) return
      if (a.type === 'ObjectExpression' && b.type === 'ObjectExpression') {
        const en = entries(a)
        for (const [key, value] of entries(b)) check(en.get(key), value)
        return
      }
      const en = literal(a), vi = literal(b)
      if (!en || !vi) return
      checked++
      const prose = vi
        .replace(/(?:https?:\/\/|\B\/|\S*@)\S*|\b[\w.-]+\.(?:com|vn|org|net|html|csv|pdf|xlsx|json|zip|png|txt|svg|mp4|webp)\b/gi, '')
        .replace(/\b(?:vi-VN|HMAC-SHA256|X-Hook-Signature|MM-DD)\b/g, '') // Locale, protocol names and date mask.
        .replace(/\bSKU-\d+\b/g, '') // Example stock codes in import data.
        .replace(/ruy-băng/g, '') // Vietnamese spelling of ribbon.
        .replace(/\{[^}]*\}/g, '').trim()
      const untranslated = en === vi && /[a-z]/i.test(prose) && prose !== 'km' && !names.has(vi) && !shared.has(vi)
      const oldLabel = vi === 'Ai còn nợ' || (file === 'settings/settings.tsx' && ['Đầu thư', 'Không gian làm việc'].includes(vi)) || (file.startsWith('yes/') && /đồng ý/i.test(vi))
      const existing = allowance && allowance[0].test(vi) && ++known <= allowance[1]
      if ((retired.test(vi) && !existing) || oldLabel || /[a-z][.-][a-z]/i.test(prose) || untranslated) errors.add(file + ' ' + vi)
    }
    const dictionaries = new Map<string, ESTree.Node>()
    new Visitor({
      VariableDeclarator(node) {
        if (node.id.type === 'Identifier' && ['EN', 'VI'].includes(node.id.name) && node.init) dictionaries.set(node.id.name, node.init)
      },
      CallExpression(node) {
        if (node.callee.type === 'Identifier' && /^(words|say|t)$/.test(node.callee.name)) check(node.arguments[0], node.arguments[1])
      },
      ObjectExpression(node) {
        const fields = entries(node)
        check(fields.get('en'), fields.get('vi'))
      },
      ArrayExpression(node) {
        if (node.elements.length === 2 && /^(watch\/remedies|order-rules\/say|vn-einvoice\/tax-registry)\.ts$/.test(file)) check(node.elements[0] ?? undefined, node.elements[1] ?? undefined)
      },
    }).visit(parseSync(file, source).program)
    check(dictionaries.get('EN'), dictionaries.get('VI'))
  }
  expect(checked).toBeGreaterThan(1000)
  expect([...errors].sort()).toEqual([])
})
