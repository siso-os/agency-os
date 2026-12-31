import { stripDiacritics } from '../../base/fold.ts'

// Each line names a value and the whole words or phrases that mean it.
// Brands always come from this workspace.
export const defaults = {
  brand: '',
  format: 'video=video,clip,phim\ncarousel=carousel,slideshow\nimage=image,photo,ảnh,hình\ntext=text,văn bản\nmessages=messages,messenger,tin nhắn\nconversions=conversion,conversions,chuyển đổi\nlead=lead,leads',
  audience: 'retargeting=retargeting,retarget,remarketing\nlookalike=lookalike,lal\ninterest=interest,new,targetnew\nbroad=broad,all,non,no target,notarget',
}
export type Dictionary = typeof defaults
export const normalize = (name: string) => stripDiacritics(name).toUpperCase().match(/[\p{L}\p{N}]+/gu)?.join(' ') ?? ''
const rules = (text: string) => text.split('\n').flatMap(line => {
  const [label, aliases] = line.split('=')
  const words = (aliases ?? label ?? '').split(',').map(normalize).filter(Boolean)
  return label?.trim() && words.length ? [{ label: label.trim(), words }] : []
})
export function validNames(input: Dictionary) {
  return (Object.keys(defaults) as (keyof Dictionary)[]).every(key => {
    const value = input[key]
    if (typeof value !== 'string' || value.length > 4000) return false
    const used = new Set<string>()
    for (const line of value.split('\n').filter(line => line.trim())) {
      const entry = rules(line)[0]
      if (line.split('=').length > 2 || !entry || entry.label.length > 60) return false
      for (const word of entry.words) { if (used.has(word)) return false; used.add(word) }
    }
    return true
  })
}
function calendar(text: string) {
  for (const token of text.split(' ')) {
    if (!/^\d{6}$/.test(token)) continue
    const date = '20' + token.slice(4) + '-' + token.slice(2,4) + '-' + token.slice(0,2)
    if (Number.isFinite(Date.parse(date)) && new Date(date).toISOString().startsWith(date)) return date
  }
  return null
}
export function naming(dictionary: Dictionary = defaults) {
  const brand = rules(dictionary.brand), format = rules(dictionary.format), audience = rules(dictionary.audience)
  const keywords = new Set([...brand, ...format, ...audience].flatMap(rule => rule.words))
  return (name: string) => {
    const clean = name.replace(/\s*\([^()]*\)\s*$/, ''), text = normalize(clean)
    const find = (list: typeof brand) => list.find(rule => rule.words.some(word => (' ' + text + ' ').includes(' ' + word + ' ')))?.label ?? null
    const parts = clean.split(/[_|–-]+/).map(one => one.trim()).filter(Boolean), tail = parts.at(-1) ?? '', key = normalize(tail)
    const angle = parts.length >= 3 && /\p{L}/u.test(key) && !keywords.has(key) && !key.split(' ').every(word => keywords.has(word) || /^\d+$/.test(word)) ? tail.slice(0,60) : null
    return { brand: find(brand), format: find(format), audience: find(audience), date: calendar(text), angle }
  }
}
