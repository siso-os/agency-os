// origin: siso build. The words of Room automations, in both languages.
import { words } from '../base/words.ts'
import type { RoomAutomationErrorCode, RoomStatus } from './model.ts'

/** A client and the room, or the one name where both have the same. */
export const placeSays = (client: string, room: string | undefined) => (room === client ? client : `${client} · ${room ?? '–'}`)
export const useT = words(
  {
    title: 'Room automations', tabRules: 'Automations', tabRooms: 'Client rooms', add: 'New automation', giveRoom: 'Give a room to a client',
    empty: 'Nothing speaks by itself yet', emptyLine: 'Let a client’s room hear when a new file is in or a post is out. It only ever speaks in that client’s own room.', noRooms: 'First a room', noRoomsLine: 'Each room belongs to one client. Give one to a client, or make a new one.',
    rule: 'Automation', client: 'Client', room: 'Room', when: 'When', state: 'State', said: 'Said', on: 'On', off: 'Off', times: '{n} time|{n} times',
    'file.new': 'A new file is in their drive', 'post.out': 'A post of theirs is out', 'by.hand': 'Somebody presses the button',
    name: 'Name', words: 'What it says', wordsHelp: '{name} is the file or the post, {link} is the link to the post.', most: 'At most, in an hour', save: 'Save', make: 'Set it up', needs: 'Pick the room, give it a name and say what it says.', saved: 'Saved', first: 'Hello! A new file is ready for you: {name}',
    say: 'Say it now', spoke: 'Said in the room', turnOn: 'Turn on', turnOff: 'Turn off', remove: 'Take it out', would: 'It would say', past: 'What it said', nothing: 'It has not said anything yet.', toRoom: 'Open the room',
    pickRoom: 'One of your rooms', newRoom: 'Make a new room', give: 'Give it', onlyMine: 'You see rooms you stand in.', active: 'Open', archived: 'Put away', locked: 'Quiet', lock: 'Keep it quiet', unlock: 'Let it hear again', gone: 'This automation is not here', back: 'Back to automations',
  },
  {
    title: 'Tin tự gửi vào phòng', tabRules: 'Tin tự gửi', tabRooms: 'Phòng của khách', add: 'Tạo tin tự gửi', giveRoom: 'Gắn phòng với khách',
    empty: 'Chưa có tin tự gửi nào', emptyLine: 'Phòng của khách tự nhận tin khi có tệp mới hoặc bài đã lên. Tin chỉ vào đúng phòng của khách đó.', noRooms: 'Cần có phòng trước', noRoomsLine: 'Mỗi phòng thuộc về một khách. Hãy gắn một phòng với khách, hoặc tạo phòng mới.',
    rule: 'Tin tự gửi', client: 'Khách hàng', room: 'Phòng', when: 'Khi nào', state: 'Trạng thái', said: 'Đã gửi', on: 'Đang bật', off: 'Đang tắt', times: '{n} lần|{n} lần',
    'file.new': 'Có tệp mới trong kho của khách', 'post.out': 'Bài của khách đã lên', 'by.hand': 'Có người bấm nút',
    name: 'Tên', words: 'Nội dung tin', wordsHelp: '{name} là tên tệp hoặc bài, {link} là đường dẫn tới bài.', most: 'Nhiều nhất mỗi giờ', save: 'Lưu', make: 'Tạo', needs: 'Chọn phòng, đặt tên và ghi nội dung tin.', saved: 'Đã lưu', first: 'Chào bạn! Có tệp mới dành cho bạn: {name}',
    say: 'Gửi ngay', spoke: 'Đã gửi vào phòng', turnOn: 'Bật', turnOff: 'Tắt', remove: 'Bỏ', would: 'Tin sẽ gửi', past: 'Những tin đã gửi', nothing: 'Chưa gửi tin nào.', toRoom: 'Mở phòng',
    pickRoom: 'Một phòng của bạn', newRoom: 'Tạo phòng mới', give: 'Gắn', onlyMine: 'Bạn chỉ thấy phòng mà mình có mặt.', active: 'Đang mở', archived: 'Đã cất', locked: 'Đang im', lock: 'Cho im', unlock: 'Nhận tin lại', gone: 'Không có tin tự gửi này', back: 'Về danh sách tin tự gửi',
  },
)
export const ROOM_TONE = { active: 'ok', locked: 'warn', archived: 'quiet' } as const satisfies Record<RoomStatus, string>
const EN: Partial<Record<RoomAutomationErrorCode, string>> = { CROSS_CLIENT_ROOM_FORBIDDEN: 'That room belongs to another client.', CROSS_CLIENT_EVENT_FORBIDDEN: 'That is about another client.', ROOM_LOCKED: 'That room is kept quiet for now.', ROOM_ARCHIVED: 'That room is put away.', ROOM_NOT_FOUND: 'That room has no client yet.', DUPLICATE_ROOM_ID: 'That room has a client already.', RATE_LIMITED: 'It has said enough for this hour.', RULE_DISABLED: 'It is turned off.', IDEMPOTENCY_CONFLICT: 'It said that already.', INVALID_RULE_CONFIG: 'Between 1 and 1,000 times an hour.', INVALID_PAYLOAD: 'It needs something to say.' }
const VI: Partial<Record<RoomAutomationErrorCode, string>> = { CROSS_CLIENT_ROOM_FORBIDDEN: 'Phòng này thuộc khách khác.', CROSS_CLIENT_EVENT_FORBIDDEN: 'Việc này thuộc khách khác.', ROOM_LOCKED: 'Phòng này đang được để im.', ROOM_ARCHIVED: 'Phòng này đã cất.', ROOM_NOT_FOUND: 'Phòng này chưa gắn với khách nào.', DUPLICATE_ROOM_ID: 'Phòng này đã gắn với một khách.', RATE_LIMITED: 'Giờ này đã gửi đủ số tin.', RULE_DISABLED: 'Tin này đang tắt.', IDEMPOTENCY_CONFLICT: 'Tin này đã gửi rồi.', INVALID_RULE_CONFIG: 'Từ 1 đến 1.000 tin mỗi giờ.', INVALID_PAYLOAD: 'Hãy ghi nội dung tin.' }
export const wrongSays = (code: RoomAutomationErrorCode, vi: boolean) => (vi ? VI : EN)[code] ?? (vi ? 'Còn chỗ chưa điền đúng. Hãy xem lại.' : 'Something is not filled in right. Look at it again.')
