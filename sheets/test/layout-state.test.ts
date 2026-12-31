import { expect, it } from 'vitest';
import { readyLayout } from '../web/layout-state.ts';
import { sheetSavedViewStateSchema, type SheetColumn } from '../src/contracts/sheets.ts';
const columns = [{ key: 'name', type: 'text' }, { key: 'status', type: 'select' }, { key: 'owner', type: 'select' }, { key: 'due', type: 'date' }] as SheetColumn[];
it('first Kanban and old saved Kanban views select a valid field; calendar selects a date', () => {
  expect(readyLayout(sheetSavedViewStateSchema.parse({ layout: 'kanban' }), columns).stackBy).toBe('status');
  expect(readyLayout(sheetSavedViewStateSchema.parse({ layout: 'kanban', stackBy: 'deleted' }), columns).stackBy).toBe('status');
  expect(readyLayout(sheetSavedViewStateSchema.parse({ layout: 'calendar' }), columns).dateField).toBe('due');
});
it('preserves an explicit valid choice and filters; without a suitable field the view stays configurable', () => {
  const state = sheetSavedViewStateSchema.parse({ layout: 'kanban', stackBy: 'owner', filters: [{ fieldKey: 'name', operator: 'contains', value: 'Cửa hàng' }] });
  expect(readyLayout(state, columns)).toEqual(state);
  expect(readyLayout(state, columns.slice(0,1)).stackBy).toBeNull();
});
