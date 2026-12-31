// origin: siso build. The words of Client drive, in both languages.
import { words } from '../base/words.ts'
import type { DriveFile } from './kinds.ts'
import type { ClientDriveErrorCode } from './model.ts'

export const useT = words(
  {
    title: 'Client drive', tabNew: 'New', tabAll: 'All files', tabAway: 'Put away', add: 'Add files', folder: 'Folder', folderHelp: 'Leave it empty for the top. A folder in a folder: shoot/raw.', choose: 'Choose files',
    noClients: 'No clients yet', noClientsLine: 'Add a customer first: every drive belongs to one.', empty: 'Nothing here yet', emptyLine: 'Photos, clips and papers of this client. Only whoever may see the client sees them.', clear: 'You have looked at everything', clearLine: 'What comes in next stands here first.', nothingAway: 'Nothing is put away.',
    waits: 'new for you', file: 'File', state: 'State', size: 'Size', came: 'Came in', new: 'New', reviewed: 'Looked at', archived: 'Put away', by: 'From', kind: 'Kind', print: 'Fingerprint',
    unopened: 'Not opened in 48 hours', unopenedShort: 'Not opened', looked: 'I looked at it', lookedAll: 'I looked at all of it', away: 'Put it away', back: 'Bring it back', why: 'Why (if you like)', open: 'Open the file', seenBy: 'Looked at by {who}, {when}', awayBy: 'Put away by {who}, {when}', reason: 'Reason: {why}', preview: 'Preview', noPreview: 'No picture of this kind of file.', draft: 'Not looked at yet',
    added: '{n} file added|{n} files added', off: 'Files cannot be kept here right now.', gone: 'This file is not here', backTo: 'Back to client drive',
  },
  {
    title: 'Kho tệp khách', tabNew: 'Mới', tabAll: 'Tất cả tệp', tabAway: 'Đã cất', add: 'Thêm tệp', folder: 'Thư mục', folderHelp: 'Để trống nếu đặt ngoài cùng. Thư mục con ghi như: chup/goc.', choose: 'Chọn tệp',
    noClients: 'Chưa có khách hàng', noClientsLine: 'Hãy thêm khách trước: mỗi kho thuộc về một khách.', empty: 'Chưa có gì ở đây', emptyLine: 'Ảnh, video và giấy tờ của khách này. Chỉ người được xem khách mới thấy.', clear: 'Bạn đã xem hết', clearLine: 'Tệp mới đến sẽ hiện ở đây trước.', nothingAway: 'Chưa cất tệp nào.',
    waits: 'tệp mới với bạn', file: 'Tệp', state: 'Trạng thái', size: 'Dung lượng', came: 'Ngày nhận', new: 'Mới', reviewed: 'Đã xem', archived: 'Đã cất', by: 'Người gửi', kind: 'Loại', print: 'Mã kiểm tra',
    unopened: 'Quá 48 giờ chưa mở', unopenedShort: 'Chưa mở', looked: 'Tôi đã xem', lookedAll: 'Tôi đã xem hết', away: 'Cất đi', back: 'Lấy lại', why: 'Lý do (nếu có)', open: 'Mở tệp', seenBy: '{who} đã xem, {when}', awayBy: '{who} đã cất, {when}', reason: 'Lý do: {why}', preview: 'Xem trước', noPreview: 'Loại tệp này không có ảnh xem trước.', draft: 'Chưa xem',
    added: 'Đã thêm {n} tệp|Đã thêm {n} tệp', off: 'Hiện chưa lưu được tệp ở đây.', gone: 'Không có tệp này', backTo: 'Về kho tệp khách',
  },
)
export const TONE_OF = { new: 'info', reviewed: 'ok', archived: 'quiet' } as const satisfies Record<DriveFile['state'], string>
const EN: Partial<Record<ClientDriveErrorCode, string>> = { INVALID_MIME: 'This drive takes pictures, video, sound and PDF.', FILE_TOO_LARGE: 'That file is too large.', INVALID_FILE_SIZE: 'That file is empty.', DUPLICATE_ITEM_ID: 'That very file is here already.', PATH_ALREADY_EXISTS: 'A file with that name lies there already.', UNSAFE_PATH: 'That folder name does not work. Use letters, numbers and dashes.', INVALID_STATE_TRANSITION: 'Somebody was quicker. Look again.' }
const VI: Partial<Record<ClientDriveErrorCode, string>> = { INVALID_MIME: 'Kho này nhận ảnh, video, âm thanh và PDF.', FILE_TOO_LARGE: 'Tệp này quá lớn.', INVALID_FILE_SIZE: 'Tệp này trống.', DUPLICATE_ITEM_ID: 'Tệp này đã có ở đây.', PATH_ALREADY_EXISTS: 'Ở đó đã có tệp cùng tên.', UNSAFE_PATH: 'Tên thư mục không dùng được. Hãy dùng chữ, số và gạch nối.', INVALID_STATE_TRANSITION: 'Có người vừa xử lý tệp này. Hãy xem lại.' }
export const wrongSays = (code: ClientDriveErrorCode, vi: boolean) => (vi ? VI : EN)[code] ?? (vi ? 'Chưa nhận được tệp này.' : 'That file could not be taken in.')
