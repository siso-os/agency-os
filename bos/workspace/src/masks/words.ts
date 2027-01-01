// origin: a partner's rules, taken over as code and widened. The words a name is told apart by: what is said around one, and what is said every day.
import { fold } from '../base/fold.ts'

const set = (words: string) => new Set(words.split(/\s+/).filter(Boolean).flatMap((one) => [one, fold(one)]))
const set2 = (pairs: string) => new Set(pairs.split(',').flatMap((one) => [one, fold(one)]))
/** The word before a name. */
export const TITLES = set('anh chị cô chú bác ông bà cháu dì cậu mợ thím em bạn khách mr mrs ms miss mx dr prof sir madam dear')
/** After these comes who it is for, or who somebody is. */
export const CUES = /(?<![\p{L}\p{N}])(?:my name is|name is|i am|i['’]m|this is|speaking to|for|cho|tên|ten|khách|khach|tôi là|toi la|em là|em la|mình là|minh la)$/iu
/** The commonest family names of Vietnam: a name begins with one, small letters or not. */
export const FAMILY = set('nguyễn trần lê phạm hoàng huỳnh phan vũ võ đặng bùi đỗ hồ ngô dương lý đinh trương đoàn lâm trịnh lưu tạ quách vương')
/** Those that are nothing else, so that small letters are enough. */
export const FAMILY_ONLY = set('nguyễn trần phạm hoàng huỳnh phan đặng bùi ngô đinh trương đoàn trịnh quách')
/** What ends a name after a title: the talk around it. */
export const STOP = new Set(`ơi ạ à nhé nha nhá ở tại số sđt sdt đt dt điện thoại phone gọi nhắn zalo fb facebook messenger inbox muốn cần hỏi lấy mua đặt lên đơn
  chốt còn có đã vừa đang sẽ bảo nói cho với và hoặc hay là của thì mà nên được bị kiểm tra xem tìm giúp giùm ship giao gửi nhận chuyển về đến tới từ qua do vì
  nữa luôn rồi hết chưa không ko cái chiếc bộ hộp đôi món địa chỉ nhà mình shop bên này đó kia vậy thế dạ vâng mới cũ quen hàng and or at in on to the is was
  has have had with from my your our please thanks thank would will can could wants wanted asks asked said says`.split(/\s+/))
/** Said every day, and never a name when it stands there with a capital: it begins a sentence, or is a month, a day, a thing of a shop. */
export const COMMON = set(`lên đơn tạo đặt chốt order cho của và với hoặc hay là có còn không hết chưa bao nhiêu mấy cái chiếc bộ hộp thùng đôi món sản phẩm hàng kho
  tồn bán được mua lấy cần muốn giao gửi nhận ship ở tại về đến tới từ qua nhắn gọi điện thoại số máy khách tên địa chỉ giúp xem tra kiểm tìm hỏi báo giá tiền đồng
  nghìn ngàn triệu thanh toán chuyển khoản nhé nha ạ ơi vậy thế này kia đó rồi luôn nữa thêm mới hôm nay mai tuần tháng năm sáng chiều tối giờ em anh chị cô chú bác
  ông bà bạn mình shop bên màu size loại mẫu cỡ to nhỏ lớn ai nào đâu sao gì những các một hai ba bốn sáu bảy tám chín mười xin chào cảm ơn cửa mở đóng
  what which who how many much is are am was any left in stock order for the a an of to please check find show list sales today tomorrow customer customers items item
  products product best sold this that month week do does did can could will would should have has had i we you they it hi hello hey good morning evening afternoon thanks
  thank when where why open opening hours price prices delivery deliver pick pickup shop store buy sell pay card cash return returns size colour color your our my me us
  changed made added removed deleted updated moved people workshop tv repairs tickets screen screens
  monday tuesday wednesday thursday friday saturday sunday january february march april may june july august september october november december christmas easter new
  year tet tết yes no not and or but if with without from at on by also just only more less very still here there back front`)
/** Names that are also words of every day. Alone in a sentence each is left as it is, or half of what a business writes would be gone; in the place of a
 *  name it is hidden like any other. */
const EVERYDAY = set(`may will rose mark grace hope joy faith art bill rob sue pat dawn june april august summer autumn frank jack chase grant drew ray skip page price
  miles iris lily daisy ivy olive ruby pearl amber jade violet crystal melody harmony dean earl duke king guy buddy rich nick gene rusty sandy star sky river brook
  cliff forest heath glen dale reed basil ginger rosemary sage angel christian hunter carter mason cooper taylor baker cook young long brown green white black gray grey
  day winter spring snow rain stone wood woods field fields hill church house park banks bank bush rock marsh lane street bridge ford fisher gardener gardner smith
  potter shepherd carpenter farmer singer walker butler bishop pope noble sharp swift strong small little rush cash case bond book books bell ball bird wolf fox lamb
  berry cherry peach plum grant major sterling dollar penny scout paris london florence sydney chelsea victoria georgia virginia carol merry eve noel sunny misty
  lan hoa mai hương bình an minh dũng hùng thu xuân hạ đông hải sơn long nam bắc tâm hồng hà linh trang thanh phương vân yến nga nhi tú tuấn bảo hiền công lý lợi quý
  hằng hạnh hiếu hòa mỹ như phúc thành tiến toàn trí vi yên ngọc kim ngân vàng bạch tùng cúc đào liên sen giang thủy thuỷ thảo cường mạnh khoa học văn thị đức duy tân
  phát tài lộc thọ khánh vinh quang ánh nhật nguyệt việt anh em ly chi diệp diễm duyên hân châu trâm loan phụng phượng oanh`)
/** Family names and given names that are ordinary words in small letters: "đèn trần", "trọng lượng", "phong cách". Written small, one counts only after a title or alone. */
const ORDINARY = set(`trọng đạt thắng tuyết hậu hưởng nghĩa lực lượng chiến sỹ sĩ kiên trung trường phong phú định lâm thịnh vượng hoàng cương quyết thống nhất thông tín tình ý nguyên
  tường huy hiệu quả hải hòa bằng cao sang quyền quản lưu lương tài trúc lam bích cẩm thắm thơm mận lựu đăng thiện chí chính chung tính dũng luân luận thuận thêu
  mẫn mẫu tân thái thành thạch than thuật toản tôn triển triều tuyền tuyến uy ước vỹ xinh đại đoàn đoan đồng đan khôi khởi khương kiều lan lài lành lập lệ
  luyến may mến mơ mùi năng nết ngà nghiêm nhã nhàn nhân nhung nhuận niệm nương phấn phước phi quế quốc sâm sinh soạn sự tạo tấn thân thắm thế thi thoa thoại thu thục
  thương thường tiên tiền tin tình toán trà tràng triết trực trung tuyển tuệ xanh đào điền điệp đỉnh đính đô độ đức`)
export const isOrdinary = (low: string) => ORDINARY.has(low) || FAMILY.has(low) || FAMILY_ONLY.has(low)
/** After these an ordinary word is as likely as a name: "khách thanh toán", "em an tâm". */
export const WEAK = set('khách bạn em cháu bà mr mrs miss dear')
const PAIRS = set2(`thanh toán,thanh lý,bình luận,bình thường,bảo hành,bảo quản,tiến hành,đặt hàng,an tâm,yên tâm,hài lòng,công ty,công nợ,trung bình,trung tâm,thường xuyên,đồng ý,quyết định,thông tin,thông báo,liên hệ,liên lạc,tính tiền,chính xác,hiện tại,thành công,tạo đơn`)
export const isPair = (one: string, next: string) => PAIRS.has(`${one} ${next}`)
export const isEveryday = (word: string) => { const low = word.normalize('NFC').toLowerCase(); return low.length < 3 || EVERYDAY.has(low) || COMMON.has(low) }

/** All 63 Vietnamese provinces/cities (accented + ASCII forms) and common abbreviations, masked consistently regardless of `TP` prefix.
 *  Single-word `Huế` is matched accented-only (never bare ASCII `hue`). */
const VN_CITY_NAMES = [
  'hồ chí minh', 'ho chi minh', 'tp.hcm', 'tp hcm', 'tphcm', 'hcmc', 'sài gòn', 'sai gon', 'saigon',
  'hà nội', 'ha noi', 'hải phòng', 'hai phong', 'đà nẵng', 'da nang', 'cần thơ', 'can tho',
  'an giang', 'bà rịa', 'ba ria', 'vũng tàu', 'vung tau', 'bắc giang', 'bac giang', 'bắc kạn', 'bac kan',
  'bạc liêu', 'bac lieu', 'bắc ninh', 'bac ninh', 'bến tre', 'ben tre', 'bình định', 'binh dinh',
  'bình dương', 'binh duong', 'bình phước', 'binh phuoc', 'bình thuận', 'binh thuan', 'cà mau', 'ca mau',
  'cao bằng', 'cao bang', 'đắk lắk', 'dak lak', 'đăk lăk', 'đắk nông', 'dak nong', 'đăk nông',
  'điện biên', 'dien bien', 'đồng nai', 'dong nai', 'đồng tháp', 'dong thap', 'gia lai',
  'hà giang', 'ha giang', 'hà nam', 'ha nam', 'hà tĩnh', 'ha tinh', 'hải dương', 'hai duong',
  'hậu giang', 'hau giang', 'hòa bình', 'hoa binh', 'hoà bình', 'hưng yên', 'hung yen',
  'khánh hòa', 'khanh hoa', 'khánh hoà', 'kiên giang', 'kien giang', 'kon tum',
  'lai châu', 'lai chau', 'lâm đồng', 'lam dong', 'lạng sơn', 'lang son', 'lào cai', 'lao cai',
  'long an', 'nam định', 'nam dinh', 'nghệ an', 'nghe an', 'ninh bình', 'ninh binh',
  'ninh thuận', 'ninh thuan', 'phú thọ', 'phu tho', 'phú yên', 'phu yen', 'quảng bình', 'quang binh',
  'quảng nam', 'quang nam', 'quảng ngãi', 'quang ngai', 'quảng ninh', 'quang ninh',
  'quảng trị', 'quang tri', 'sóc trăng', 'soc trang', 'sơn la', 'son la', 'tây ninh', 'tay ninh',
  'thái bình', 'thai binh', 'thái nguyên', 'thai nguyen', 'thanh hóa', 'thanh hoa', 'thanh hoá',
  'thừa thiên huế', 'thua thien hue', 'tiền giang', 'tien giang', 'trà vinh', 'tra vinh',
  'tuyên quang', 'tuyen quang', 'vĩnh long', 'vinh long', 'vĩnh phúc', 'vinh phuc',
  'yên bái', 'yen bai', 'đà lạt', 'da lat', 'nha trang', 'quy nhơn', 'quy nhon', 'hạ long', 'ha long',
  'buôn ma thuột', 'buon ma thuot', 'biên hòa', 'bien hoa', 'biên hoà', 'thủ đức', 'thu duc',
  'huế',
].sort((a, b) => b.length - a.length).map((one) => one.replace(/\./g, '\\.'))
export const VN_CITIES = new RegExp(`(?<![\\p{L}\\p{N}])(?:${VN_CITY_NAMES.join('|')})(?![\\p{L}\\p{N}])`, 'giu')
