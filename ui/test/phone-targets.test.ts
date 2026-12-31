// A finger's 44 px on a phone, by width as well as by pointer. The kit's phone rule is a width (tokens/default.css
// grows the control heights under `@media (max-width: 640px)`), and a page checker's tab at 390 px has a fine pointer, so
// a touch-only size rule (`@media (pointer: coarse)` alone) left the bell 36 px there. Each touch rule carries both
// conditions; the search field's input takes the shell's whole height and its clear button is 44 px under 640 px.
// Read from the CSS files by this file's own path: jsdom does not lay out.
import { readFileSync, readdirSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { buttonVariants } from '../src/button/button.tsx'

const src = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src')
const read = (file: string) => readFileSync(path.join(src, file), 'utf8')
const BOTH = '@media (pointer: coarse), (max-width: 640px)'
/** The body of the first `{ ... }` block after `at`, braces balanced. */
function block(css: string, at: number): string {
  const open = css.indexOf('{', at)
  let depth = 0
  for (let i = open; i < css.length; i++) {
    if (css[i] === '{') depth++
    else if (css[i] === '}' && --depth === 0) return css.slice(open + 1, i)
  }
  return ''
}

describe('tap targets on a phone', () => {
  it.each([
    ['notification-bell/notification-bell.css', /\.nb-trigger\s*\{\s*width:\s*44px;\s*height:\s*44px;\s*\}/],
    ['agent-run/agent-run.css', /\.ar-row\s*\{\s*min-height:\s*44px;\s*\}\s*\.ar-link\s*\{\s*min-height:\s*44px;\s*\}/],
    ['ai-answer/ai-answer.css', /\.aa-icon\s*\{\s*width:\s*44px;\s*height:\s*44px;\s*\}\s*\.aa-chip,\s*\.aa-link\s*\{\s*min-height:\s*44px;\s*\}/],
  ])('%s sizes for touch on a coarse pointer or at 640 px and under', (file, rule) => {
    const css = read(file)
    const at = css.indexOf(BOTH)
    expect(at).toBeGreaterThan(-1)
    expect(block(css, at)).toMatch(rule)
  })

  // xs and sm (and their icons) stayed 24 and 28 px under 640 px, and a partner's page check failed 51 of 86 pages on
  // them (15 Nov). Every size is now at least 44 px each way there: the page check measures the button's own box.
  it('makes every Button size at least 44 px each way under 640 px and leaves every size as it was above', () => {
    type Size = NonNullable<NonNullable<Parameters<typeof buttonVariants>[0]>['size']>
    const classes = (size?: Size) => buttonVariants(size === undefined ? {} : { size }).split(/\s+/)
    const text = [['default', 'h-8'], ['xs', 'h-6'], ['sm', 'h-7'], ['lg', 'h-9']] as const
    const icons = [['icon', 'size-8'], ['icon-xs', 'size-6'], ['icon-sm', 'size-7'], ['icon-lg', 'size-9']] as const
    for (const [size, wide] of text) {
      expect(classes(size), size).toContain(wide)
      expect(classes(size).filter((c) => c.startsWith('max-sm:')).sort(), size).toEqual(['max-sm:h-11', 'max-sm:min-w-11'])
    }
    for (const [size, wide] of icons) {
      expect(classes(size), size).toContain(wide)
      expect(classes(size).filter((c) => c.startsWith('max-sm:')), size).toEqual(['max-sm:size-11'])
    }
    expect(classes(undefined)).toEqual(classes('default'))
    // The small sizes keep their own type and padding: only the box grows.
    expect(classes('xs')).toContain('text-xs')
    expect(classes('sm')).toContain('text-[0.8rem]')
  })

  it('leaves no rule in ui/src (outside arc/ and kbd/) on a coarse pointer alone', () => {
    const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? (['arc', 'kbd'].includes(e.name) && dir === src ? [] : walk(path.join(dir, e.name))) : [path.join(dir, e.name)])
    const alone = walk(src).filter((f) => f.endsWith('.css'))
      .flatMap((f) => [...readFileSync(f, 'utf8').matchAll(/@media\s*([^{]*)\{/g)]
        .filter(([, query]) => /pointer:\s*coarse/.test(query!) && !/max-width:\s*640px/.test(query!))
        .map(([q]) => `${path.relative(src, f)}: ${q}`))
    expect(alone).toEqual([])
  })

  // The search-select's input was its 20 px line and its clear button 22 px at laptop size (a partner's page check, 15 Nov).
  it("gives the search-select's input the control's whole height, and its clear button 24 px, 44 px under 640 px", () => {
    const tsx = read('search-select/search-select.tsx')
    expect(tsx).toMatch(/<input\s+ref=\{inputRef\}\s+id=\{controlId\}\s+className="kit-ss-input"/)
    expect(tsx).toMatch(/className=\{`\$\{styles\.clear\} kit-ss-clear`\}/)
    const css = read('search-select/search-select.css')
    const input = css.match(/\n\.kit-ss \.kit-ss-input\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(input).toMatch(/align-self:\s*stretch/)
    expect(input).toMatch(/box-sizing:\s*border-box/)
    expect(input).toMatch(/margin-block:\s*-1px/)
    const laptop = css.match(/\n\.kit-ss \.kit-ss-clear\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(laptop).toMatch(/width:\s*24px/)
    expect(laptop).toMatch(/height:\s*24px/)
    const phone = block(css, css.indexOf('@media (max-width: 640px)'))
    const clear = phone.match(/\.kit-ss \.kit-ss-clear\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(clear).toMatch(/width:\s*44px/)
    expect(clear).toMatch(/height:\s*44px/)
    // Over the control's 1 px border top and bottom, so the 44 px control does not grow.
    expect(clear).toMatch(/margin:\s*-1px -8px/)
    expect(clear).toMatch(/border:\s*10px solid transparent/)
    // The control it sits in is the kit's control height, which is 44 px under 640 px.
    expect(read('arc/combobox/combobox.module.css')).toMatch(/\.control\s*\{[^}]*min-height:\s*var\(--sys-control-md\)/)
  })

  it("gives the search field's input the shell's whole height, and its clear button 44 px under 640 px", () => {
    const css = read('toolbar/toolbar.css')
    const input = css.match(/\n\.kit-search input\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(input).toMatch(/align-self:\s*stretch/)
    expect(input).toMatch(/margin-block:\s*-1px/)
    // The shell is unchanged: the control height, 1 px border.
    expect(css).toMatch(/\.kit-search\s*\{[^}]*min-height:\s*var\(--sys-control-md\);[^}]*border:\s*1px solid/)
    const phone = block(css, css.indexOf('@media (max-width: 640px)'))
    const clear = phone.match(/\.kit-search-clear\s*\{([^}]*)\}/)?.[1] ?? ''
    expect(clear).toMatch(/width:\s*44px/)
    expect(clear).toMatch(/height:\s*44px/)
    // Inside the shell: over its 1 px border top and bottom and its 8 px right padding, so the shell grows neither way.
    expect(clear).toMatch(/margin:\s*-1px -9px -1px 0/)
  })
})
