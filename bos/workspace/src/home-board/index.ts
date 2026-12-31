// origin: own build. Public door for the workspace Home widget-board engine and controls.
import { lazy } from 'react'
export {
  HOME_WIDGET_CATALOG,
  activeHomeWidgets,
  clearHomeBoardLayout,
  createHomeBoardStore,
  getHomeWidgetDefinition,
  homeBoardStorageKey,
  homeWidgetTitle,
  isDefaultHomeBoardLayout,
  isWidgetAllowed,
  loadHomeBoardLayout,
  moveWidget,
  parseHomeBoardLayout,
  resetHomeBoardLayout,
  resolveHomeBoardLayout,
  saveHomeBoardLayout,
  serializeHomeBoardLayout,
  setWidgetSpan,
  toBoardLayout,
  toggleWidgetVisibility,
  type HomeBoardContext,
  type HomeBoardLang,
  type HomeBoardLayout,
  type HomeBoardScope,
  type HomeBoardWidgetState,
  type HomeWidgetDefinition,
  type HomeWidgetDirection,
  type HomeWidgetId,
  type HomeWidgetSpan,
} from './engine.ts'
export { HomeBoardToggle, type HomeBoardToggleProps } from './controls.tsx'
export { useHomeBoard } from './use-board.ts'
export { arrange, arrangement, giveRoom, stepBack, useArrangement, useArranging, useRoom, type HomeBoardNow } from './store.ts'
export { say, useArrangeWords } from './arrange-words.ts'
export { calm } from './hands.ts'
/** What is laid over the cards while somebody arranges, fetched when they do. */
export const Arrange = lazy(() => import('./arrange.tsx'))
