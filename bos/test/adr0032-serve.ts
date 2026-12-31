// One server lifetime per worker. A restart retains the SQLite file and signed sessions only.
import { once } from 'node:events'
import { createServer } from 'node:http'
import { parentPort, workerData } from 'node:worker_threads'
import { bare } from '../workspace/src/bare.ts'
import { hands } from '../workspace/src/hands/mcp.ts'
import { sqliteKeep } from '../workspace/src/server/keep.ts'
import { serve } from '../workspace/src/server/server.ts'

const { onNode } = await import('../workspace/src/server/start.ts')
const { dir, initial, copy, listen } = workerData
const keep = sqliteKeep(dir)
const os = await serve({ keep, hands, first: bare })
if (initial) {
  await keep.big!.ready()
  await os.overviewReady
}
if (!keep.big!.ftsReady()) throw Error('Search index missing after restart')
const server = createServer({ keepAliveTimeout: 120_000 }, onNode(os.fetch))
server.listen(listen, '127.0.0.1')
await once(server, 'listening')
const address = server.address()
if (!address || typeof address === 'string') throw Error('Missing HTTP listener')
const port = parentPort!
port.on('message', async command => {
  if (typeof command !== 'string') return port.postMessage(await os.link(command.link))
  if (command === 'backup') await keep.backup(copy)
  else if (command === 'figures') await os.overviewReady
  else if (command === 'close') {
    server.close()
    await os.close()
    port.close()
    return
  }
  port.postMessage(true)
})
port.postMessage('http://127.0.0.1:' + address.port)
