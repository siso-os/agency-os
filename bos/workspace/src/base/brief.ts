// origin: siso build. How much of what somebody typed is read for its meaning. Nobody writes a longer line by hand, and a reader that looks back
// over its words would hold everybody up on a page full of one sign.
export const BRIEF = 2_000
export const brief = (text: string, most = BRIEF) => (text.length > most ? text.slice(0, most) : text)
