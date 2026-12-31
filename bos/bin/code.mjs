// origin: siso build. A part's made-up props written back as the code that would draw it, short enough to read: for the door (parts.mjs) and the showroom.

const isValidElement = (value) => typeof value === 'object' && value !== null && '$$typeof' in value
const key = (name) => (/^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name))
function said(value, depth, room) {
  if (typeof value === 'string' && /^(https?:\/\/[^/]+)?\/?(assets|src|@fs)\/.*\.(webp|png|jpe?g|svg|avif)$/.test(value.replace(/\?.*$/, ''))) return `'${value.replace(/^.*\//, '').replace(/-[\w-]{8}(?=\.\w+$)/, '')}'`
  if (typeof value === 'string') return value.startsWith('data:') || value.length > 140 ? `'${value.slice(0, 48).replaceAll("'", "\\'")}…'` : `'${value.replaceAll('\\', '\\\\').replaceAll("'", "\\'").replaceAll('\n', '\\n')}'`
  if (value === null || typeof value === 'number' || typeof value === 'boolean' || value === undefined) return String(value)
  if (typeof value === 'function') return '() => {}'
  if (isValidElement(value)) return '<Icon />'
  if (value instanceof Date) return `new Date('${value.toISOString()}')`
  if (value instanceof Set || value instanceof Map) return `new ${value.constructor.name}([…])`
  const pad = '  '.repeat(depth + 1), end = '  '.repeat(depth)
  if (Array.isArray(value)) {
    const some = value.slice(0, depth > 1 ? 1 : 2).map((one) => said(one, depth + 1, room)), more = value.length > some.length ? ['…'] : [], flat = `[${[...some, ...more].join(', ')}]`
    return flat.length < room && !flat.includes('\n') ? flat : `[\n${[...some, ...(more.length ? [`// …${value.length - some.length} more`] : [])].map((one) => `${pad}${one}${one.startsWith('//') ? '' : ','}`).join('\n')}\n${end}]`
  }
  const rows = Object.entries(value).filter(([, one]) => one !== undefined).map(([name, one]) => `${key(name)}: ${said(one, depth + 1, room)}`), flat = `{ ${rows.join(', ')} }`
  return flat.length < room && !flat.includes('\n') ? flat : `{\n${rows.map((one) => `${pad}${one},`).join('\n')}\n${end}}`
}
/** @param {string} name @param {object} props @param {string} [from] @returns {string} */
export function codeOf(name, props, from = '@siso-blocks/bos') {
  const rows = Object.entries(props).filter(([, value]) => value !== undefined).map(([prop, value]) => {
    if (value === true) return prop
    if (typeof value === 'string' && !/['"\n\\{]/.test(value) && value.length < 90) return `${prop}="${value}"`
    return `${prop}={${said(value, 1, 110)}}`
  })
  const one = `<${name} ${rows.join(' ')} />`
  return `import { ${name} } from '${from}'\n\n${one.length < 90 && !one.includes('\n') ? one.replace('  ', ' ') : `<${name}\n${rows.map((row) => `  ${row}`).join('\n')}\n/>`}`
}
