// origin: own build. Which shape a quest's sheet is cut in, picked by looking. A new shape needs its name here in both languages.
import { CutPick, type Cut } from '@siso-blocks/bos/papercut'
import { words } from '../base/words.ts'

const useT = words<Record<Cut | 'shape', string>>(
  { shape: 'What is cut out', heart: 'Heart', parcel: 'Present', board: 'List', bubble: 'Speech bubble', tick: 'Tick', sun: 'Sun', umbrella: 'Umbrella', plane: 'Paper plane', mic: 'Microphone', door: 'Door', key: 'Key', button: 'Button', star: 'Star', camera: 'Camera', shelf: 'Shelf', phone: 'Phone', chair: 'Chair', lamp: 'Lamp', vase: 'Vase' },
  { shape: 'Hình cắt trên giấy', heart: 'Trái tim', parcel: 'Hộp quà', board: 'Danh sách', bubble: 'Bong bóng lời', tick: 'Dấu tích', sun: 'Mặt trời', umbrella: 'Chiếc ô', plane: 'Máy bay giấy', mic: 'Micro', door: 'Cánh cửa', key: 'Chìa khóa', button: 'Cúc áo', star: 'Ngôi sao', camera: 'Máy ảnh', shelf: 'Kệ', phone: 'Điện thoại', chair: 'Cái ghế', lamp: 'Đèn', vase: 'Bình hoa' },
)
export function PickCut({ value, onPick }: { value: Cut; onPick: (to: Cut) => void }) { const { shape, ...names } = useT(); return <CutPick value={value} onPick={onPick} label={shape} names={names} /> }
