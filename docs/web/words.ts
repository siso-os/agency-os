// The docs screen's words, in the kit's typed VI/EN catalog (Vietnamese is the kit's default locale, so a host that
// asks for nothing reads what it read before). Every word the launcher, the reader, the editor's frame and the sign-in
// step show is here: a host that asks for English (<html lang="en">) gets no Vietnamese.
import { getLocale, makeT, type Messages, type Vars } from '@siso-blocks/ui'

const vi = {
  docs: 'Tài liệu', retry: 'Thử lại', untitled: 'Không có tiêu đề', allDocs: 'Tất cả tài liệu', checking: 'Đang kiểm tra…',
  listWhenRunning: 'Danh sách hiện khi AFFiNE chạy.', loadingDocs: 'Đang tải tài liệu…', docsFailed: 'Không tải được tài liệu.',
  noPagesYet: 'Chưa có trang nào.', list: 'Danh sách',
  affineNoAnswer: 'AFFiNE (máy chủ Tài liệu) chưa trả lời. Nó tự khởi động lại; thử lại sau ít phút.',
  badPath: 'Đường dẫn Tài liệu không hợp lệ. Chọn một trang trong danh sách.',
  about: 'Quy trình (SOP), ghi chú sản phẩm và nhà cung cấp, biên bản họp, bản tóm tắt do agent viết: một chỗ cho cả đội, trong không gian chung “{workspace}”. Đăng nhập bằng chính tài khoản {host}.',
  openDocs: 'Mở Tài liệu', affineNotReady: 'AFFiNE chưa sẵn sàng', lastIn: 'Lần vào gần nhất: {when}',
  notConfigured: 'Máy chủ này chưa bật Tài liệu: quản trị cần đặt DOCS_OIDC_CLIENT_SECRET và DOCS_AFFINE_ADMIN_PASSWORD rồi khởi động lại.',
  recent: 'Trang mới cập nhật', refresh: 'Làm mới', maybeStale: 'Danh sách có thể đã cũ: {message}', noPagesTitle: 'Chưa có trang nào',
  seedAbout: 'Tạo ba trang mẫu (bán hàng tại quầy, nhập hàng, kiểm kho) để đội xem cách viết một quy trình.',
  firstPageAbout: 'Tạo trang đầu tiên bên dưới, hoặc mở Tài liệu.', creating: 'Đang tạo…', seed: 'Tạo 3 trang mẫu',
  templates: 'Mẫu quy trình (SOP)', noTemplates: 'Máy chủ này chưa có mẫu nào.', templateGroup: 'Mẫu nhóm {group}',
  sections: '{count} mục: {list}', preview: 'Xem trước mẫu', source: 'Nguồn: {source}', newPageTitle: 'Tiêu đề trang mới',
  fromTemplate: 'Tạo trang từ mẫu', previewNow: 'Xem trước được ngay; tạo trang cần AFFiNE đang chạy.', newPage: 'Tạo trang',
  pageTitle: 'Tiêu đề trang', pageTitleExample: 'Ví dụ: Biên bản họp thứ Hai', agentTokens: 'Mã cho agent (chỉ đọc)',
  agentAbout: 'Agent đọc và tìm trang qua máy chủ MCP của AFFiNE. Muốn tạo hay sửa trang, agent dùng phiên đăng nhập nhân viên và các route JSON (API.md).',
  agentName: 'Tên agent', agentNameExample: 'Tên agent, ví dụ: Sales Agent', mint: 'Tạo mã (90 ngày)',
  tokenFor: 'Mã cho {name}: chỉ hiện một lần, chép ngay.', tokensWhenOn: 'Mã cho agent có khi máy chủ bật Tài liệu.',
  revokedAt: 'Đã thu hồi {when}', expires: 'Hết hạn {when} · tạo bởi {by}', revoke: 'Thu hồi', noTokens: 'Chưa có mã nào.',
  created: 'Đã tạo trang. Mở nó ở danh sách bên dưới.', createdFromTemplate: 'Đã tạo “{title}” từ mẫu. Mở nó ở danh sách bên trên.',
  cannotConnect: 'Không kết nối được', notSetUp: 'Chưa cấu hình', affineDown: 'AFFiNE chưa chạy', starting: 'Đang khởi tạo',
  running: 'Đang chạy', runningVersion: 'Đang chạy · AFFiNE {version}',
  newTab: 'Mở tab riêng', notLoaded: 'Chưa tải được sau 15 giây.', loading: 'Đang tải',
  missingReq: 'Thiếu mã yêu cầu đăng nhập. Mở lại Tài liệu.', signingIn: 'Đang đăng nhập Tài liệu bằng tài khoản {host}…',
  backToDocs: 'Về trang Tài liệu', editInAffine: 'Sửa trong AFFiNE', emptyDoc: 'Trang này chưa có chữ.',
  readDoc: 'Đọc {title}', docFailed: 'Không mở được trang này.',
}

