// What the tests of the desk (desk-*.test.ts) draw with: the kit, with the desk's own versions of the names both have.
export * from '@siso-blocks/ui'
export * from '../src/desk/index.ts'
export {
  CommandPalette, ConfirmDialog, DataTable, Drawer, FilterMenu, MoreMenu, PageHead, SearchSelect, Sheet, StatBand, Switch, TabPanel, Tabs, ToastProvider, type SwitchProps,
} from '../src/desk/index.ts'
export { initials } from '../src/parts/cells.tsx'
export { createUseLoad, type LoadResult } from '../src/desk/screen/load.tsx'
export { REFUSAL_CLASS, REFUSED_PAGE_CSS } from '../src/desk/screen/refusal.tsx'
