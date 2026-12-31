/// <reference types="node" />
// origin: siso build. One photo opened on a thread of its own (`server/photos.ts`): a file from a stranger can take long or fall over there, and nobody else notices.
import { parentPort, workerData } from 'node:worker_threads'
import { fit, small, type Codes } from './open.ts'

const { bytes, side, edge, wide, codes, most } = workerData as { bytes: Uint8Array; side: number; edge: number; /** The whole of it, this wide, as a file. */ wide?: number; codes: Codes; most: number }
parentPort!.postMessage(await (wide ? fit(bytes, wide, codes, most) : small(bytes, side, edge, codes, most)))
