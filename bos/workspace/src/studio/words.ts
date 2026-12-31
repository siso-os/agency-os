// origin: siso build. What studio says, in English and Vietnamese, and its figures the way each language writes them.
import { getLocale, intlLocale, numberFormat } from '@siso-blocks/ui'
import { words } from '../base/words.ts'

const written = (n: number, how: Intl.NumberFormatOptions) => numberFormat(intlLocale(getLocale()), how).format(n)
/** 2.9 for "2.9 times": one figure behind the point, none when it is whole. */
export const times = (n: number) => written(n, { maximumFractionDigits: 1 })
export const count = (n: number) => written(n, { maximumFractionDigits: 0 })
export const seconds = (n: number) => written(Math.round(n * 10) / 10, { style: 'unit', unit: 'second', unitDisplay: 'long', maximumFractionDigits: 1 })

export const useT = words(
  {
    studio: 'Studio', wall: 'Wall', board: 'Board', week: 'Week', worked: 'What worked', links: 'Ways to send files', newPiece: 'New piece', toWall: 'Back to the wall', theWall: 'the wall',
    all: 'All', forMe: 'Waiting for me', stages: 'Stages', bring: 'Bring files', letGo: 'Let go to hang it on the wall', hanging: 'Being hung up', noneHere: 'Nothing here', cannot: 'You may look here, but not change anything.',
    waitsYou: 'Waits for you', waits1: '1 piece waits for you', waitsN: '{n} pieces wait for you', waits0: 'Nothing waits for you', andLate: ', and it is late', ofLate: ', {n} late', filmedOf: '{n} of {all} filmed', wasFor: 'was for {d}', timesUsual: '{n} times the usual',
    noPieces: 'Nothing on the wall yet', noPiecesLine: 'Start a piece, or drop a film or a picture here.', notFound: 'This piece is not here.',
    st_idea: 'Idea', st_asked: 'To be filmed', st_filmed: 'Filmed', st_cutting: 'Being cut', st_check: 'To be checked', st_ready: 'Ready', st_out: 'Out',
    k_short: 'Short film', k_video: 'Long film', k_photo: 'Photo', k_poster: 'Poster', k_song: 'Song', k_ad: 'Advert',
    f_stand: 'Whole person', f_close: 'Close up', f_hands: 'Hands', f_shoulder: 'Over the shoulder', f_wide: 'From far', f_medium: 'Half a person', f_detail: 'One small thing', f_top: 'From above', f_low: 'From below', f_walk: 'Walking in', f_mirror: 'In a mirror', f_split: 'Two halves',

    free1: '1 day is still free', freeN: '{n} days are still free', free0: 'Every day has something', weekBack: 'The week before', weekOn: 'The next week', planOne: 'Plan a piece', nothing: 'Nothing',
    bestSay: '{name} did {n} times the usual', about: 'About the usual', under: 'Less than the usual', usualSay: 'All of them did about the usual', seenBy: '{n} views', makeAnother: 'Make another like it', importCsv: 'Bring in its figures', noFigures: 'No figures were found in this file.', noBreakouts: 'Nothing to compare yet', noBreakoutsLine: 'When two pieces are out and have been seen, the best one stands on top here.',
    linksSay: 'Anybody with a link can send films and pictures, without a login', forPiece: 'For which piece', folderName: 'Name of the folder', newUploadLink: 'Make a link and copy it', takenBack: 'Taken back', openTill: 'Open until {d}', wasTill: 'Closed since {d}', file1: '1 file came in', fileN: '{n} files came in', copied: 'Copied', copyLink: 'Copy link', revoke: 'Take back', noLinks: 'No links yet', noLinksLine: 'A link works for 30 days, and you can take it back.',

    title: 'What is it called?', titleLike: 'Friday warm-up', kind: 'What is it?', brief: 'What it is about', briefLike: 'One sentence is enough', due: 'For which day?', makeIt: 'Hang it on the wall', ratio: 'Which shape?', r_916: 'Tall', r_45: 'A little tall', r_11: 'Square', r_169: 'Wide',

    linkClosed: 'This link is closed. Ask the person who sent it for a new one.', uploadOpenLine: 'Send your films and pictures here, until {d}. They go to one folder and nowhere else.', sendFiles: 'Choose files', arrived1: '1 file has arrived. Thank you.', arrivedN: '{n} files have arrived. Thank you.', stripped: 'Arrived, without the place it was taken', uploaded: 'Arrived', uploading: 'On its way', waiting: 'Waits its turn', waitingRetry: 'Waiting a moment…', failed: 'Did not arrive', retryFailed: 'Send again', retryOne: 'Try again',

    versionN: 'Version {n}', versions: 'Versions', curtain: 'Curtain', sideBySide: 'Both', doAsk: 'Ask to film it', doFilm: 'Film it', doCut: 'Cut it', doYes: 'Say yes to version {n}', doOut: 'It is out', askChanges: 'Ask for a change', forWhom: 'for {who}', toBin: 'Put in the bin',
    yourTurn: 'It is your turn', withWho: 'It is with {who}', isOutOn: 'Out on {where}', saidYes: '{who} said yes to version {n}, {d}', saidNo: '{who} asked for a change in version {n}, {d}',
    play: 'Play', pause: 'Pause', where: 'Place in the film', space: 'Space', second: 'a second', dragMark: 'Drag over the picture to mark a place',
    since: 'Since version {n}', sinceYes: 'Since version {n}, which {who} said yes to', noChange: 'Nothing was written about what changed.', onlyChanged: 'Play only what changed, {n} s',
    chNew: '{name} is new', chGone: '{name} is gone', chWords: '{name} said {was} before', chShorter: '{name} is {by} shorter', chLonger: '{name} is {by} longer', chHigher: '{name} stands higher', chLower: '{name} stands lower', chEarlier: '{name} comes {by} earlier', chLater: '{name} comes {by} later', chLook: '{name} looks different',
    remarks: 'Notes', atTime: 'at {t}', isDone: 'Done', markDone: 'Mark as done', addNote: 'Add note', noteAt: 'Say something at {t}', noteBox: 'What about this place?', notePic: 'Say something about it',
    shots: 'Shots', allFilmed: 'All filmed', filmed: 'Filmed', outside: 'Outside the team', shareTill: 'People with the link can look until {d}.', shareWhy: 'Let somebody without a login look and say yes.', makeShare: 'Make a link', mayStand: 'May be shown on {where}.', rightsTill: 'Until {d}.', rightsOver: 'That ended {d}.',

    openFilm: 'Filming', back: 'Back', shotOf: '{n} of {all}', beforeFilm: 'Before you film', light: 'Light', script: 'To say', film: 'Film', stop: 'Stop', turnCam: 'Turn the camera around', hideGuide: 'Hide the lines', showGuide: 'Show the lines', retake: 'Again', keepTake: 'Keep it', sending: '{n} on the way', allSent: 'Everything has been sent.', handOver: 'Give it to the cutter', notSent1: '1 was not sent. Send again', notSentN: '{n} were not sent. Send again', close: 'Close',

    saveVersion: 'Save as version {n}', notSaved: 'Not saved yet', fromVersion: 'As in version {n}', takes: 'Takes', dropTake: 'Put behind the last one', notFilmed: 'Not filmed', undo: 'Undo', redo: 'Do again', split: 'Cut here', remove: 'Take out', snap: 'Stick to edges', safeZone: 'What a phone covers', mute: 'Sound off', unmute: 'Sound on', zoomIn: 'Closer', zoomOut: 'Further', aPicture: 'one picture', panel: 'Settings',
    thisBlock: 'This block', wordsLook: 'Look', machine: 'Machine', sounds: 'Sounds', noBlock: 'Press a block on the line to change it.', captionText: 'Words', captionStyle: 'Look of the words', lookN: 'Look {n}', sampleWords: 'At eight', startAt: 'Starts at', length: 'Seconds', inFilm: 'In the film', strength: 'How much the machine adds', soundsWhy: 'Press to hear one. It goes where the line stands.', putIn: 'Put in',

    fileHead: 'The film file', fileNone: 'This cut plays from its takes. There is no film file of it yet.', fileAsked: '{who} asked for the file, {d}. Nobody has taken it yet.', fileMine: 'You took this on, {d}. Bring the film when it is made.', fileTaken: '{who} took this on, {d}. The film is not here yet.', fileDone: 'The film is here: {s}, brought by {who}.', fileFailed: '{who} could not make it: {why}', fileStopped: '{who} stopped this. No film was made.',
    fileAsk: 'Ask for the file', fileTakeIt: 'I will make it', fileBring: 'Bring the film', fileSending: 'Being kept', fileFail: 'It did not work', fileStop: 'Stop this', fileWhy: 'What went wrong?', fileTell: 'Say so',
    fileEmpty: 'The cut has no take in it yet.', fileRange: '“{name}” lies outside the film. Put it right in the cut first.', fileOverlap: '“{name}” begins before the shot in front of it ends. Put it right in the cut first.', fileTwice: '“{name}” is in the cut twice under one id. Take one out first.', fileTake: '“{name}” has no take of this piece.', fileUnfilmed: '“{name}” is not filmed yet.', fileWrong: 'Bring an MP4, WebM or MOV film.', fileLength: 'The film has to last as long as the cut, {s}. This one does not, or this browser cannot read it.', fileOther: 'That did not go through. Nothing was changed.',
  },
  {
    studio: 'Phòng dựng', wall: 'Tường', board: 'Bảng', week: 'Tuần', worked: 'Bài hiệu quả', links: 'Nơi gửi tệp', newPiece: 'Bài mới', toWall: 'Về tường', theWall: 'tường',
    all: 'Tất cả', forMe: 'Đợi tôi', stages: 'Các bước', bring: 'Thêm tệp', letGo: 'Thả ra để treo lên tường', hanging: 'Đang treo lên', noneHere: 'Chưa có gì', cannot: 'Bạn xem được ở đây, nhưng không sửa được.',
    waitsYou: 'Đợi bạn', waits1: '1 bài đang đợi bạn', waitsN: '{n} bài đang đợi bạn', waits0: 'Không có gì đợi bạn', andLate: ', và đã trễ', ofLate: ', {n} bài trễ', filmedOf: 'đã quay {n}/{all}', wasFor: 'hẹn {d}', timesUsual: 'gấp {n} lần mức thường',
    noPieces: 'Trên tường chưa có gì', noPiecesLine: 'Bắt đầu một bài, hoặc thả video hay ảnh vào đây.', notFound: 'Không tìm thấy bài này.',
    st_idea: 'Ý tưởng', st_asked: 'Chờ quay', st_filmed: 'Đã quay', st_cutting: 'Đang dựng', st_check: 'Chờ duyệt', st_ready: 'Sẵn sàng', st_out: 'Đã đăng',
    k_short: 'Phim ngắn', k_video: 'Phim dài', k_photo: 'Ảnh', k_poster: 'Áp phích', k_song: 'Bài hát', k_ad: 'Quảng cáo',
    f_stand: 'Cả người', f_close: 'Cận cảnh', f_hands: 'Bàn tay', f_shoulder: 'Qua vai', f_wide: 'Từ xa', f_medium: 'Nửa người', f_detail: 'Một chi tiết nhỏ', f_top: 'Từ trên xuống', f_low: 'Từ dưới lên', f_walk: 'Bước vào', f_mirror: 'Trong gương', f_split: 'Hai nửa',

    free1: 'Còn 1 ngày trống', freeN: 'Còn {n} ngày trống', free0: 'Ngày nào cũng có bài', weekBack: 'Tuần trước', weekOn: 'Tuần sau', planOne: 'Lên một bài', nothing: 'Trống',
    bestSay: '{name} đạt gấp {n} lần mức thường', about: 'Gần mức thường', under: 'Dưới mức thường', usualSay: 'Bài nào cũng gần mức thường', seenBy: '{n} lượt xem', makeAnother: 'Làm một bài giống vậy', importCsv: 'Nhập số liệu', noFigures: 'Không thấy số liệu nào trong tệp này.', noBreakouts: 'Chưa có gì để so sánh', noBreakoutsLine: 'Khi có hai bài đã đăng và có người xem, bài tốt nhất sẽ đứng đầu ở đây.',
    linksSay: 'Ai có liên kết cũng gửi được video và ảnh, không cần tài khoản', forPiece: 'Cho bài nào', folderName: 'Tên thư mục', newUploadLink: 'Tạo liên kết và chép', takenBack: 'Đã thu lại', openTill: 'Mở đến {d}', wasTill: 'Đã đóng từ {d}', file1: 'đã nhận 1 tệp', fileN: 'đã nhận {n} tệp', copied: 'Đã chép', copyLink: 'Chép liên kết', revoke: 'Thu lại', noLinks: 'Chưa có liên kết nào', noLinksLine: 'Một liên kết dùng được 30 ngày, và bạn thu lại được.',

    title: 'Tên là gì?', titleLike: 'Khởi động thứ Sáu', kind: 'Đây là gì?', brief: 'Nói về điều gì', briefLike: 'Một câu là đủ', due: 'Cho ngày nào?', makeIt: 'Treo lên tường', ratio: 'Hình dạng nào?', r_916: 'Dọc', r_45: 'Hơi dọc', r_11: 'Vuông', r_169: 'Ngang',

    linkClosed: 'Liên kết này đã đóng. Hãy hỏi người gửi để lấy liên kết mới.', uploadOpenLine: 'Gửi video và ảnh vào đây, đến {d}. Tệp chỉ vào đúng một thư mục.', sendFiles: 'Chọn tệp', arrived1: 'Đã nhận 1 tệp. Cảm ơn bạn.', arrivedN: 'Đã nhận {n} tệp. Cảm ơn bạn.', stripped: 'Đã nhận, đã bỏ nơi chụp', uploaded: 'Đã nhận', uploading: 'Đang gửi', waiting: 'Đang chờ lượt', waitingRetry: 'Đợi một chút…', failed: 'Chưa gửi được', retryFailed: 'Gửi lại', retryOne: 'Thử lại',

    versionN: 'Bản {n}', versions: 'Các bản', curtain: 'Kéo màn', sideBySide: 'Cả hai', doAsk: 'Nhờ quay', doFilm: 'Quay', doCut: 'Dựng', doYes: 'Đồng ý bản {n}', doOut: 'Đã đăng rồi', askChanges: 'Nhờ sửa', forWhom: 'cho {who}', toBin: 'Bỏ vào thùng rác',
    yourTurn: 'Đến lượt bạn', withWho: '{who} đang giữ', isOutOn: 'Đã đăng trên {where}', saidYes: '{who} đã đồng ý bản {n}, {d}', saidNo: '{who} đã nhờ sửa bản {n}, {d}',
    play: 'Phát', pause: 'Dừng', where: 'Vị trí trong phim', space: 'Cách', second: 'một giây', dragMark: 'Kéo trên hình để đánh dấu một chỗ',
    since: 'Từ bản {n}', sinceYes: 'Từ bản {n}, bản {who} đã đồng ý', noChange: 'Không có ghi chép về phần đã đổi.', onlyChanged: 'Chỉ phát phần đã đổi, {n} giây',
    chNew: '{name} là mới', chGone: 'Đã bỏ {name}', chWords: '{name} trước đây là {was}', chShorter: '{name} ngắn hơn {by}', chLonger: '{name} dài hơn {by}', chHigher: '{name} nằm cao hơn', chLower: '{name} nằm thấp hơn', chEarlier: '{name} đến sớm hơn {by}', chLater: '{name} đến muộn hơn {by}', chLook: '{name} trông khác',
    remarks: 'Ghi chú', atTime: 'ở {t}', isDone: 'Xong', markDone: 'Đánh dấu xong', addNote: 'Thêm ghi chú', noteAt: 'Ghi chú ở {t}', noteBox: 'Chỗ này thế nào?', notePic: 'Ghi chú về bài này',
    shots: 'Các cảnh', allFilmed: 'Đã quay hết', filmed: 'Đã quay', outside: 'Người ngoài nhóm', shareTill: 'Ai có liên kết xem được đến {d}.', shareWhy: 'Để người không có tài khoản xem và đồng ý.', makeShare: 'Tạo liên kết', mayStand: 'Được đăng trên {where}.', rightsTill: 'Đến {d}.', rightsOver: 'Đã hết hạn {d}.',

    openFilm: 'Quay phim', back: 'Quay lại', shotOf: '{n}/{all}', beforeFilm: 'Trước khi quay', light: 'Ánh sáng', script: 'Lời nói', film: 'Quay', stop: 'Dừng', turnCam: 'Đổi máy trước sau', hideGuide: 'Ẩn nét vẽ', showGuide: 'Hiện nét vẽ', retake: 'Quay lại', keepTake: 'Giữ', sending: 'Đang gửi {n}', allSent: 'Đã gửi hết.', handOver: 'Đưa cho người dựng', notSent1: 'Còn 1 cảnh chưa gửi. Gửi lại', notSentN: 'Còn {n} cảnh chưa gửi. Gửi lại', close: 'Đóng',

    saveVersion: 'Lưu thành bản {n}', notSaved: 'Chưa lưu', fromVersion: 'Như bản {n}', takes: 'Cảnh đã quay', dropTake: 'Đặt sau cảnh cuối', notFilmed: 'Chưa quay', undo: 'Hoàn tác', redo: 'Làm lại', split: 'Cắt ở đây', remove: 'Bỏ ra', snap: 'Dính vào mép', safeZone: 'Phần điện thoại che', mute: 'Tắt tiếng', unmute: 'Bật tiếng', zoomIn: 'Gần hơn', zoomOut: 'Xa hơn', aPicture: 'một khung hình', panel: 'Tuỳ chỉnh',
    thisBlock: 'Khối này', wordsLook: 'Kiểu chữ', machine: 'Máy', sounds: 'Âm thanh', noBlock: 'Bấm vào một khối trên thanh để sửa.', captionText: 'Chữ', captionStyle: 'Kiểu chữ', lookN: 'Kiểu {n}', sampleWords: 'Tám giờ', startAt: 'Bắt đầu ở', length: 'Số giây', inFilm: 'Có trong phim', strength: 'Máy thêm bao nhiêu', soundsWhy: 'Bấm để nghe. Âm thanh vào đúng chỗ vạch đang đứng.', putIn: 'Thêm',

    fileHead: 'Tệp phim', fileNone: 'Bản này đang phát từ các cảnh quay. Chưa có tệp phim.', fileAsked: '{who} đã nhờ xuất tệp, {d}. Chưa ai nhận.', fileMine: 'Bạn đã nhận việc này, {d}. Làm xong thì gửi phim lên.', fileTaken: '{who} đã nhận việc này, {d}. Phim chưa có ở đây.', fileDone: 'Đã có phim: {s}, do {who} gửi lên.', fileFailed: '{who} không làm được: {why}', fileStopped: '{who} đã dừng việc này. Chưa có phim nào.',
    fileAsk: 'Nhờ xuất tệp', fileTakeIt: 'Để tôi làm', fileBring: 'Gửi phim lên', fileSending: 'Đang lưu', fileFail: 'Không làm được', fileStop: 'Dừng việc này', fileWhy: 'Trục trặc gì?', fileTell: 'Báo lại',
    fileEmpty: 'Bản dựng chưa có cảnh nào.', fileRange: '“{name}” nằm ngoài phim. Hãy sửa trong bản dựng trước.', fileOverlap: '“{name}” bắt đầu khi cảnh trước chưa hết. Hãy sửa trong bản dựng trước.', fileTwice: '“{name}” có hai lần cùng một mã trong bản dựng. Hãy bỏ bớt một.', fileTake: '“{name}” không có cảnh quay nào của bài này.', fileUnfilmed: '“{name}” chưa quay.', fileWrong: 'Hãy gửi phim MP4, WebM hoặc MOV.', fileLength: 'Phim phải dài bằng bản dựng, {s}. Phim này không khớp, hoặc trình duyệt không đọc được.', fileOther: 'Chưa làm được. Không có gì thay đổi.',
  },
)
