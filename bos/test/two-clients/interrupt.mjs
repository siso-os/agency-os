// Stop the real CLI immediately after it writes the first app file, without a timing race.
import fs from 'node:fs'
import { syncBuiltinESMExports } from 'node:module'
import { sep } from 'node:path'

const copy = fs.cpSync
let stopped = false
fs.cpSync = (from, to, ...options) => {
  const result = copy(from, to, ...options)
  if (!stopped && to.startsWith(process.argv[2] + sep)) {
    stopped = true
    process.kill(process.pid, 'SIGTERM')
  }
  return result
}
syncBuiltinESMExports()
