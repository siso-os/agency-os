// origin: siso build. Words of the charts, Vietnamese and English.
export const chartsVi = {
  'plot.more': 'Còn {count} dòng nữa', 'plot.first': '{shown} mục đầu trong {count}', 'plot.last': '{shown} mục cuối trong {count}', 'plot.others': '{count} mục khác', 'plot.whole': 'tất cả', 'plot.none': 'Chưa có số để vẽ', 'plot.rest': 'Còn lại',
  'plot.low': 'Một phần tư dưới', 'plot.usual': 'Thường gặp', 'plot.high': 'Một phần tư trên', 'plot.open': 'Mở cửa', 'plot.top': 'Cao nhất', 'plot.bottom': 'Thấp nhất', 'plot.close': 'Đóng cửa',
}
export const chartsEn: Record<keyof typeof chartsVi, string> = {
  'plot.more': '{count} more rows', 'plot.first': 'First {shown} of {count}', 'plot.last': 'Last {shown} of {count}', 'plot.others': '{count} others', 'plot.whole': 'in all', 'plot.none': 'No figures to draw yet', 'plot.rest': 'The rest',
  'plot.low': 'Lower quarter', 'plot.usual': 'Usual', 'plot.high': 'Upper quarter', 'plot.open': 'Opened', 'plot.top': 'Highest', 'plot.bottom': 'Lowest', 'plot.close': 'Closed',
}
