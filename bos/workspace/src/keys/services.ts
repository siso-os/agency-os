// origin: siso build. The outside services a business can lend its hands to, and what each has to be given. Names only: what is typed goes to
// the server, is sealed there (`server/vault.ts`) and never comes back. Only what this workspace can use stands here.
import { providerById } from '@siso-blocks/loop'
export type Two = [en: string, vi: string]
export interface Field { id: string; label: Two; /** Never shown again. The others are no secret: a name, a number. */ secret?: boolean; /** What it has to look like. */ shape?: RegExp; like?: string; optional?: boolean; /** Its name in the server's own surroundings: what stands there goes first. */ env?: string }
export interface Service { id: string; name: string; /** What people call it, where the name of the service says little. */ kind?: Two; /** What it is good for here. */ line: Two; /** The page where its keys are found, and how. */ where: string; /** Where this service calls back to us, shown for one-click copy. */ webhook?: { path: string; label: Two }; steps: Two[]; fields: Field[] }

export const SERVICES: Service[] = [
  { id: 'stripe', name: 'Stripe', kind: ['Card payments', 'Thanh toán bằng thẻ'], line: ['Customers pay bills, quotes, bookings and shop orders by card', 'Khách trả hoá đơn, báo giá, đặt cọc và đơn hàng bằng thẻ'], where: 'https://dashboard.stripe.com/apikeys',
    webhook: { path: '/in/stripe', label: ['Address to paste in Stripe', 'Địa chỉ để dán vào Stripe'] },
    steps: [
      ['In Stripe, open Developers → API keys → Create restricted key. Turn on Write for Checkout Sessions, PaymentIntents and Refunds, then paste the key (starts with rk_).', 'Trong Stripe, mở Developers → API keys → Create restricted key. Bật quyền Write cho Checkout Sessions, PaymentIntents và Refunds, rồi dán khoá (bắt đầu bằng rk_).'],
      ['Open Developers → Webhooks → Add destination. Paste the address below, pick checkout.session.completed, checkout.session.async_payment_succeeded, charge.refunded, refund.failed, charge.dispute.created and charge.dispute.closed, then copy the signing secret (starts with whsec_).', 'Mở Developers → Webhooks → Add destination. Dán địa chỉ bên dưới, chọn checkout.session.completed, checkout.session.async_payment_succeeded, charge.refunded, refund.failed, charge.dispute.created và charge.dispute.closed, rồi chép khoá ký (bắt đầu bằng whsec_).'],
    ],
    fields: [
      { id: 'key', label: ['Restricted key', 'Khoá giới hạn'], secret: true, shape: /^rk_(live|test)_[A-Za-z0-9]{16,200}$/, like: 'rk_live_', env: 'STRIPE_KEY' },
      { id: 'webhook', label: ['Webhook signing secret', 'Khoá ký webhook'], secret: true, shape: /^whsec_[A-Za-z0-9]{16,200}$/, like: 'whsec_', env: 'STRIPE_WEBHOOK' },
    ] },
  { id: 'email', name: 'Resend', kind: ['E-mail', 'Email'], line: ['With Resend, from your own address', 'Qua Resend, từ địa chỉ của chính bạn'], where: 'https://resend.com/api-keys',
    steps: [['Add your domain there and wait until it says verified.', 'Thêm tên miền của bạn ở đó và chờ đến khi báo đã xác minh.'], ['Make a key with full access (needed to both send and read incoming mail), and paste it here.', 'Tạo một khoá có toàn quyền (cần để vừa gửi vừa đọc thư đến), rồi dán vào đây.']],
    fields: [{ id: 'key', label: ['Key', 'Khoá'], secret: true, shape: /^re_[\w-]{10,200}$/, like: 're_', env: 'RESEND_KEY' }, { id: 'from', label: ['Your address', 'Địa chỉ của bạn'], shape: /^[^\s@<>"]+@[^\s@<>"]+\.[^\s@<>"]+$/, like: 'hello@example.com', env: 'RESEND_FROM' }] },
  { id: 'sms', name: 'Twilio', kind: ['Text messages', 'Tin nhắn SMS'], line: ['With Twilio, to any phone', 'Qua Twilio, tới mọi điện thoại'], where: 'https://console.twilio.com',
    steps: [['The account number and the token stand on the first page there.', 'Mã tài khoản và token nằm ngay trang đầu.'], ['Your number is under Phone Numbers. Write it with its country, like +1.', 'Số của bạn ở mục Phone Numbers. Viết cả mã nước, ví dụ +84.']],
    fields: [{ id: 'account', label: ['Account number', 'Mã tài khoản'], shape: /^AC[0-9a-f]{32}$/i, like: 'AC', env: 'TWILIO_ACCOUNT' }, { id: 'token', label: ['Token', 'Token'], secret: true, shape: /^[\w-]{20,200}$/, env: 'TWILIO_TOKEN' }, { id: 'from', label: ['Your number', 'Số của bạn'], shape: /^(\+[1-9]\d{6,14}|[A-Za-z0-9 ]{2,11})$/, like: '+1', env: 'TWILIO_FROM' }] },
  { id: 'telegram', name: 'Telegram', line: ['Tells you on Telegram what waits for you', 'Báo cho bạn trên Telegram việc đang chờ'], where: 'https://t.me/BotFather',
    steps: [['Write /newbot to BotFather. It answers with a token.', 'Nhắn /newbot cho BotFather. Bạn sẽ nhận được một token.'], ['Write one word to your new bot, then put your chat number here. @userinfobot tells you yours.', 'Nhắn một từ cho bot mới, rồi điền số chat của bạn. @userinfobot sẽ cho bạn biết số đó.']],
    fields: [{ id: 'token', label: ['Token', 'Token'], secret: true, shape: /^\d{5,15}:[\w-]{25,60}$/, env: 'TELEGRAM_TOKEN' }, { id: 'chat', label: ['Your chat number', 'Số chat của bạn'], shape: /^-?\d{3,20}$/, like: '123456789', env: 'TELEGRAM_CHAT' }] },
  { id: 'zalo', name: 'Zalo OA', line: ['What waits for your yes comes to your own Zalo', 'Việc chờ bạn duyệt sẽ đến Zalo của chính bạn'], where: 'https://developers.zalo.me/apps',
    webhook: { path: '/in/zalo', label: ['Webhook address for Zalo', 'Địa chỉ webhook cho Zalo'] },
    steps: [
      ['In your Zalo app, link the Official Account and give it the right to send messages. Under Webhook, enter the address below and switch on the event “user sends a text message”. The OA secret key stands on that page.', 'Trong ứng dụng Zalo của bạn, liên kết Official Account và cấp quyền gửi tin. Ở mục Webhook, nhập địa chỉ bên dưới và bật sự kiện “người dùng gửi tin nhắn văn bản”. Khoá bí mật OA nằm ở trang đó.'],
      ['Under Tools, API Explorer, take an OA access token and its refresh token, and paste both here. After that they renew themselves.', 'Ở mục Công cụ, API Explorer, lấy OA access token cùng refresh token rồi dán cả hai vào đây. Sau đó hệ thống tự gia hạn.'],
    ],
    fields: [
      { id: 'oa', label: ['OA ID', 'OA ID'], shape: /^\d{10,25}$/, like: '4318…', env: 'ZALO_OA_ID' },
      { id: 'app', label: ['App ID', 'ID ứng dụng'], shape: /^\d{10,25}$/, env: 'ZALO_APP_ID' },
      { id: 'key', label: ['App secret key', 'Khoá bí mật của ứng dụng'], secret: true, shape: /^[\w-]{10,200}$/, env: 'ZALO_APP_SECRET' },
      { id: 'hook', label: ['OA secret key, from the webhook page', 'Khoá bí mật OA, ở trang webhook'], secret: true, shape: /^[\w-]{10,200}$/, env: 'ZALO_OA_SECRET' },
      { id: 'token', label: ['OA access token', 'OA access token'], secret: true, shape: /^[\w.-]{20,2000}$/ },
      { id: 'refresh', label: ['Refresh token', 'Refresh token'], secret: true, shape: /^[\w.-]{20,2000}$/ },
    ] },
  { id: 'watch', name: 'Healthchecks', kind: ['A watcher outside', 'Nơi canh bên ngoài'], line: ['Tells you when this whole server is silent', 'Báo cho bạn khi cả máy chủ im lặng'], where: 'https://healthchecks.io',
    steps: [['Make a check there, or a “heartbeat” at any other uptime service; most are free. Let it expect a word every five minutes.', 'Tạo một mục kiểm tra ở đó, hoặc một “heartbeat” ở dịch vụ uptime khác; phần lớn miễn phí. Đặt là năm phút báo một lần.'], ['Paste the address it gives you.', 'Dán địa chỉ mà họ cho bạn.']],
    fields: [{ id: 'address', label: ['Its address', 'Địa chỉ'], secret: true, shape: /^https:\/\/[^\s"\'<>]{4,2000}$/i, like: 'https://', env: 'WATCH_ADDRESS' }] },
  { id: 'google-calendar', name: 'Google Calendar', kind: ['Google Calendar', 'Lịch Google'], line: ['Each person signs in under their own settings for two-way sync', 'Mỗi người tự đăng nhập trong phần cài đặt của mình để đồng bộ hai chiều'], where: 'https://console.cloud.google.com/apis/credentials',
    webhook: { path: '/api/gcal/callback', label: ['Redirect URI for Google Cloud', 'Địa chỉ chuyển hướng cho Google Cloud'] },
    steps: [
      ['In Google Cloud, enable the Google Calendar API and create an OAuth 2.0 Web Client ID.', 'Trong Google Cloud, bật Google Calendar API và tạo OAuth 2.0 Web Client ID.'],
      ['Add the redirect address below as an Authorised redirect URI, then paste the Client ID and Client Secret here.', 'Thêm địa chỉ chuyển hướng bên dưới vào Authorised redirect URI, rồi dán Client ID và Client Secret vào đây.'],
    ],
    fields: [
      { id: 'clientId', label: ['Client ID', 'Client ID'], shape: /^[\w.-]{10,200}$/, like: '….apps.googleusercontent.com', env: 'GOOGLE_CALENDAR_CLIENT_ID' },
      { id: 'clientSecret', label: ['Client secret', 'Client secret'], secret: true, shape: /^[\w-]{10,200}$/, env: 'GOOGLE_CALENDAR_CLIENT_SECRET' },
    ] },
  { id: 'ai-anthropic', name: 'Anthropic', line: ['Claude models for your agents here', 'Mô hình Claude cho trợ lý tại đây'], where: providerById('anthropic')!.where,
    steps: [['Open API Keys in your Anthropic console and create a key.', 'Mở mục API Keys trong trang Anthropic và tạo một khoá mới.'], ['Paste the key here. It is tested once and sealed on your server.', 'Dán khoá vào đây. Khoá sẽ được thử một lần rồi niêm phong trên máy chủ.']],
    fields: [{ id: 'key', label: ['Key', 'Khoá'], secret: true, shape: /^sk-ant-[\w-]{10,300}$/, like: 'sk-ant-', env: 'ANTHROPIC_API_KEY' }] },
  { id: 'ai-openai', name: 'OpenAI', line: ['GPT models for your agents here', 'Mô hình GPT cho trợ lý tại đây'], where: providerById('openai')!.where,
    steps: [['Open API Keys in your OpenAI account and create a secret key.', 'Mở mục API Keys trong tài khoản OpenAI và tạo khoá bí mật.'], ['Paste the key here. It is tested once and sealed on your server.', 'Dán khoá vào đây. Khoá sẽ được thử một lần rồi niêm phong trên máy chủ.']],
    fields: [{ id: 'key', label: ['Key', 'Khoá'], secret: true, shape: /^sk-[\w-]{10,300}$/, like: 'sk-', env: 'OPENAI_API_KEY' }] },
  { id: 'ai-openrouter', name: 'OpenRouter', line: ['Many model makers through one key', 'Nhiều mô hình từ nhiều hãng qua một khoá'], where: providerById('openrouter')!.where,
    steps: [['Create an API key in your OpenRouter settings.', 'Tạo khoá API trong phần cài đặt OpenRouter của bạn.'], ['Paste the key here. It is tested once and sealed on your server.', 'Dán khoá vào đây. Khoá sẽ được thử một lần rồi niêm phong trên máy chủ.']],
    fields: [{ id: 'key', label: ['Key', 'Khoá'], secret: true, shape: /^sk-or-[\w-]{10,300}$/, like: 'sk-or-', env: 'OPENROUTER_API_KEY' }] },
  { id: 'ai-google', name: 'Google', line: ['Gemini models for your agents here', 'Mô hình Gemini cho trợ lý tại đây'], where: providerById('google')!.where,
    steps: [['Create an API key in Google AI Studio.', 'Tạo khoá API trong Google AI Studio.'], ['Paste the key here. It is tested once and sealed on your server.', 'Dán khoá vào đây. Khoá sẽ được thử một lần rồi niêm phong trên máy chủ.']],
    fields: [{ id: 'key', label: ['Key', 'Khoá'], secret: true, shape: /^[\w-]{16,300}$/, like: 'AIza', env: 'GOOGLE_API_KEY' }] },
  { id: 'ai-custom', name: 'Another model service', kind: ['Another model service', 'Dịch vụ mô hình khác'], line: ['Any chat-completions address and key (Cloudflare, Groq, or your own)', 'Bất kỳ địa chỉ và khoá tương thích nào (Cloudflare, Groq hoặc máy chủ riêng)'], where: providerById('custom')!.where,
    steps: [['Copy the base address ending in /v1 from your model host.', 'Chép địa chỉ gốc kết thúc bằng /v1 từ nơi chạy mô hình của bạn.'], ['Paste the address and key here. Both are checked before saving.', 'Dán địa chỉ và khoá vào đây. Cả hai được kiểm tra trước khi lưu.']],
    fields: [{ id: 'address', label: ['Address', 'Địa chỉ'], shape: /^https?:\/\/[^\s"'<>]{4,2000}$/i, like: 'https://host.example/v1', env: 'AI_CUSTOM_URL' }, { id: 'key', label: ['Key', 'Khoá'], secret: true, shape: /^[^\s]{8,400}$/, env: 'AI_CUSTOM_KEY' }] },
]
export const AI_SERVICE_IDS = ['ai-anthropic', 'ai-openai', 'ai-openrouter', 'ai-google', 'ai-custom'] as const
/** What a page is told of one: never the key itself. */
export interface JoinedField { id: string; set: boolean; /** The last four letters of a secret, to know it by. */ end?: string; /** What is no secret, as it is. */ says?: string; /** It stands in the server's surroundings and is changed there. */ from?: 'server' }
export interface Joined { id: string; /** Everything it needs is there. */ on: boolean; fields: JoinedField[]; /** `lost`: this server cannot open it any more, so it has to be pasted again. */ why?: 'lost'; /** What the service calls it. */ line?: string; by?: string; at?: number; /** One of a block of their own. */ own?: Pick<Service, 'name' | 'fields'> & Partial<Service> }
export interface ServiceJobLine { id: string; name: string; on: boolean; stateLabel?: string; bad?: boolean }
export interface ServiceJobsInfo { jobs: ServiceJobLine[]; loading?: boolean; note?: string; href?: string; hrefLabel?: string }
/** Longer is no key. */
export const MOST_KEY = 4_000
export type Wrong = { field: string; why: 'long' | 'shape' | 'lines' | 'needs' | 'unknown' }
/** What was typed, looked at before it goes anywhere. An empty field says nothing: what is there stays. */
export function typedOf(fields: Field[], given: Record<string, unknown>, has: (id: string) => boolean): { typed: Record<string, string> } | Wrong {
  const typed: Record<string, string> = {}
  for (const [field, value] of Object.entries(given)) {
    const one = fields.find((each) => each.id === field)
    if (!one || typeof value !== 'string') return { field, why: 'unknown' }
    if (value.length > MOST_KEY) return { field, why: 'long' }
    const text = value.trim()
    if (!text) continue
    if (/\p{Cc}/u.test(text)) return { field, why: 'lines' }
    if (one.shape && !one.shape.test(text)) return { field, why: 'shape' }
    typed[field] = text
  }
  const missing = fields.find((one) => !one.optional && !typed[one.id] && !has(one.id))
  return missing ? { field: missing.id, why: 'needs' } : { typed }
}
