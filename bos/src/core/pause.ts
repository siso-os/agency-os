// origin: siso build. A made-up server's wait, for the demos: they show what a part does while it saves.
export const pause = (ms: number) => new Promise<void>((next) => { setTimeout(next, ms) })
