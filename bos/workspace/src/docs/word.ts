// origin: siso build. A Word file as HTML: its headings, lists, tables, links, pictures and what is bold. A .docx is a zip with XML in it, and a
// browser reads both by itself.
import { address, safe } from './html.ts'

/** The files in a zip by name, each unpacked when it is asked for. */
async function unzip(file: Blob, most: number): Promise<(name: string) => Promise<Uint8Array<ArrayBuffer> | null>> {
  if (file.size > 20_000_000) throw new Error('Word file too big')
  const bytes = new Uint8Array(await file.arrayBuffer()), view = new DataView(bytes.buffer), found = new Map<string, { at: number; long: number; size: number; method: number }>()
  let end = bytes.length - 22; while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end -= 1
  if (end < 0) throw new Error('not a zip')
  let total = 0
  if (view.getUint16(end + 10, true) > 20_000) throw new Error('too many Word parts')
  for (let at = view.getUint32(end + 16, true), n = view.getUint16(end + 10, true); n > 0 && view.getUint32(at, true) === 0x02014b50; n -= 1) {
    const size = view.getUint32(at + 24, true), name = view.getUint16(at + 28, true)
    total += size
    if (total > most) throw new Error('Word file too big when opened')
    found.set(new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + name)), { at: view.getUint32(at + 42, true), long: view.getUint32(at + 20, true), size, method: view.getUint16(at + 10, true) })
    at += 46 + name + view.getUint16(at + 30, true) + view.getUint16(at + 32, true)
  }
  return async (name) => {
    const one = found.get(name); if (!one) return null
    const from = one.at + 30 + view.getUint16(one.at + 26, true) + view.getUint16(one.at + 28, true)
    if (from + one.long > bytes.length) throw new Error('invalid Word part size')
    if (one.method === 0 && one.long === one.size) return bytes.subarray(from, from + one.long)
    if (one.method !== 8) throw new Error('invalid Word part size or compression')
    // The directory is only a claim. Never buffer more than that, even for a single image.
    const out = new Uint8Array(one.size), reader = file.slice(from, from + one.long).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
    let used = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      if (used + value.length > out.length) { void reader.cancel(); throw new Error('invalid Word part size') }
      out.set(value, used); used += value.length
    }
    if (used !== out.length) throw new Error('invalid Word part size')
    return out
  }
}
const all = (on: Element | Document, name: string) => [...on.getElementsByTagName(name)], own = (on: Element | undefined, name: string) => (on ? [...on.children].find((one) => one.tagName === name) : undefined), val = (on: Element | undefined) => on?.getAttribute('w:val') ?? ''
const isOn = (props: Element | undefined, name: string) => { const one = own(props, name); return !!one && !['0', 'false', 'none'].includes(val(one)) }
const KINDS: Record<string, string> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' }

