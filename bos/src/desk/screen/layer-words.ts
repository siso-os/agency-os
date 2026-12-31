// origin: kit build. The layer's own words, Vietnamese and English: a refusal, a table's column filters, "Lọc" and "…", a
// switch. Nothing here names a shop (the shop's words are ./words.ts), so the layer goes to another project as it is.
import { defineCatalog, translator, useT, type Messages } from '@siso-blocks/ui'

const vi = {
  'refusal.title': "Màn hình này không dành cho vai trò của bạn.",
  'refusal.titlePart': "Mục này không dành cho vai trò của bạn.",
  'refusal.why': "Nếu bạn cần dùng, nhờ chủ mở cho vai trò của bạn.",
  'refusal.back': "Về Hôm nay",
  'refusal.retry': "Thử lại",
  'dt.filters': "Lọc theo cột",
  'more.filter': "Lọc",
  'more.more': "Thêm",
  'dt.filtersN': "Lọc theo cột ({n})",
  'dt.panel': "Bộ lọc theo cột",
  'dt.clear': "Xoá lọc",
  'dt.from': "từ",
  'dt.to': "đến",
  'dt.min': "Từ",
  'dt.max': "Đến",
  'dt.blank': "(trống)",
  'dt.contains': "Có chứa…",
  'dt.remove': "Bỏ lọc cột {col}",
  'switch.on': "Bật",
  'switch.off': "Tắt",
}

const en: Messages<typeof vi> = {
  'refusal.title': "This screen is not for your role.",
  'refusal.titlePart': "This part is not for your role.",
  'refusal.why': "If you need it, ask the owner to open it for your role.",
  'refusal.back': "Back to Today",
  'refusal.retry': "Try again",
  'dt.filters': "Filter by column",
  'more.filter': "Filter",
  'more.more': "More",
  'dt.filtersN': "Filter by column ({n})",
  'dt.panel': "Column filters",
  'dt.clear': "Clear filters",
  'dt.from': "from",
  'dt.to': "to",
  'dt.min': "From",
  'dt.max': "To",
  'dt.blank': "(blank)",
  'dt.contains': "Contains…",
  'dt.remove': "Remove the {col} filter",
  'switch.on': "On",
  'switch.off': "Off",
}

export const LAYER_MESSAGES = defineCatalog(vi, en)
export type LayerKey = Extract<keyof typeof vi, string>

/** Outside React: reads the page's language at call time. */
export const layerT = translator(LAYER_MESSAGES)
/** In a component: re-renders on a language switch. */
export const useLayerT = () => useT(LAYER_MESSAGES)
