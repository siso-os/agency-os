/** So many milliseconds of waiting, for what the page does a moment later. */
export const aMoment = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))