export async function wordHtml(file: Blob, most = 20_000_000): Promise<string> {
  const open = await unzip(file, most), read = async (name: string) => { const raw = await open(name); return raw ? new DOMParser().parseFromString(new TextDecoder().decode(raw), 'text/xml') : null }
  const page = await read('word/document.xml'), styles = await read('word/styles.xml'), lists = await read('word/numbering.xml'), rels = await read('word/_rels/document.xml.rels')
  if (!page) throw new Error('not a Word file')
  const to = new Map((rels ? all(rels, 'Relationship') : []).map((one) => [one.getAttribute('Id'), one.getAttribute('Target') ?? ''])), pictures = new Map<string, string>()
  for (const target of new Set(to.values())) { const type = KINDS[/\.(\w+)$/.exec(target)?.[1]?.toLowerCase() ?? '']; const raw = type && target.startsWith('media/') ? await open(`word/${target}`) : null; if (raw && type) pictures.set(target, `data:${type};base64,${btoa(Array.from(raw, (one) => String.fromCharCode(one)).join(''))}`) }
  const headings = new Map((styles ? all(styles, 'w:style') : []).flatMap((one): [string, number][] => { const name = val(own(one, 'w:name')).toLowerCase(), said = /^heading (\d)$/.exec(name), level = said ? Number(said[1]) : name === 'title' ? 1 : 0; return level ? [[one.getAttribute('w:styleId') ?? '', level]] : [] }))
  const shapes = new Map((lists ? all(lists, 'w:abstractNum') : []).map((one) => [one.getAttribute('w:abstractNumId'), all(one, 'w:lvl').map((level) => val(own(level, 'w:numFmt')))])), kinds = new Map((lists ? all(lists, 'w:num') : []).map((one) => [one.getAttribute('w:numId'), shapes.get(val(own(one, 'w:abstractNumId'))) ?? []]))
  const run = (one: Element): string => {
    const props = own(one, 'w:rPr'), words = [...one.children].map((bit) => (bit.tagName === 'w:t' ? safe(bit.textContent) : bit.tagName === 'w:tab' ? ' ' : bit.tagName === 'w:br' ? (bit.getAttribute('w:type') === 'page' ? '' : '<br>') : bit.tagName === 'w:drawing' ? all(bit, 'a:blip').map((blip) => pictures.get(to.get(blip.getAttribute('r:embed')) ?? '')).filter(Boolean).map((src) => `<img src="${src}">`).join('') : '')).join('')
    return words && ([['w:b', 'strong'], ['w:i', 'em'], ['w:u', 'u'], ['w:strike', 's']] as const).reduce((inside, [mark, tag]) => (isOn(props, mark) ? `<${tag}>${inside}</${tag}>` : inside), words)
  }
  const line = (one: Element): string => [...one.children].map((bit) => {
    if (bit.tagName === 'w:r') return run(bit)
    if (bit.tagName === 'w:hyperlink') {
      const url = address(to.get(bit.getAttribute('r:id'))), label = line(bit)
      return url ? `<a href="${safe(url)}">${label}</a>` : label
    }
    return ['w:ins', 'w:smartTag', 'w:sdt', 'w:sdtContent'].includes(bit.tagName) ? line(bit) : ''
  }).join('')
  const body = (on: Element): string => {
    let out = ''; const open: string[] = [], shut = (deep: number) => { while (open.length > deep) out += `</li></${open.pop()}>` }
    for (const one of on.children) {
      if (one.tagName === 'w:tbl') { shut(0); out += `<table>${[...one.children].filter((row) => row.tagName === 'w:tr').map((row) => `<tr>${[...row.children].filter((cell) => cell.tagName === 'w:tc').map((cell) => `<td>${[...cell.children].filter((bit) => bit.tagName === 'w:p').map(line).join('<br>')}</td>`).join('')}</tr>`).join('')}</table>`; continue }
      if (one.tagName === 'w:sdt') { shut(0); const inside = own(one, 'w:sdtContent'); if (inside) out += body(inside); continue }
      if (one.tagName !== 'w:p') continue
      const props = own(one, 'w:pPr'), level = headings.get(val(own(props, 'w:pStyle'))), number = own(props, 'w:numPr'), words = line(one), id = val(own(number, 'w:numId'))
      if (number && id !== '0' && !level) {
        const deep = Number(val(own(number, 'w:ilvl')) || 0), tag = (kinds.get(id)?.[deep] ?? 'bullet') === 'bullet' ? 'ul' : 'ol'
        if (open.length > deep + 1) shut(deep + 1); if (open.length === deep + 1 && open[deep] !== tag) shut(deep)
        if (open.length === deep + 1) out += '</li>'; while (open.length < deep + 1) { out += `<${tag}>`; open.push(tag); if (open.length < deep + 1) out += '<li>' }
        out += `<li>${words}`; continue
      }
      shut(0); if (level) out += words ? `<h${Math.min(level, 6)}>${words}</h${Math.min(level, 6)}>` : ''; else if (words) out += /^(<img [^>]*>)+$/.test(words) ? words : `<p>${words}</p>`
    }
    shut(0); return out
  }
  const inside = all(page, 'w:body')[0]; return inside ? body(inside) : ''
}
