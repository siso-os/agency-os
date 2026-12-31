// origin: siso build. The caret goes to a step once it is on the page.
export const focusStep = (n: number) => { requestAnimationFrame(() => { const line = document.querySelector<HTMLInputElement>(`.ws-steps [data-step='${n}']`); line?.focus() }) }
