/** Stands in for your server while you look at the part. */
export const wait = (ms: number) => new Promise<void>((next) => { setTimeout(next, ms); });
