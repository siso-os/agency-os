// The formula bar's words, in the kit's typed VI/EN catalog (Vietnamese is the kit's default locale).
import type { Messages } from '@siso-blocks/ui/i18n';
const vi = {
  formula: 'Công thức hoặc giá trị',
  selectCell: 'Chọn một ô để xem công thức',
  save: 'Lưu',
  formulaHelp: 'Bắt đầu bằng = · SUM, IF, XLOOKUP, SUMIFS · Dòng 1 là dòng dữ liệu đầu tiên; địa chỉ theo thứ tự đã lưu.',
  expression: 'Công thức: =SUM(B1:B10) hoặc =ROUND({Giá vốn}/(1-{Biên}),0)',
  format: 'Định dạng số',
  number: 'Số',
  vnd: 'Đồng Việt Nam (₫)',
  percent: 'Phần trăm (%)',
  grid: 'Bảng dữ liệu',
  sheets: 'Bảng tính',
};
const en: Messages<typeof vi> = {
  formula: 'Formula or value',
  selectCell: 'Select a cell to view its formula',
  save: 'Save',
  formulaHelp: 'Start with = · SUM, IF, XLOOKUP, SUMIFS · Row 1 is the first data row; addresses follow saved order.',
  expression: 'Formula: =SUM(B1:B10) or =ROUND({Cost}/(1-{Margin}),0)',
  format: 'Number format',
  number: 'Number',
  vnd: 'Vietnamese đồng (₫)',
  percent: 'Percent (%)',
  grid: 'Data grid',
  sheets: 'Sheets',
};
export const messages = { vi, en };
