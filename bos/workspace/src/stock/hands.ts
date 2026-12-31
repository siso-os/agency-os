// origin: siso build. The line somebody works on stays where they see it, and a link is followed before what it did is counted.
export const keepInView = (list: HTMLElement | null, key: string | undefined) => { if (list && key && list.scrollHeight > list.clientHeight + 8) requestAnimationFrame(() => list.querySelector(`[data-key="${CSS.escape(key)}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })) }
export const afterwards = (run: () => void) => setTimeout(run, 0)
