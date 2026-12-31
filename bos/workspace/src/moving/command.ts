// origin: siso build. Moving a business from the command line, beside `backup` and `back` in `server/start.ts`:
//   npm start -- move-in <file> [--dry] [--leave order/1041,payment/77]     npm start -- move-undo [--dry] [--keep]     npm start -- move-back <file>
// With `--json` it says the whole of it for a program, and what it would not do is an answer too: the page asks it that way (`desk.ts`).
import { existsSync } from 'node:fs'
import { resolve } from 'node:path'
import { writeBack } from './back.ts'
import { AREAS, type Area } from './format.ts'
import { Refused, read, type Report } from './move.ts'
import { change, look, moveIn } from './run.ts'
import { Stays, kindsSaid, undo } from './undo.ts'
import { areaWord } from './words.ts'

export const MOVES = ['move-in', 'move-undo', 'move-back'] as const
const TOLD = 20
/** What a run did or would do, a line for each area, and then every line that stays out with its reason. */
export function told(report: Report, vi: boolean): string {
  const say = (en: string, viet: string) => (vi ? viet : en), words = { make: say('new', 'mới'), there: say('here already', 'đã có'), change: say('changed', 'thay đổi'), kept: say('changed here and kept', 'đã sửa ở đây, giữ nguyên'), gone: say('taken out', 'đã xoá'), out: say('left out', 'bỏ lại') }
  const lines = AREAS.flatMap((area) => { const all = report.areas[area]; return all ? [`  ${areaWord(area, vi)}: ${(Object.keys(words) as (keyof typeof words)[]).filter((does) => all[does]).map((does) => `${all[does]} ${words[does]}`).join(', ')}`] : [] })
  const outs = report.out.slice(0, TOLD).map((one) => `  ${say('line', 'dòng')} ${one.line} ${one.area ? `${one.area}/${one.id}` : ''}: ${one.words}`), more = report.outs - outs.length
  return [...lines, ...(outs.length ? ['', say('These stay out:', 'Những dòng bị bỏ lại:'), ...outs, ...(more > 0 ? [say(`  and ${more} more`, `  và ${more} dòng nữa`)] : [])] : []), ...(report.fetch ? ['', say(`${report.fetch} files lie elsewhere and still have to be copied.`, `Còn ${report.fetch} tệp ở nơi khác cần sao chép.`)] : []), ...(report.stops.length ? ['', ...report.stops] : [])].join('\n')
}
/** Answers what is said when it went well. Throws with plain words when nothing was done. */
export async function movingCommand(what: (typeof MOVES)[number], given: readonly string[], data: string): Promise<string> {
  const flags = new Set(given.filter((one) => one.startsWith('--'))), at = given.indexOf('--leave'), leave = at < 0 ? [] : (given[at + 1] ?? '').split(',').filter(Boolean), name = given.find((one, n) => !one.startsWith('--') && (at < 0 || n !== at + 1)), dry = flags.has('--dry'), plain = flags.has('--json')
  for (const one of flags) if (!['--dry', '--leave', '--keep', '--json'].includes(one)) throw new Error(`No such choice: ${one}.`)
  const vi = look(data, (run) => read(run, 'house')[0]?.lang === 'vi'), say = (en: string, viet: string) => (vi ? viet : en)
  // Without the two dashes npm takes `--dry` for its own (`--dry-run`) and nothing of it arrives here: what was meant as a look would be written.
  if (['dry_run', 'leave', 'keep'].some((one) => process.env[`npm_config_${one}`])) throw new Error(say(`npm kept a choice for itself, so nothing was done. Put two dashes first: npm start -- ${what} …`, `npm đã giữ lại một lựa chọn nên chưa làm gì. Hãy đặt hai dấu gạch trước: npm start -- ${what} …`))
  if (what === 'move-undo') {
    const work = (run: Parameters<typeof undo>[0]) => undo(run, { dry, keep: flags.has('--keep'), vi })
    try { const done = dry ? look(data, work) : await change(data, work); if (plain) return JSON.stringify({ ok: true, undone: done }); const stays = Object.keys(done.stays).length ? say(` These stay, because they are used here: ${kindsSaid(done.stays, false)}.`, ` Những mục được giữ vì đang dùng ở đây: ${kindsSaid(done.stays, true)}.`) : ''; return `${dry ? say('It would take back', 'Sẽ hoàn tác') : say('Taken back:', 'Đã hoàn tác:')} ${done.out} ${say('things out', 'mục bị xoá')}, ${done.back} ${say('put back as they were', 'mục trở lại như cũ')}.${stays}` } catch (error) { if (plain && error instanceof Stays) return JSON.stringify({ ok: false, words: error.message, undone: error.undone }); if (error instanceof Stays) throw new Error(`${error.message}${Object.keys(error.undone.used).length ? ' (--keep)' : ''}`); throw error }
  }
  if (!name) throw new Error(say('Which file?', 'Tệp nào?'))
  const file = resolve(name)
  if (what === 'move-back') {
    if (existsSync(file)) throw new Error(say(`${file} is there already.`, `${file} đã có rồi.`))
    const done = look(data, (run) => writeBack(run, file)); if (plain) return JSON.stringify({ ok: true, back: done })
    const areas = Object.entries(done.areas).map(([area, all]) => `  ${areaWord(area as Area, vi)}: ${all.new} ${say('new', 'mới')}, ${all.changed} ${say('changed', 'thay đổi')}, ${all.gone} ${say('taken out', 'đã xoá')}`)
    return [`${file}`, ...(areas.length ? areas : [say('  Nothing was made or changed here since.', '  Chưa có gì mới ở đây.')]), ...(done.evened.length ? [say(`Right in total, with one line that evens out a discount or a charge: ${done.evened.slice(0, TOLD).join(', ')}${done.evened.length > TOLD ? ` +${done.evened.length - TOLD}` : ''}`, `Tổng đúng, có một dòng bù cho giảm giá hoặc phụ phí: ${done.evened.slice(0, TOLD).join(', ')}${done.evened.length > TOLD ? ` +${done.evened.length - TOLD}` : ''}`)] : []), ...(Object.keys(done.not).length ? [say(`Not in the file, because it has no line for them: ${kindsSaid(done.not, false)}.`, `Không có trong tệp vì định dạng chưa hỗ trợ: ${kindsSaid(done.not, true)}.`)] : []), ...(done.hand.length ? [say('These need a hand:', 'Cần xử lý tay:'), ...done.hand.slice(0, TOLD).map((one) => `  ${one.area}/${one.id}: ${one.why}`), ...(done.hand.length > TOLD ? [`  +${done.hand.length - TOLD}`] : [])] : [])].join('\n')
  }
  try { const report = await moveIn(data, file, { dry, leave, vi }); if (plain) return JSON.stringify({ ok: true, report }); return `${dry ? say('A look only, nothing was written.', 'Chỉ xem trước, chưa ghi gì.') : say('All of it is in, and it was counted again from what is stored.', 'Đã chuyển xong và đã đếm lại từ dữ liệu được lưu.')}\n${told(report, vi)}` } catch (error) { if (plain && error instanceof Refused) return JSON.stringify({ ok: false, words: error.message, report: error.report }); if (error instanceof Refused) throw new Error(`${say('Nothing was written.', 'Chưa ghi gì.')}\n${told(error.report, vi)}`); throw error }
}
