// Select a usable layout field when opening a layout for the first time, including old saved views.
import type { SheetColumn, SheetSavedViewState } from '../src/contracts/sheets.ts';
export function readyLayout(state: SheetSavedViewState, columns: SheetColumn[]): SheetSavedViewState {
  const field = (key: string | null, types: string[]) => columns.find(c => c.key === key && types.includes(c.type))?.key
    ?? columns.find(c => types.includes(c.type))?.key ?? null;
  return { ...state,
    stackBy: state.layout === 'kanban' ? field(state.stackBy, ['select']) : state.stackBy,
    dateField: state.layout === 'calendar' ? field(state.dateField, ['date', 'dateTime', 'createdTime', 'lastModifiedTime']) : state.dateField,
    coverField: state.layout === 'gallery' ? field(state.coverField, ['attachment']) : state.coverField,
  };
}
