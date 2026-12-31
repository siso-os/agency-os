// The sheets block's Excel input contract: which cell types an Excel import may carry.
export const EXCEL_CELL_TYPES = new Set(['text', 'longText', 'number', 'currency', 'percent']);
export function isFormulaCell(value: unknown): value is { formula: string } {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value)
    && Object.keys(value).length === 1 && typeof (value as { formula?: unknown }).formula === 'string');
}
export function excelProblem(expression: string): string | null {
  if (!expression.startsWith('=') || expression.length < 2 || expression.length > 4000) return 'needs an Excel formula starting with = (2–4000 characters)';
  // Cross-workbook links are not part of this block's permission boundary.
  if (expression.includes('[') || expression.includes(']')) return 'external workbooks and structured references are not supported';
  return null;
}
export function columnLetter(index: number): string {
  let result = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) result = String.fromCharCode(65 + (n - 1) % 26) + result;
  return result;
}
