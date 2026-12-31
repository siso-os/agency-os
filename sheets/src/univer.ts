// origin: dream-num/univer 1.4.0 public headless/facade APIs (Apache-2.0); adapter authored for this block.
import { LocaleType, Univer, type ICellData, type IWorksheetData } from '@univerjs/core';
import { FUniver } from '@univerjs/core/facade';
import { FormulaDataModel, UniverFormulaEnginePlugin } from '@univerjs/engine-formula';
import { UniverSheetsPlugin } from '@univerjs/sheets';
import { UniverSheetsFormulaPlugin } from '@univerjs/sheets-formula';
import '@univerjs/engine-formula/facade';
import '@univerjs/sheets/facade';
import '@univerjs/sheets-formula/facade';
import type { SheetColumn, SheetRecord, SheetTable } from './contracts/sheets.ts';
import { columnLetter, isFormulaCell } from './contracts/excel.ts';
import { sheetValueText } from './contracts/sheet-fields.ts';
import { DEFAULT_CURRENCY } from './names.ts';

export type CalculationSheet = { table: SheetTable; records: SheetRecord[]; values: Record<string, unknown>[] };
function scalar(column: SheetColumn, value: unknown): string | number | boolean | null {
  if (value == null || isFormulaCell(value)) return null;
  if (column.type === 'currency' && typeof value === 'object') return Number((value as { amountMicros: number }).amountMicros) / 1_000_000;
  return typeof value === 'object' ? sheetValueText(column, value) : value as string | number | boolean;
}

/** Workbook row 1 is the first saved record (headers are not cells). Only caller-visible tables enter here. */
export async function calculateSheets(sheets: CalculationSheet[]): Promise<void> {
  const univer = new Univer({ locale: LocaleType.EN_US, locales: {} });
  try {
    univer.registerPlugin(UniverFormulaEnginePlugin);
    univer.registerPlugin(UniverSheetsPlugin);
    univer.registerPlugin(UniverSheetsFormulaPlugin);
    const api = FUniver.newAPI(univer);
    const snapshots: Record<string, Partial<IWorksheetData>> = {};
    const formulas = new Map<string, Map<number, Record<string, string>>>();
    for (const { table, records, values } of sheets) {
      const cellData: Record<number, Record<number, ICellData>> = {};
      const rowFormulas = new Map<number, Record<string, string>>();
      records.forEach((record, row) => {
        const cells: Record<number, ICellData> = {};
        table.columns.forEach((column, col) => {
          const stored = values[row]?.[column.key];
          const source = isFormulaCell(stored) ? stored.formula : column.type === 'formula' && column.config.expression?.startsWith('=') ? column.config.expression : null;
          if (source) {
            // Existing {Field label/key} syntax is useful for per-row business formulas, with Excel functions.
            const formula = source.replace(/\{([^}]+)\}/g, (_match, name: string) => {
              const index = table.columns.findIndex(c => c.key === name.trim() || c.label === name.trim());
              return index < 0 ? '#REF!' : `${columnLetter(index)}${isFormulaCell(stored) ? row + 1 : 1}`;
            });
            cells[col] = { f: !isFormulaCell(stored) && row > 0 ? api.getFormula().moveFormulaRefOffset(formula, 0, row) : formula };
            const raw = rowFormulas.get(row) ?? {};
            raw[column.key] = source;
            rowFormulas.set(row, raw);
          } else cells[col] = { v: scalar(column, record[column.key]) };
        });
        cellData[row] = cells;
      });
      snapshots[table.id] = { id: table.id, name: table.labelPlural, rowCount: Math.max(1, records.length), columnCount: Math.max(1, table.columns.length), cellData };
      formulas.set(table.id, rowFormulas);
    }
    const workbook = api.createWorkbook({ id: 'sheets-calculation', sheetOrder: sheets.map(s => s.table.id), sheets: snapshots });
    await api.getFormula().onCalculationResultApplied(10_000);
    const formulaData = univer.__getInjector().get(FormulaDataModel);
    for (const { table, records } of sheets) {
      const sheet = workbook.getSheetBySheetId(table.id)!;
      for (const [row, sources] of formulas.get(table.id)!) {
        const record = records[row]!;
        record._formulas = sources;
        for (const key of Object.keys(sources)) {
          const col = table.columns.findIndex(c => c.key === key);
          const column = table.columns[col]!;
          const value = formulaData.isCircularReference('sheets-calculation', table.id, row, col) ? '#CYCLE!' : sheet.getRange(row, col, 1, 1).getValue();
          if (column.type === 'currency' && typeof value === 'number') {
            const micros = Math.round(value * 1_000_000);
            record[key] = Number.isSafeInteger(micros) ? { amountMicros: micros, currencyCode: column.config.currencyCode ?? DEFAULT_CURRENCY } : '#NUM!';
          } else record[key] = value ?? null;
        }
      }
    }
  } finally {
    univer.dispose();
  }
}
