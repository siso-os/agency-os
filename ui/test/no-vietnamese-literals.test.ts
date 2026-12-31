// The kit's default words belong in the typed VI/EN catalog, including accessible names.
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseAst } from 'rolldown/parseAst'
import { describe, expect, it } from 'vitest'

const sourceRoot = fileURLToPath(new URL('../src/', import.meta.url))
const vietnamese = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/iu
// Exact source file + exact proper name/example only. Never exempt a component or a whole sentence.
const allowlist = [
  { file: 'catalogue.ts', text: 'Nguyễn', reason: 'Proper surname demonstrating accent-insensitive search in developer metadata.' },
] as const

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    if (['i18n', '__fixtures__', 'fixtures'].includes(entry.name)) return []
    const name = path.join(dir, entry.name)
    return entry.isDirectory() ? files(name) : /\.[cm]?[jt]sx?$/.test(name) ? [name] : []
  })
}

// Every string literal (code, types and JSX attributes), template chunk and JSX text, parsed (TypeScript 7 ships no
// JS API, so the parser is oxc's, through rolldown, which vitest already brings). Comments are not nodes.
type Node = { type?: string; start?: number; value?: unknown }
function violations(file: string, code: string): string[] {
  const ast = parseAst(code, { lang: /[jt]sx$/.test(file) ? 'tsx' : 'ts' })
  const found: string[] = []
  const line = (offset: number) => code.slice(0, offset).split('\n').length
  function visit(node: unknown) {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach(visit)
    const n = node as Node
    const raw = n.type === 'Literal' && typeof n.value === 'string' ? n.value
      : n.type === 'JSXText' && typeof n.value === 'string' ? n.value
      : n.type === 'TemplateElement' ? (n.value as { cooked?: string | null; raw: string }).cooked ?? (n.value as { raw: string }).raw
      : null
    if (raw !== null) {
      let text = raw.normalize('NFC')
      for (const allowed of allowlist) if (allowed.file === file) text = text.replaceAll(allowed.text, '')
      if (vietnamese.test(text)) found.push(`${file}:${line(n.start ?? 0)}: ${raw.trim()}`)
    }
    for (const [key, child] of Object.entries(n)) if (key !== 'parent') visit(child)
  }
  visit(ast)
  return found
}

describe('kit source words', () => {
  it('has no Vietnamese literals or JSX text outside the catalog and reasoned proper-name allowlist', () => {
    expect(files(sourceRoot).flatMap((file) => violations(path.relative(sourceRoot, file), readFileSync(file, 'utf8')))).toEqual([])
  })

  it('catches strings, JSX text, interpolated templates and escaped accents, but ignores comments', () => {
    const code = '// Chọn ngày\nconst a = "Chọn ngày", b = `Tuần ${1}`, c = "\\u0110óng"; const jsx = <p>Thử lại</p>'
    expect(violations('sample.tsx', code)).toHaveLength(4)
    expect(violations('catalogue.ts', 'const example = "Nguyễn"')).toEqual([])
    expect(violations('component.tsx', 'const label = "Nguyễn"')).toHaveLength(1)
  })
})
