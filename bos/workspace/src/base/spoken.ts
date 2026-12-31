// origin: siso build. A function written out as text, to run in a page of its own.
// Some builders name every inner function through a helper of theirs, `__name`, that is not in that page: it comes along, doing nothing.
export const spoken = (run: (...given: never[]) => unknown): string => { const text = run.toString(); return text.includes('__name(') ? `((__name)=>(${text}))((it)=>it)` : `(${text})` }
