#!/usr/bin/env node
// origin: siso build. Codemod (siso how 37): routes workspace imports of `@siso-blocks/ui` through the shared
// `@siso-blocks/bos/ui` door so any shared primitive (Dialog, Button, Input, Table, etc.) can be swapped in one place.
// Only `.tsx`: a `.ts` file draws nothing, and the server reads many of them in plain Node, where the door's own `.tsx` parts cannot load.
//   node bos/bin/codemod-shared-ui.mjs            dry run
//   node bos/bin/codemod-shared-ui.mjs --write    apply changes
import { readFileSync, readdirSync, realpathSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(HERE, '../workspace/src')
const IS_TEST = /(?:^|\/)(?:__tests__|test)\/|\.(?:test|spec)\.[cm]?[jt]sx?$/

function walk(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || entry.name === 'node_modules' || entry.name === 'unit-notes') continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walk(full, out)
    else if (entry.name.endsWith('.tsx')) out.push(full)
  }
  return out
}

export function rewriteUiImports(source) {
  return source.replace(
    /(\b(?:from|import)\s*\(?\s*)(['"])(@[a-z-]+-blocks\/)ui\2/g,
    (_, lead, quote, scope) => `${lead}${quote}${scope}bos/ui${quote}`,
  )
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const write = process.argv.includes('--write')
  const files = walk(ROOT).sort()
  let changed = 0
  for (const full of files) {
    const rel = relative(ROOT, full).replace(/\\/g, '/')
    if (IS_TEST.test(rel)) continue
    const was = readFileSync(full, 'utf8')
    const now = rewriteUiImports(was)
    if (now !== was) {
      changed += 1
      if (write) writeFileSync(full, now)
    }
  }
  console.log(`${changed} workspace files ${write ? 'rewritten' : 'would be rewritten'} from @siso-blocks/ui -> @siso-blocks/bos/ui.`)
}
