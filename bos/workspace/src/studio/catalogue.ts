// origin: siso build. Timeline track layout, 17 caption presets, 6 colour filters, strength settings,
// and inspector field descriptors for Studio. Colours come from the look by tone.
import type { EditKind, EditSource, EditStrength, EditTrack } from './edit-types.ts'

export const TRACKS: { id: EditTrack; name: string; vi: string; lanes: number[] }[] = [
  { id: 'text', name: 'Words', vi: 'Chữ', lanes: [28] },
  { id: 'fx', name: 'Effects', vi: 'Hiệu ứng', lanes: [24, 24] },
  { id: 'look', name: 'Colour', vi: 'Màu', lanes: [24, 24] },
  { id: 'video', name: 'Film', vi: 'Hình', lanes: [60] },
  { id: 'audio', name: 'Sound', vi: 'Âm thanh', lanes: [34, 26] },
]
export const TRACK_GAP = 6

export const KINDS: Record<EditKind, { track: EditTrack; lane: number; tone: string; label: string; vi: string }> = {
  clip: { track: 'video', lane: 0, tone: 'neutral', label: 'Video clip', vi: 'Đoạn phim' },
  caption: { track: 'text', lane: 0, tone: 'action', label: 'Caption', vi: 'Phụ đề' },
  question: { track: 'text', lane: 0, tone: 'action', label: 'Question box', vi: 'Hộp câu hỏi' },
  zoom: { track: 'fx', lane: 0, tone: 'info', label: 'Punch-in', vi: 'Phóng cận' },
  pulse: { track: 'fx', lane: 0, tone: 'info', label: 'Zoom pulse', vi: 'Nhịp phóng' },
  emoji: { track: 'fx', lane: 1, tone: 'live', label: 'Sticker pop', vi: 'Nhãn bật' },
  graphic: { track: 'look', lane: 0, tone: 'warn', label: 'Graphic', vi: 'Đồ hoạ' },
  filter: { track: 'look', lane: 1, tone: 'warn', label: 'Filter', vi: 'Bộ lọc' },
  music: { track: 'audio', lane: 0, tone: 'money', label: 'Music', vi: 'Nhạc nền' },
  sfx: { track: 'audio', lane: 1, tone: 'money', label: 'Sound effect', vi: 'Tiếng động' },
}

export const SOURCE_LABEL: Record<EditSource, string> = { ref: 'Example', auto: 'Machine', you: 'You' }
export const SOURCE_LABEL_VI: Record<EditSource, string> = { ref: 'Mẫu', auto: 'Máy', you: 'Bạn' }
export const SOURCE_NAME: Record<EditSource, string> = {
  ref: 'From the example',
  auto: 'Added by the machine',
  you: 'Added or changed by you',
}
export const SOURCE_NAME_VI: Record<EditSource, string> = {
  ref: 'Từ bản mẫu',
  auto: 'Máy tự thêm',
  you: 'Bạn thêm hoặc sửa',
}
export const SOURCE_TONE: Record<EditSource, 'info' | 'warn' | 'ok'> = { ref: 'info', auto: 'warn', you: 'ok' }

export const STRENGTHS: { k: EditStrength; label: string; vi: string; f: number; d: string; dVi: string }[] = [
  { k: 'off', label: 'Off', vi: 'Tắt', f: 0, d: 'Hide machine extras. Example and look stay.', dVi: 'Ẩn phần máy tự thêm. Bản mẫu và màu vẫn giữ.' },
  { k: 'minimal', label: 'Minimal', vi: 'Nhẹ', f: 0.5, d: 'Half strength.', dVi: 'Mức nhẹ, một nửa.' },
  { k: 'more', label: 'More', vi: 'Vừa', f: 1, d: 'As the plan sets them.', dVi: 'Đúng theo kế hoạch.' },
  { k: 'bold', label: 'Bold', vi: 'Mạnh', f: 1.5, d: '1.5× strength.', dVi: 'Mạnh gấp rưỡi.' },
]

export interface CapStyle {
  name: string; d: string; ff: string; fw: number; sz: number; col: string; hi: string
  box?: string; pill?: boolean; bar?: boolean; st?: number; sh?: boolean; glow?: string; up?: boolean; low?: boolean; y?: number; ref?: boolean
}

