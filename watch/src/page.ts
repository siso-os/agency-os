// origin: siso build
// Self-contained zero-script HTML status page renderer with 90-day uptime bars and bilingual copy.
import { DAY, MINUTE } from './parts.ts'
import { clockIn, dayIn, type House, type Standing } from './round.ts'

interface Copy {
  okHeadline: string
  downHeadline: string
  blindHeadline: string
  neverChecked: string
  checkedAt: string
  statusUp: string
  statusDown: string
  statusBlind: string
  spanWide: string
  spanCompact: string
  todayLabel: string
  uptimePct: string
  incidentsTitle: string
  noIncidents: string
  ongoingSpan: string
  closedSpan: string
  minutesFmt: string
  hoursFmt: string
  switchLang: string
  barOpen: string
  barMinor: string
  barMedium: string
  barMajor: string
  barEmpty: string
}

const COPY: Record<'en' | 'vi', Copy> = {
  en: {
    okHeadline: 'All well',
    downHeadline: '{names} cannot be opened',
    blindHeadline: 'We could not look just now',
    neverChecked: 'Not looked yet',
    checkedAt: 'Looked at {when}',
    statusUp: 'Open',
    statusDown: 'Cannot be opened since {when}',
    statusBlind: 'Could not look since {when}',
    spanWide: '90 days ago',
    spanCompact: '45 days ago',
    todayLabel: 'Today',
    uptimePct: 'Open {n}% in 90 days',
    incidentsTitle: 'The last 14 days',
    noIncidents: 'Nothing went wrong.',
    ongoingSpan: 'since {from}, still so',
    closedSpan: '{from} to {to}, {long}',
    minutesFmt: '{n} min',
    hoursFmt: '{h} h {m} min',
    switchLang: 'Tiếng Việt',
    barOpen: 'open all day',
    barMinor: 'away under 15 minutes',
    barMedium: 'away under an hour',
    barMajor: 'away over an hour',
    barEmpty: 'not watched',
  },
  vi: {
    okHeadline: 'Mọi thứ đều ổn',
    downHeadline: '{names} đang không mở được',
    blindHeadline: 'Vừa rồi chưa kiểm tra được',
    neverChecked: 'Chưa kiểm tra lần nào',
    checkedAt: 'Đã xem lúc {when}',
    statusUp: 'Đang mở',
    statusDown: 'Không mở được từ {when}',
    statusBlind: 'Chưa kiểm tra được từ {when}',
    spanWide: '90 ngày trước',
    spanCompact: '45 ngày trước',
    todayLabel: 'Hôm nay',
    uptimePct: 'Mở {n}% trong 90 ngày',
    incidentsTitle: '14 ngày qua',
    noIncidents: 'Không có sự cố nào.',
    ongoingSpan: 'từ {from}, chưa xong',
    closedSpan: '{from} đến {to}, {long}',
    minutesFmt: '{n} phút',
    hoursFmt: '{h} giờ {m} phút',
    switchLang: 'English',
    barOpen: 'mở cả ngày',
    barMinor: 'gián đoạn dưới 15 phút',
    barMedium: 'gián đoạn dưới một giờ',
    barMajor: 'gián đoạn hơn một giờ',
    barEmpty: 'chưa theo dõi',
  },
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`)
}

function template(pattern: string, values: Record<string, string | number>): string {
  return pattern.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''))
}

function barDescription(code: string, copy: Copy): string {
  if (code === '0') return copy.barOpen
  if (code === '1') return copy.barMinor
  if (code === '2') return copy.barMedium
  if (code === '3') return copy.barMajor
  return copy.barEmpty
}

const SHEET_CSS = [
  ':root{color-scheme:light dark;--canvas:#f4f6fa;--card:#ffffff;--fg:#131720;--muted:#596171;--rule:#e3e6ee;--ok:#2c9b6b;--warn:#d6961a;--orange:#df6e2b;--err:#cd3939;--idle:#dde1e9}',
  '@media(prefers-color-scheme:dark){:root{--canvas:#0c0f15;--card:#141923;--fg:#f0f3f8;--muted:#9fa8b8;--rule:#252c38;--ok:#41b883;--warn:#e2ac3a;--orange:#ed884b;--err:#eb6262;--idle:#29303d}}',
  '*{box-sizing:border-box}body{margin:0;background:var(--canvas);color:var(--fg);font:15px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;-webkit-text-size-adjust:100%}',
  'main{max-width:760px;min-height:100vh;margin:0 auto;padding:clamp(28px,7vw,64px) clamp(20px,6vw,56px);background:var(--card)}',
  'header{display:flex;align-items:center;justify-content:space-between;gap:16px;font-weight:600}',
  'header a{padding:10px 0;color:var(--muted);font-weight:400;text-decoration:none}header a:hover{text-decoration:underline}',
  'h1{display:flex;align-items:center;gap:14px;margin:clamp(32px,8vw,60px) 0 6px;font-size:clamp(28px,6vw,40px);line-height:1.12;letter-spacing:-.025em;text-wrap:balance}',
  'h1 i{flex:none;width:16px;height:16px;border-radius:50%;background:var(--ok)}',
  'h1[data-how=bad] i{background:var(--err)}h1[data-how=blind] i{background:var(--warn)}',
  'h1+p{margin:0 0 clamp(28px,6vw,46px) 30px;color:var(--muted)}',
  'ul{margin:0;padding:0;list-style:none}.svc{padding:22px 0;border-top:1px solid var(--rule)}',
  '.svc-head{display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px}.svc-head b{font-size:17px}',
  '.svc-head em{font-style:normal;color:var(--muted)}.svc-head em[data-how=down]{color:var(--err);font-weight:600}',
  '.strip{display:flex;gap:2px;height:32px;margin:14px 0 8px}.strip i{flex:1;min-width:0;border-radius:2px;background:var(--idle)}',
  '.strip .c0{background:var(--ok)}.strip .c1{background:var(--warn)}.strip .c2{background:var(--orange)}.strip .c3{background:var(--err)}',
  '.meta{display:flex;justify-content:space-between;color:var(--muted);font-size:13px;font-variant-numeric:tabular-nums}',
  '.compact{display:none}h2{margin:42px 0 8px;font-size:17px}',
  '.log li{display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px 16px;padding:14px 0;border-top:1px solid var(--rule);font-variant-numeric:tabular-nums}',
  '.log span,.quiet{color:var(--muted)}.quiet{margin:0}',
  '@media(max-width:560px){.strip{gap:1px}.strip i:nth-child(-n+45){display:none}.compact{display:inline}.wide{display:none}}',
].join('')

export function page(now: number, house: House, stands: Standing, lang: 'en' | 'vi'): string {
  const copy = COPY[lang]
  const nameIdx = lang === 'vi' ? 1 : 0
  const todayLabel = dayIn(now, house.zone, lang)

  const formatTime = (ts: number): string => {
    const d = dayIn(ts, house.zone, lang)
    const c = clockIn(ts, house.zone, lang)
    return d === todayLabel ? c : `${d}, ${c}`
  }

  const formatDuration = (ms: number): string => {
    const mins = Math.max(1, Math.round(ms / MINUTE))
    return mins < 60
      ? template(copy.minutesFmt, { n: mins })
      : template(copy.hoursFmt, { h: Math.floor(mins / 60), m: mins % 60 })
  }

  const downParts = stands.parts.filter((part) => part.state === 'down')
  const blindParts = stands.parts.filter((part) => part.state === 'blind')
  const overall: 'bad' | 'blind' | 'well' = downParts.length
    ? 'bad'
    : blindParts.length || !stands.parts.length
      ? 'blind'
      : 'well'

  const headline =
    overall === 'bad'
      ? template(copy.downHeadline, { names: downParts.map((p) => p.name[nameIdx]).join(', ') })
      : overall === 'blind'
        ? stands.looked
          ? copy.blindHeadline
          : copy.neverChecked
        : copy.okHeadline

  const labelById = new Map(stands.parts.map((part) => [part.id, part.name[nameIdx]]))

  const serviceRows = stands.parts
    .map((part) => {
      const stateCopy =
        part.state === 'up'
          ? copy.statusUp
          : template(part.state === 'down' ? copy.statusDown : copy.statusBlind, {
              when: formatTime(part.since),
            })

      const barsHtml = Array.from(part.bars)
        .map((code, idx) => {
          const dayText = dayIn(now - (89 - idx) * DAY, 'UTC', lang)
          const cls = code === ' ' ? '' : ` class="c${code}"`
          return `<i${cls} title="${dayText}: ${barDescription(code, copy)}"></i>`
        })
        .join('')

      const shareText = part.share === undefined ? '' : template(copy.uptimePct, { n: part.share })
      const aria = shareText || copy.barEmpty

      return [
        '<li class="svc">',
        `<div class="svc-head"><b>${escapeHtml(part.name[nameIdx])}</b><em data-how="${part.state}">${stateCopy}</em></div>`,
        `<div class="strip" role="img" aria-label="${aria}">${barsHtml}</div>`,
        `<div class="meta"><span><span class="wide">${copy.spanWide}</span><span class="compact">${copy.spanCompact}</span></span><span>${shareText}</span><span>${copy.todayLabel}</span></div>`,
        '</li>',
      ].join('')
    })
    .join('')

  const incidentRows = stands.past
    .map((incident) => {
      const title = escapeHtml(labelById.get(incident.id) ?? incident.id)
      let rangeText: string
      if (incident.to === undefined) {
        rangeText = template(copy.ongoingSpan, { from: formatTime(incident.from) })
      } else {
        const sameDay = dayIn(incident.from, house.zone, lang) === dayIn(incident.to, house.zone, lang)
        const endText = sameDay ? clockIn(incident.to, house.zone, lang) : formatTime(incident.to)
        rangeText = template(copy.closedSpan, {
          from: formatTime(incident.from),
          to: endText,
          long: formatDuration(incident.to - incident.from),
        })
      }
      return `<li><b>${title}</b><span>${rangeText}</span></li>`
    })
    .join('')

  const altLang = lang === 'vi' ? 'en' : 'vi'
  const pageTitle = escapeHtml(house.name ? `${house.name}: ${headline}` : headline)
  const subtitle = stands.looked ? template(copy.checkedAt, { when: formatTime(stands.looked) }) : ''
  const logSection = incidentRows
    ? `<ul class="log">${incidentRows}</ul>`
    : `<p class="quiet">${copy.noIncidents}</p>`

  return [
    `<!doctype html><html lang="${lang}">`,
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width,initial-scale=1">',
    '<meta http-equiv="refresh" content="60">',
    `<title>${pageTitle}</title>`,
    `<style>${SHEET_CSS}</style>`,
    '<main>',
    `<header><span>${escapeHtml(house.name)}</span><a href="?lang=${altLang}" hreflang="${altLang}">${copy.switchLang}</a></header>`,
    `<h1 data-how="${overall}"><i></i>${escapeHtml(headline)}</h1>`,
    `<p>${subtitle}</p>`,
    `<ul>${serviceRows}</ul>`,
    `<h2>${copy.incidentsTitle}</h2>`,
    logSection,
    '</main></html>',
  ].join('')
}
