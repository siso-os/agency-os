/// <reference types="node" />
// origin: siso build. Every line this process prints is read once more before it is printed, whoever prints it: ours, a block's, a package's.
import { inspect } from 'node:util'
import { safely } from './say.ts'

/** Gives how to stop it. What was printed as a thing is written out first, with all that hangs on it. */
export function mind(to: Pick<Console, 'log' | 'info' | 'warn' | 'error'> = console): () => void {
  const had = { log: to.log, info: to.info, warn: to.warn, error: to.error }
  for (const name of Object.keys(had) as (keyof typeof had)[]) to[name] = (...said: unknown[]) => { had[name].call(to, said.map((one) => safely(typeof one === 'string' ? one : inspect(one, { depth: 4 }))).join(' ')) }
  return () => { Object.assign(to, had) }
}
