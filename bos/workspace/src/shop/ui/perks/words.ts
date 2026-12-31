// origin: siso build. What the basket, the checkout and an order say of a price for several, of points and of an order that comes again.
import type { Lang } from "../../../base/model.ts";

const en = {
  together: "Together, {n}% less", less: "Taken off", again: "Comes again", againTitle: "Send it again by itself", once: "Just once", month: "Every month", every: "Every {n} weeks", saves: "−{n}%",
  againSays: "The same basket, at the price of that day. You pay each time as you do now, and stop or skip whenever you like.", againLine: "It comes again {every}, next on {day}.", againTerms: "This basket comes again {every}, at the price of that day. No money is taken by itself.", stopped: "It does not come again.",
  stop: "Stop it", skip: "Skip the next one", onward: "The next one is on its way: order {n}.", held: "Something in it is not there right now. We look again every day.",
  card: "Your card", have: "{n} points", use: "Use it", unuse: "Keep my points", need: "{n} to go", brings: "Brings {n} points once it is paid.", have2: "You have {n} points on your card.", cardOn: "Your card stands on every page of the shop in this browser. On another device, open this page there.", gift: "For {n} points: {name}", off: "{sum} off",
  after: "Comes again, after order {n}.", againNote: "Comes again every {n} weeks, next on {day}.", giftNote: "Took for {n} points: {name}.", stoppedNote: "Order {n} does not come again: they stopped it.", skippedNote: "Order {n}: they skip one. The next one is on {day}.", cannot: "Order {n} should have come again today and could not: something in it is not there, or the shop does not offer it any more.",
};
type Words = typeof en;
const vi: Words = {
  together: "Mua cùng nhau, giảm {n}%", less: "Đã giảm", again: "Giao lại", againTitle: "Tự động gửi lại", once: "Chỉ một lần", month: "Mỗi tháng", every: "Mỗi {n} tuần", saves: "−{n}%",
  againSays: "Vẫn giỏ này, theo giá của ngày hôm đó. Mỗi lần trả tiền như bây giờ, ngừng hoặc bỏ một kỳ lúc nào cũng được.", againLine: "Sẽ gửi lại {every}, lần tới vào {day}.", againTerms: "Giỏ này sẽ được gửi lại {every}, theo giá của ngày hôm đó. Không tự trừ tiền.", stopped: "Đơn này không gửi lại nữa.",
  stop: "Ngừng hẳn", skip: "Bỏ kỳ tới", onward: "Kỳ tiếp theo đang trên đường: đơn {n}.", held: "Có món đang hết. Mỗi ngày chúng tôi xem lại.",
  card: "Thẻ của bạn", have: "{n} điểm", use: "Dùng điểm", unuse: "Giữ lại điểm", need: "Còn {n}", brings: "Trả tiền xong được {n} điểm.", have2: "Thẻ của bạn có {n} điểm.", cardOn: "Thẻ hiện trên mọi trang của cửa hàng trong trình duyệt này. Dùng máy khác thì mở trang này ở đó.", gift: "Đổi {n} điểm: {name}", off: "Giảm {sum}",
  after: "Gửi lại, sau đơn {n}.", againNote: "Gửi lại mỗi {n} tuần, lần tới vào {day}.", giftNote: "Đã đổi {n} điểm: {name}.", stoppedNote: "Đơn {n} không gửi lại nữa: khách đã ngừng.", skippedNote: "Đơn {n}: khách bỏ một kỳ. Lần tới vào {day}.", cannot: "Hôm nay đơn {n} phải gửi lại nhưng chưa được: có món đang hết, hoặc cửa hàng không còn nhận gửi lại.",
};
export const sayPerk = (lang: Lang, key: keyof Words, given: Record<string, string | number> = {}): string => { const words = (lang === "vi" ? vi : en)[key]; return Object.entries(given).reduce((text, [name, value]) => text.replaceAll(`{${name}}`, String(value)), words); };
/** "every month", "every 6 weeks". */
export const everyOf = (lang: Lang, weeks: number): string => (weeks === 4 ? sayPerk(lang, "month") : sayPerk(lang, "every", { n: weeks }));
