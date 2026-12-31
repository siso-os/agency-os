// A page can use one file from a module without depending on all its other pages.
import { existsSync, readFileSync } from 'node:fs'
import { join, posix } from 'node:path'
import { importsOf } from '../module.mjs'

export function list(value, known) {
  if (value === undefined) return
  const names = [...new Set(value.split(',').map((name) => name.trim()))]
  for (const name of names) if (!known.includes(name)) throw new Error(`Unknown "${name}". Choose from ${known.join(', ')}`)
  return names
}

/** Follow the actual page entries, including lazy imports and styles. Keep the graph finite even across cycles. */
export function affected(pages, changed, src) {
  const local = (file) => file.replace(/^bos\/workspace\/src\//, '')
  const entries = new Map(pages.map(({ place, file }) => [place, local(file)]))
  const all = (shared) => ({ pages: [...entries.keys()], shared })
  const files = changed.filter((path) => !/(^|\/)(unit\.json|unit-notes\/[^/]+\.json|[^/]+\.md)$/.test(path))
  const shared = files.find((file) => !file.startsWith('src/') || !file.slice(4).includes('/') || /^src\/(base|sample|shell)\//.test(file))
  if (shared) return all(shared)
  const touched = new Set(files.map((file) => file.slice(4)))
  if (!touched.size) return { pages: [] }
  const children = (file, frame = false) => {
    if (!/\.(tsx?|m?js|css)$/.test(file) || !existsSync(join(src, file))) return []
    const source = readFileSync(join(src, file), 'utf8').replace(/^import type .*$/gm, '')
    // Registering the routes and unopened popovers does not draw them in the common frame.
    const code = frame ? source.replace(/\bimport\s*\(/g, '(') : source
    return importsOf(code).filter(({ to }) => to.startsWith('.')).map(({ to }) => posix.join(posix.dirname(file), to))
      .filter((path) => !path.startsWith('../') && path !== 'all.tsx' && path !== 'pages.tsx')
  }
  const frame = new Set(['os.tsx'])
  for (const file of frame) {
    if (touched.has(file)) return all('src/' + file)
    for (const child of children(file, true)) frame.add(child)
  }
  const users = new Map(), queue = new Set(entries.values())
  for (const file of queue) for (const child of children(file)) {
    if (!users.has(child)) users.set(child, new Set())
    users.get(child).add(file)
    queue.add(child)
  }
  // A file reached only through the shell or a registry, or a deleted import, has no safe narrower scope.
  for (const file of touched) if (!queue.has(file)) return all('src/' + file)
  for (const file of touched) for (const user of users.get(file) ?? []) touched.add(user)
  const found = [...entries].filter(([, entry]) => touched.has(entry)).map(([place]) => place)
  return found.length === pages.length ? all(files[0]) : { pages: found }
}
