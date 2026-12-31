// origin: siso build. How it was, on a page of its own: five answers to one question, room for a sentence, and a thank you. Answered once, for an order or a closed case.
import type { HowWas, Order, Thread } from '../base/model.ts'
import { safe } from '../docs/html.ts'
import { answered, answeredCase, askState, surveyOf, isUnhappyAsked, mainOf } from '../customers/how.ts'
import { MOST_PHOTOS } from '../found/heard.ts'
import { ICON } from './art.ts'
import { keepFiles, type Sent } from '../booking/book.ts'
import { nameOf, page, tr, trap, type Ctx } from './draw.ts'
import { siteOf } from '../doors/keys.ts'

export const howWords = (vi: boolean) => (vi ? ['Tệ', 'Chưa tốt', 'Tạm được', 'Tốt', 'Rất tốt'] : ['Bad', 'Not good', 'All right', 'Good', 'Very good'])
const over = (on: Ctx, title: string, line: string) => page(on, `<main class="ws-o-gone"><h1>${safe(title)}</h1><p>${safe(line)}</p></main>`)

function drawHow(on: Ctx, asked: HowWas, about: string, { words = '', wrong = false, may = false, shop = false }: { words?: string; wrong?: boolean; may?: boolean; shop?: boolean } = {}): string {
  const t = tr(on), state = askState(asked, on.now, surveyOf(on.box).responseDays), key = asked.key
  if (state === 'said') return isUnhappyAsked(asked) ? over(on, t('Thank you for saying so.', 'Cảm ơn bạn đã nói thật.'), t('Somebody here reads it and gets in touch with you.', 'Bên mình sẽ đọc và liên hệ lại với bạn.')) : over(on, t('Thank you.', 'Cảm ơn bạn.'), t('It helps us do it well the next time too.', 'Nhờ bạn mà lần sau bên mình làm tốt hơn.'))
  if (state === 'shut') return over(on, t('This question is closed.', 'Câu hỏi này đã đóng.'), t('You can still write to us at any time.', 'Bạn vẫn có thể nhắn cho bên mình bất cứ lúc nào.'))
  const picks = howWords(on.box.one('house', 'house')!.lang === 'vi').map((label, n) => [n + 1, label] as const).reverse()
  return page(on, `<main><header><span class="ws-o-home">${safe(nameOf(on, siteOf(on.box, 'front')))}</span><h1>${t('How is it?', 'Bạn thấy thế nào?')}</h1><p>${safe(about)}</p></header><form class="ws-o-asks" method="post" novalidate action="${safe(on.href(`${key}/how`))}" data-to="${safe(key)}/how">${trap}<fieldset${wrong ? ' data-wrong' : ''}><div class="ws-o-picks" role="radiogroup" aria-label="${t('How is it?', 'Bạn thấy thế nào?')}">${picks.map(([n, label]) => `<label class="ws-o-pickone"><input type="radio" name="score" value="${n}" required><span>${label}</span></label>`).join('')}</div><small role="alert">${wrong ? t('Please choose one.', 'Bạn chọn giúp một mục.') : ''}</small></fieldset><fieldset><textarea name="words" rows="3" maxlength="1000" aria-label="${t('Anything to add', 'Bạn muốn nói thêm')}" placeholder="${t('Anything to add?', 'Bạn muốn nói thêm gì không?')}">${safe(words)}</textarea><small role="alert"></small></fieldset>${shop ? `<fieldset><label class="ws-o-drop" data-low>${ICON.clip}<span>${t('Add a photo', 'Thêm ảnh')}</span><input type="file" name="photos" accept="image/png,image/jpeg,image/webp" multiple></label><label class="ws-o-may"><input type="checkbox" name="may" value="yes"${may ? ' checked' : ''}><span>${t('You may show this in the shop, with my first name.', 'Cửa hàng được đăng lời này, kèm tên gọi của tôi.')}</span></label></fieldset>` : ''}<footer><span class="ws-o-far" hidden><i></i></span><button class="ws-o-btn" type="submit">${t('Send', 'Gửi')}${ICON.on}</button></footer></form></main>`, { plan: 'form' })
}

export function how(on: Ctx, order: Order, opts: { words?: string; wrong?: boolean; may?: boolean } = {}): string {
  return drawHow(on, order.asked!, mainOf(order), { ...opts, shop: on.box.all('site').some((one) => one.kind === 'shop' && one.on) })
}
export function howCase(on: Ctx, thread: Thread, opts: { words?: string; wrong?: boolean } = {}): string {
  const t = tr(on)
  return drawHow(on, thread.asked!, t('Our recent conversation', 'Cuộc trò chuyện vừa rồi'), opts)
}

/** What was sent for an order. Somebody who works here and opens a customer's page does not answer for them. */
export function said(on: Ctx, order: Order, { score, words, photos = [], may = false }: { score: string; words: string; photos?: Sent[]; may?: boolean }): { html: string; status: number } {
  const t = tr(on), now = () => on.box.one('order', order.id)!
  if (on.staff) return { html: over(on, t('This answer is theirs.', 'Câu trả lời này là của khách.'), t('What they told you is written down on the page of the customers.', 'Khách nói gì với bạn thì ghi ở trang khách hàng.')), status: 403 }
  if (askState(order.asked!, on.now, surveyOf(on.box).responseDays) !== 'open' || !/^[1-5]$/.test(score)) return askState(order.asked!, on.now, surveyOf(on.box).responseDays) === 'open' ? { html: how(on, order, { words, may, wrong: true }), status: 422 } : { html: how(on, order), status: order.asked!.got ? 200 : 409 }
  const stop = on.box.together(() => answered(on.box, order.id, { score: Number(score), words, may, photos: keepFiles(on.box, photos.filter((one) => /^image\/(png|jpeg|webp)$/.test(one.type)).slice(0, MOST_PHOTOS), on.now).map((id) => `kept:${id}`) }, undefined, on.now))
  return stop === 'score' ? { html: how(on, order, { words, may, wrong: true }), status: 422 } : { html: how(on, now()), status: stop && stop !== 'said' ? 409 : 200 }
}

/** What was sent for a closed case. */
export function saidCase(on: Ctx, thread: Thread, { score, words }: { score: string; words: string }): { html: string; status: number } {
  const t = tr(on), now = () => on.box.one('thread', thread.id)!
  if (on.staff) return { html: over(on, t('This answer is theirs.', 'Câu trả lời này là của khách.'), t('What they told you is written down on the page of the customers.', 'Khách nói gì với bạn thì ghi ở trang khách hàng.')), status: 403 }
  if (askState(thread.asked!, on.now, surveyOf(on.box).responseDays) !== 'open' || !/^[1-5]$/.test(score)) return askState(thread.asked!, on.now, surveyOf(on.box).responseDays) === 'open' ? { html: howCase(on, thread, { words, wrong: true }), status: 422 } : { html: howCase(on, thread), status: thread.asked!.got ? 200 : 409 }
  const stop = on.box.together(() => answeredCase(on.box, thread.id, { score: Number(score), words }, undefined, on.now))
  return stop === 'score' ? { html: howCase(on, thread, { words, wrong: true }), status: 422 } : { html: howCase(on, now()), status: stop && stop !== 'said' ? 409 : 200 }
}
