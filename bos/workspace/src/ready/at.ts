// origin: siso build. The addresses of what stands in a ready-made business. Small, for pages that only have to know whose it is.
export const PRE = 'ready.'
/** The business an address is in: "ready.salon.3" is in the salon. */
export const readyOf = (id: string | undefined) => (id?.startsWith(PRE) ? id.split('.')[1] : undefined)
