// origin: siso build. What arranging Home says, in both languages.
import { words } from '../base/words.ts'

export const useArrangeWords = words(
  {
    home: 'Arrange Home', move: 'Move {name}', how: 'Arrow keys move it. Shift and an arrow key change its width. Delete puts it away.', width: 'Width of {name}', half: 'Small', wide: 'Wide', full: 'Full',
    away: 'Put {name} away', at: '{name}, place {n} of {all}', wider: '{name}, {width}', gone: '{name} is put away', out: 'Put {name} on Home', tray: 'Put away', none: 'Everything is on your Home. Drag a card here to put it away.', nothing: 'Nothing in it today',
    trayHow: 'Press one, or drag it to its place.', here: 'Let go to put it away', bring: 'Bring it here to put it away', undo: 'Undo', again: 'Start again', share: 'Make this everybody’s Home', shared: 'This is everybody’s Home now', sharedLine: 'Whoever arranged their own keeps it.', fresh: 'Home is as it was made', later: 'Home has cards to arrange as soon as there is something in your business.',
  },
  {
    home: 'Sắp xếp Trang chủ', move: 'Di chuyển {name}', how: 'Phím mũi tên để di chuyển. Shift và phím mũi tên để đổi độ rộng. Delete để cất đi.', width: 'Độ rộng của {name}', half: 'Nhỏ', wide: 'Rộng', full: 'Hết hàng',
    away: 'Cất {name}', at: '{name}, vị trí {n} trên {all}', wider: '{name}, {width}', gone: 'Đã cất {name}', out: 'Đưa {name} ra Trang chủ', tray: 'Đã cất', none: 'Mọi thứ đang ở Trang chủ. Kéo một thẻ vào đây để cất đi.', nothing: 'Hôm nay chưa có gì',
    trayHow: 'Bấm một thẻ, hoặc kéo ra chỗ của nó.', here: 'Thả ra để cất đi', bring: 'Kéo vào đây để cất đi', undo: 'Hoàn tác', again: 'Làm lại từ đầu', share: 'Đặt làm Trang chủ của mọi người', shared: 'Đây là Trang chủ của mọi người', sharedLine: 'Ai đã tự sắp xếp thì vẫn giữ cách của mình.', fresh: 'Trang chủ đã về như ban đầu', later: 'Trang chủ sẽ có thẻ để sắp xếp ngay khi doanh nghiệp có dữ liệu.',
  },
)
/** Puts what is meant into a sentence. */
export const say = (line: string, said: Record<string, string | number>) => line.replace(/\{(\w+)\}/g, (_, name: string) => String(said[name] ?? ''))