export const CAPSTY: Record<string, CapStyle> = {
  cyanbox: { name: 'Cyan box', d: 'Cyan box, dark caps', ref: true, ff: 'Inter', fw: 800, sz: 6.2, col: '#050505', hi: '#050505', box: '#3fe3f2', up: true },
  green: { name: 'Bold green caps', d: 'White caps, green highlights', ff: 'Inter', fw: 800, sz: 7.4, col: '#ffffff', hi: '#48f07a', st: 1, up: true },
  pinkpop: { name: 'Pink pop', d: 'White caps, pink highlights', ff: 'Inter', fw: 800, sz: 7.4, col: '#ffffff', hi: '#ff61a6', st: 1, up: true },
  yellowbold: { name: 'Bold yellow', d: 'Heavy white, yellow highlights', ff: 'Inter', fw: 800, sz: 8, col: '#ffffff', hi: '#FFD60A', st: 1.4, up: true },
  classic: { name: 'Short classic', d: 'White with crisp dark outline', ff: 'Inter', fw: 700, sz: 6.4, col: '#ffffff', hi: '#ffffff', st: 0.9 },
  quiet: { name: 'Quiet white', d: 'Plain white, thin outline', ff: 'Inter', fw: 500, sz: 5.6, col: '#ffffff', hi: '#ffffff', st: 0.4 },
  toptitle: { name: 'Top headline', d: 'Tall caps, stroke and shadow', ff: 'Inter', fw: 800, sz: 9.2, col: '#ffffff', hi: '#ffffff', st: 1.3, sh: true, up: true, y: 16 },
  boxq: { name: 'Boxed question', d: 'Dark words on a white box', ff: 'Inter', fw: 600, sz: 5.6, col: '#000000', hi: '#000000', box: '#ffffff', y: 30 },
  pill: { name: 'Pill subtitle', d: 'White words on a dark pill', ff: 'Inter', fw: 500, sz: 4.8, col: '#ffffff', hi: '#ffffff', box: '#1A1A1A', pill: true, y: 80 },
  neon: { name: 'Neon glow', d: 'Hot pink with soft glow', ff: 'Inter', fw: 800, sz: 7, col: '#FF2D7A', hi: '#FB5607', glow: '#FF006E', up: true },
  orange: { name: 'Orange stripe', d: 'Full-width warm bar', ff: 'Inter', fw: 800, sz: 6, col: '#ffffff', hi: '#ffffff', box: '#FF6B35', bar: true, up: true },
  typew: { name: 'Typewriter', d: 'Mono, typed look', ff: 'monospace', fw: 700, sz: 5.4, col: '#E8E8E8', hi: '#ffffff', sh: true },
  soft: { name: 'Soft lowercase', d: 'Light, quiet, low down', ff: 'Inter', fw: 400, sz: 5.8, col: '#E4E4E4', hi: '#ffffff', sh: true, low: true, y: 78 },
  twotone: { name: 'Two-tone keyword', d: 'Black on white, pink highlight', ff: 'Inter', fw: 800, sz: 6, col: '#000000', hi: '#FF1493', box: 'rgba(255,255,255,.93)', up: true },
  script: { name: 'Warm serif', d: 'Cream italic, soft shadow', ff: 'Georgia', fw: 400, sz: 7, col: '#F2E2C8', hi: '#ffffff', sh: true },
  clean: { name: 'Clean explainer', d: 'Small white sentence case, teal accent', ff: 'Inter', fw: 700, sz: 4.4, col: '#ffffff', hi: '#29C4DC', sh: true, y: 72 },
  cleantitle: { name: 'Clean hook title', d: 'Top title, second line accented', ff: 'Inter', fw: 800, sz: 6, col: '#ffffff', hi: '#29C4DC', sh: true, y: 20 },
}

export const DEFAULT_KEYWORDS = ['NEW', 'NOW', 'TIP', 'SAVE', 'WATCH', 'FIRST']

