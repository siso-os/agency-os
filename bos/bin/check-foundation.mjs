// Run the gates from the exact bundle installed in this app, after verifying both published files.
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const { files } = JSON.parse(readFileSync('.upstream-graft.json', 'utf8')).modules.foundation
for (const path of ['packages/foundation.js', 'packages/foundation.d.ts']) {
  if (createHash('sha256').update(readFileSync(path)).digest('hex') !== files[path]) throw Error('The installed foundation changed: ' + path)
}
const { checkFoundation } = await import(pathToFileURL(resolve('packages/foundation.js')).href)
const passed = checkFoundation()
if (!passed.length) throw Error('No foundation checks were found')
console.log('Passed', passed.join(', '))
