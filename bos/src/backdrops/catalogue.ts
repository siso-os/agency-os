// origin: siso build. The backdrops parts' entries in the bank's catalogue. Plain data and erasable types only.
import type { BankEntry } from '../core/entry.ts'

export const BACKDROPS_ENTRIES: BankEntry[] = [
  {
    id: 'backdrop',
    name: 'Backdrop',
    job: 'backdrops',
    summary: 'Fills any box behind its content with one of eighteen look-coloured drawn grounds, a picture with automatic 4.5:1 scrim sampling, or a plain surface.',
    use_when: ['Putting a distinct atmosphere behind a sign-in screen, cover band, workspace header or empty state', 'Letting a person upload a photo while guaranteeing readable ink contrast via data-side'],
    avoid_when: ['Inside dense data table cells or form rows where pure surface clarity matters more'],
    origin: 'siso build; motifs informed by hyperblur:mesh-gradient, hyperblur:light-rays, hyperblur:ripple-grid, kokonutui:background-paths (MIT), rewritten on --sys roles',
    files: ['bos/src/backdrops/backdrop.tsx', 'bos/src/backdrops/drawn-grounds.tsx', 'bos/src/backdrops/scrim.ts', 'bos/src/backdrops/types.ts', 'bos/src/backdrops/backdrops.css'],
  },
  {
    id: 'backdrop-picker',
    name: 'BackdropPicker',
    job: 'backdrops',
    summary: 'Lets a person pick a drawn ground, a kit picture, or upload/paste/link their own image with a draggable focus point, dim, blur, motion toggle, live page preview, and reset to automatic.',
    use_when: ['Workspace appearance settings', 'Profile cover customisation'],
    avoid_when: ['Read-only guest screens that cannot save preferences'],
    origin: 'siso build; layout informed by s7ui:desktop-patterns and the voice scene picker idea, rebuilt on @siso-blocks/ui Tabs, Input and Button',
    files: ['bos/src/backdrops/backdrop-picker.tsx', 'bos/src/backdrops/auto-backdrop.ts', 'bos/src/backdrops/backdrops.css'],
  },
  {
    id: 'greeting-banner',
    name: 'GreetingBanner',
    job: 'backdrops',
    summary: 'Wide home or profile cover band pairing a backdrop with one greeting line, the person avatar, and an optional action; folds to a slim horizontal line on phones.',
    use_when: ['Top of a workspace home page', 'Member or account profile cover'],
    avoid_when: ['Inside narrow side drawers or stacked lists'],
    origin: 'siso build, composing Backdrop, Avatar and Face',
    files: ['bos/src/backdrops/greeting-banner.tsx', 'bos/src/backdrops/backdrops.css'],
  },
  {
    id: 'empty-ground',
    name: 'EmptyGround',
    job: 'backdrops',
    summary: 'Quiet architectural drawn ground for an empty screen or a printed cover, with an optional Scene drawing, headline, note, action and stamp.',
    use_when: ['First-run empty workspace views', 'Printable proposal or report cover pages'],
    avoid_when: ['Active inline validation errors inside a form'],
    origin: 'siso build, composing Backdrop and Scene',
    files: ['bos/src/backdrops/empty-ground.tsx', 'bos/src/backdrops/backdrops.css'],
  },
]