export const FILTERS: Record<string, { label: string; vi: string; css: (k: number) => string }> = {
  natural: { label: 'Natural', vi: 'Tự nhiên', css: () => 'none' },
  warm: { label: 'Warm', vi: 'Ấm', css: (k) => `sepia(${(0.3 * k).toFixed(2)}) saturate(${(1 + 0.2 * k).toFixed(2)}) hue-rotate(${(-10 * k).toFixed(1)}deg) brightness(${(1 + 0.04 * k).toFixed(2)})` },
  vivid: { label: 'Vivid', vi: 'Tươi', css: (k) => `saturate(${(1 + 0.6 * k).toFixed(2)}) contrast(${(1 + 0.1 * k).toFixed(2)})` },
  cool: { label: 'Cool', vi: 'Lạnh', css: (k) => `hue-rotate(${(12 * k).toFixed(1)}deg) saturate(${(1 + 0.1 * k).toFixed(2)}) brightness(1.02)` },
  bw: { label: 'B&W', vi: 'Đen trắng', css: (k) => `grayscale(${k.toFixed(2)})` },
  film: { label: 'Film', vi: 'Phim cũ', css: (k) => `sepia(${(0.18 * k).toFixed(2)}) contrast(${(1 + 0.12 * k).toFixed(2)}) saturate(${(1 - 0.1 * k).toFixed(2)})` },
}

export type FieldSpec =
  | { k: string; label: string; vi: string; type: 'range'; min: number; max: number; step?: number; unit?: string; def?: number }
  | { k: string; label: string; vi: string; type: 'select'; options: [string, string][] }

export const FIELDS: Partial<Record<EditKind, FieldSpec[]>> = {
  zoom: [
    { k: 'from', label: 'Start zoom', vi: 'Độ phóng đầu', type: 'range', min: 100, max: 150, unit: '%', def: 100 },
    { k: 'to', label: 'End zoom', vi: 'Độ phóng cuối', type: 'range', min: 100, max: 160, unit: '%', def: 112 },
    { k: 'ease', label: 'Easing', vi: 'Chuyển nhịp', type: 'select', options: [['snap', 'Snap'], ['smooth', 'Smooth']] },
  ],
  pulse: [{ k: 'amount', label: 'Strength', vi: 'Độ mạnh', type: 'range', min: 0, max: 20, unit: '%', def: 6 }],
  emoji: [
    { k: 'size', label: 'Size', vi: 'Cỡ', type: 'range', min: 10, max: 40, unit: '%', def: 22 },
    { k: 'x', label: 'Across', vi: 'Ngang', type: 'range', min: 0, max: 100, unit: '%', def: 50 },
    { k: 'y', label: 'Down', vi: 'Dọc', type: 'range', min: 0, max: 100, unit: '%', def: 30 },
  ],
  graphic: [
    { k: 'x', label: 'Across', vi: 'Ngang', type: 'range', min: 0, max: 80, unit: '%', def: 10 },
    { k: 'y', label: 'Down', vi: 'Dọc', type: 'range', min: 0, max: 90, unit: '%', def: 20 },
    { k: 'w', label: 'Width', vi: 'Rộng', type: 'range', min: 20, max: 90, unit: '%', def: 80 },
  ],
  filter: [
    { k: 'name', label: 'Look', vi: 'Màu', type: 'select', options: Object.entries(FILTERS).map(([k, v]) => [k, v.label] as [string, string]) },
    { k: 'intensity', label: 'Strength', vi: 'Độ mạnh', type: 'range', min: 0, max: 100, unit: '%', def: 60 },
  ],
  sfx: [{ k: 'vol', label: 'Volume', vi: 'Âm lượng', type: 'range', min: 0, max: 100, unit: '%', def: 100 }],
  music: [{ k: 'vol', label: 'Volume', vi: 'Âm lượng', type: 'range', min: 0, max: 100, unit: '%', def: 80 }],
  clip: [{ k: 'vol', label: 'Take sound', vi: 'Tiếng gốc', type: 'range', min: 0, max: 100, unit: '%', def: 100 }],
  caption: [
    { k: 'size', label: 'Size', vi: 'Cỡ', type: 'range', min: 50, max: 150, unit: '%', def: 100 },
    { k: 'y', label: 'Height', vi: 'Vị trí dọc', type: 'range', min: 10, max: 92, unit: '%', def: 74 },
  ],
  question: [
    { k: 'size', label: 'Size', vi: 'Cỡ', type: 'range', min: 50, max: 150, unit: '%', def: 100 },
    { k: 'y', label: 'Height', vi: 'Vị trí dọc', type: 'range', min: 10, max: 92, unit: '%', def: 28 },
  ],
}

export const FPS = 30

export const mmss = (t: number) => `${Math.floor(Math.max(0, t) / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, '0')}`
export const timecode = (t: number) => {
  const v = Math.max(0, t)
  const s = Math.floor(v)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}.${String(Math.floor((v - s) * 100)).padStart(2, '0')}`
}