const en: Messages<typeof vi> = {
  docs: 'Docs', retry: 'Try again', untitled: 'Untitled', allDocs: 'All docs', checking: 'Checking…',
  listWhenRunning: 'The list shows once AFFiNE is running.', loadingDocs: 'Loading docs…', docsFailed: 'Could not load the docs.',
  noPagesYet: 'No docs yet.', list: 'All docs',
  affineNoAnswer: 'AFFiNE (the docs server) is not answering. It restarts itself; try again in a few minutes.',
  badPath: 'That docs link is not valid. Pick a doc from the list.',
  about: 'Procedures (SOPs), product and supplier notes, meeting notes and agents’ summaries: one place for the whole team, in the shared workspace “{workspace}”. You sign in with your {host} account.',
  openDocs: 'Open the editor', affineNotReady: 'AFFiNE is not ready yet', lastIn: 'Last opened: {when}',
  notConfigured: 'Docs is not switched on here: an admin sets DOCS_OIDC_CLIENT_SECRET and DOCS_AFFINE_ADMIN_PASSWORD, then restarts.',
  recent: 'Recently updated', refresh: 'Refresh', maybeStale: 'The list may be out of date: {message}', noPagesTitle: 'No docs yet',
  seedAbout: 'Make three sample docs (selling at the counter, receiving stock, a stock count) so the team sees how a procedure is written.',
  firstPageAbout: 'Make the first doc below, or open the editor.', creating: 'Making…', seed: 'Make 3 sample docs',
  templates: 'Procedure templates (SOPs)', noTemplates: 'No templates on this server yet.', templateGroup: 'Templates: {group}',
  sections: '{count} sections: {list}', preview: 'Template preview', source: 'Source: {source}', newPageTitle: 'Title of the new doc',
  fromTemplate: 'Make a doc from this template', previewNow: 'You can preview now; making a doc needs AFFiNE running.', newPage: 'New doc',
  pageTitle: 'Doc title', pageTitleExample: 'For example: Monday meeting notes', agentTokens: 'Agent keys (read only)',
  agentAbout: 'Agents read and search docs through AFFiNE’s MCP server. To make or change a doc, an agent uses a staff session and the JSON routes (API.md).',
  agentName: 'Agent name', agentNameExample: 'Agent name, for example: Sales Agent', mint: 'Make a key (90 days)',
  tokenFor: 'Key for {name}: shown once, copy it now.', tokensWhenOn: 'Agent keys come once Docs is switched on here.',
  revokedAt: 'Revoked {when}', expires: 'Expires {when} · made by {by}', revoke: 'Revoke', noTokens: 'No keys yet.',
  created: 'Doc made. Open it from the list below.', createdFromTemplate: 'Made “{title}” from the template. Open it from the list above.',
  cannotConnect: 'Could not connect', notSetUp: 'Not set up', affineDown: 'AFFiNE is not running', starting: 'Starting',
  running: 'Running', runningVersion: 'Running · AFFiNE {version}',
  newTab: 'Open in a new tab', notLoaded: 'Not loaded after 15 seconds.', loading: 'Loading',
  missingReq: 'The sign-in request is missing. Open Docs again.', signingIn: 'Signing in to Docs with your {host} account…',
  backToDocs: 'Back to Docs', editInAffine: 'Edit in AFFiNE', emptyDoc: 'This doc has no text yet.',
  readDoc: 'Read {title}', docFailed: 'Could not open this doc.',
}

export const docsWords = { vi, en }
export const docsT = (key: keyof typeof vi, vars?: Vars) => makeT(docsWords, getLocale())(key, vars)
/** Dates in the screen's language. */
export const dateLocale = () => (getLocale() === 'en' ? 'en-GB' : 'vi-VN')
