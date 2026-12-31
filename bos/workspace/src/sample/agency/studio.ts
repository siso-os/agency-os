// origin: siso build. What the agency of the sample has in studio: a film on its third day of cutting, one with a new version since somebody said yes, one
// half filmed, three that are out and did well or as usual, a poster and an advert. Nobody and nothing in it exists; the pictures are free for all.
import type { Clip, Held } from '../../base/model.ts'
import type { EditFile, EditItem } from '../../studio/edit-types.ts'
import { EMPTY_STYLE } from '../../studio/edit-types.ts'
import type { Agency } from './open.ts'

type Told = [id: string, kind: EditItem['kind'], name: string, start: number, duration: number, params: Record<string, unknown>, source: EditItem['source'], reason?: string]
const TRACK: Record<EditItem['kind'], EditItem['track']> = { clip: 'video', caption: 'text', question: 'text', zoom: 'fx', pulse: 'fx', emoji: 'fx', graphic: 'look', filter: 'look', music: 'audio', sfx: 'audio' }
const cut = (title: string, version: number, duration: number, look: string, all: Told[]): EditFile => ({
  file: `${title}.json`, version, title, duration, ratio: '9:16', strength: 'more', style: { ...structuredClone(EMPTY_STYLE), captionPreset: look }, cuts: all.filter((one) => one[1] === 'clip').map((one) => one[3]),
  items: all.map(([id, kind, name, start, length, params, source, reason = '']) => ({ id, track: TRACK[kind], kind, name, start, duration: length, params, source, reason, enabled: true })),
})

export function studioOf(a: Agency): Held {
  const { at, on, t } = a
  /** Its films and stills, each left out where they lie nowhere. */
  const lies = <K extends string>(key: K, name: string) => { const src = a.media(`studio/${name}`); return (src ? { [key]: src } : {}) as Partial<Record<K, string>> }
  const film = (name: string) => ({ ...lies('url', `${name}.mp4`), ...lies('poster', `${name}.webp`) }), take = (name: string) => ({ ...lies('file', `${name}.mp4`), ...lies('still', `${name}.webp`), kept: true })
  const lantern = cut('soundcheck', 2, 14, 'classic', [
    ['v1', 'clip', t('Onto the stage', 'Bước lên sân khấu'), 0, 3.2, { inPt: 0, mediaId: 's1', angle: 'walk', vol: 100 }, 'ref'],
    ['v2', 'clip', t('Hands on the keys', 'Tay trên phím đàn'), 3.2, 3.8, { inPt: 0.4, mediaId: 's2', angle: 'hands', vol: 80 }, 'ref', t('Cut on the beat', 'Cắt đúng nhịp')],
    ['v3', 'clip', t('The microphone', 'Chiếc micro'), 7, 3.6, { inPt: 0, mediaId: 's3', angle: 'close', vol: 100 }, 'you'],
    ['v4', 'clip', t('The whole hall', 'Cả khán phòng'), 10.6, 3.4, { inPt: 0.2, mediaId: 's4', angle: 'wide', vol: 100 }, 'ref', t('Room for the last words', 'Chừa chỗ cho dòng cuối')],
    ['c1', 'caption', t('First line', 'Dòng đầu'), 0, 3, { text: t('First look', 'Hé lộ'), size: 104, y: 74 }, 'you'],
    ['c2', 'caption', t('Second line', 'Dòng hai'), 3.4, 3.2, { text: t('One quiet hour', 'Một giờ yên tĩnh'), size: 96, y: 76 }, 'auto', t('From what is to be said', 'Lấy từ lời nói')],
    ['c3', 'caption', t('Last line', 'Dòng cuối'), 10.8, 2.8, { text: t('Friday, 20.00', 'Thứ Sáu, 20.00'), size: 100, y: 74 }, 'auto', t('Says when to come', 'Nói khi nào đến')],
    ['fx1', 'zoom', t('Slowly closer', 'Từ từ lại gần'), 0.6, 1.8, { from: 100, to: 114, ease: 'smooth' }, 'auto', t('Draws the eye in', 'Kéo mắt vào hình')],
    ['fx2', 'pulse', t('On the beat', 'Theo nhịp'), 7, 0.9, { amount: 8 }, 'auto', t('Where the shot changes', 'Chỗ đổi cảnh')],
    ['lk1', 'filter', t('Warm', 'Ấm'), 0, 14, { name: 'warm', intensity: 45 }, 'ref', t('Fits the evening', 'Hợp buổi tối')],
    ['au1', 'music', t('Soft piano', 'Piano nhẹ'), 0, 14, { vol: 65 }, 'ref'],
    ['au2', 'sfx', t('Whoosh', 'Vút'), 3.1, 0.4, { cue: 'whoosh', vol: 70 }, 'auto', t('Where the shot changes', 'Chỗ đổi cảnh')],
    ['au3', 'sfx', t('Pop', 'Bụp'), 10.8, 0.35, { cue: 'pop', vol: 80 }, 'you'],
  ])
  const street = t('The street', 'Con phố'), hall = t('The hall', 'Khán phòng'), curtain = t('The curtain', 'Tấm màn'), stage = t('The stage', 'Sân khấu'), tonight = t('Tonight', 'Tối nay'), doors = t('Doors 19.30', 'Mở cửa 19.30')
  const evening = [
    cut('evening', 1, 12, 'classic', [['a', 'clip', street, 0, 5, { inPt: 0, mediaId: 'p2-s1' }, 'you'], ['b', 'clip', hall, 5, 4, { inPt: 0, mediaId: 'p2-s2' }, 'you'], ['c', 'clip', curtain, 9, 3, { inPt: 0, mediaId: 'p2-s3' }, 'you'], ['x', 'caption', tonight, 0.6, 3.8, { text: tonight, size: 104, y: 70 }, 'you'], ['y', 'caption', doors, 5.4, 3.2, { text: doors, size: 104, y: 90 }, 'you']]),
    cut('evening', 2, 11, 'classic', [['a', 'clip', street, 0, 5, { inPt: 0, mediaId: 'p2-s1' }, 'you'], ['d', 'clip', stage, 5, 2, { inPt: 0, mediaId: 'p2-s4' }, 'you'], ['b', 'clip', hall, 7, 4, { inPt: 0, mediaId: 'p2-s2' }, 'you'], ['x', 'caption', tonight, 0.6, 3.8, { text: tonight, size: 104, y: 70 }, 'you'], ['y', 'caption', doors, 7.4, 3.2, { text: doors, size: 104, y: 70 }, 'you']]),
  ] as const

  const clips: Clip[] = [
    {
      id: 'pm-clip-1',
      title: t('Lantern Yard soundcheck', 'Kiểm tra âm thanh Lantern Yard'),
      kind: 'short',
      ratio: '9:16',
      state: 'cutting',
      for: { of: 'outlet', id: 'pm-main', label: 'Paper Moon' },
      maker: 'clara',
      filmer: 'hugo',
      cutter: 'iris',
      checker: 'clara',
      due: on(1),
      brief: t('What the hall looks like an hour before the doors open.', 'Khán phòng trông thế nào một giờ trước khi mở cửa.'),
      light: t('One warm lamp from the side', 'Một đèn ấm từ bên hông'),
      script: t('Three lights. One quiet hour. See you on Friday at eight.', 'Ba ánh đèn. Một giờ yên tĩnh. Hẹn thứ Sáu lúc tám giờ.'),
      shots: [
        { id: 's1', order: 1, label: t('Onto the stage', 'Bước lên sân khấu'), frame: 'walk', seconds: 3.2, ...take('take-stage') },
        { id: 's2', order: 2, label: t('Hands on the keys', 'Tay trên phím đàn'), frame: 'hands', seconds: 3.8, ...take('take-hands') },
        { id: 's3', order: 3, label: t('The microphone', 'Chiếc micro'), frame: 'close', seconds: 3.6, ...take('take-mic') },
        { id: 's4', order: 4, label: t('The whole hall', 'Cả khán phòng'), frame: 'wide', seconds: 3.4, ...take('take-hall') },
      ],
      versions: [
        { id: 'pm1-v1', label: '1', n: 1, duration: 14, by: 'reel', at: at(-2, 14), source: 'auto', ...film('lantern-1'), note: t('A first cut by the machine', 'Bản đầu do máy dựng') },
        { id: 'pm1-v2', label: '2', n: 2, duration: 14, by: 'hugo', at: at(-1, 16), source: 'human', ...film('lantern-2'), note: t('Shorter start, and words', 'Mở đầu ngắn hơn, và có chữ'), edit: lantern },
      ],
      remarks: [],
      approvals: [],
      rights: { where: ['Instagram', 'TikTok'], until: on(90) },
      by: 'clara',
      at: at(-1, 16),
      made: at(-4, 10),
    },
    {
      id: 'pm-clip-2',
      title: t('Evening lights', 'Ánh đèn buổi tối'),
      kind: 'short',
      ratio: '9:16',
      state: 'check',
      for: { of: 'outlet', id: 'pm-main', label: 'Paper Moon' },
      maker: 'clara',
      filmer: 'hugo',
      cutter: 'hugo',
      checker: 'iris',
      due: on(0),
      brief: t('Ten seconds for tonight. The street first, then the hall.', 'Mười giây cho tối nay. Con phố trước, rồi khán phòng.'),
      light: t('After sunset, only the lamps of the street', 'Sau hoàng hôn, chỉ có đèn đường'),
      shots: [
        { id: 'p2-s1', order: 1, label: t('The street', 'Con phố'), frame: 'wide', seconds: 5, ...take('take-street') },
        { id: 'p2-s2', order: 2, label: t('The hall', 'Khán phòng'), frame: 'low', seconds: 4, ...take('take-hall') },
        { id: 'p2-s3', order: 3, label: t('The curtain', 'Tấm màn'), frame: 'detail', seconds: 3, ...take('take-curtain') },
        { id: 'p2-s4', order: 4, label: t('The stage', 'Sân khấu'), frame: 'stand', seconds: 2, ...take('take-stage') },
      ],
      versions: [
        { id: 'pm2-v1', label: '1', n: 1, duration: 12, by: 'hugo', at: at(-2, 11), source: 'human', ...film('evening-1'), edit: evening[0] },
        { id: 'pm2-v2', label: '2', n: 2, duration: 11, by: 'hugo', at: at(0, 9), source: 'human', ...film('evening-2'), edit: evening[1] },
      ],
      remarks: [
        { id: 'rm-1', version: 'pm2-v2', atSec: 2.5, draw: { x: 18, y: 60, w: 64, h: 20 }, text: t('A little darker here, so the word stands out', 'Tối hơn một chút ở đây để chữ nổi lên'), by: 'iris', at: at(0, 10) },
        { id: 'rm-2', version: 'pm2-v2', atSec: 5.8, text: t('This new shot is lovely', 'Cảnh mới này rất đẹp'), by: 'clara', at: at(0, 11), done: true },
      ],
      approvals: [
        { id: 'ap-1', version: 'pm2-v1', by: 'iris', at: at(-1, 18), decision: 'yes' },
      ],
      rights: { where: ['Instagram', 'YouTube'], until: on(60) },
      share: { key: 'pmReview2026OpenKey01', until: on(21), by: 'clara', at: at(-1, 15) },
      by: 'clara',
      at: at(0, 11),
      made: at(-3, 9),
    },
    {
      id: 'pm-clip-3',
      title: t('Coffee before the show', 'Cà phê trước giờ diễn'),
      kind: 'short',
      ratio: '9:16',
      state: 'asked',
      for: { of: 'outlet', id: 'pm-main', label: 'Paper Moon' },
      maker: 'leila',
      filmer: 'hugo',
      cutter: 'reel',
      checker: 'clara',
      due: on(-1),
      brief: t('The quiet hour before a show, filmed with a phone.', 'Giờ yên tĩnh trước buổi diễn, quay bằng điện thoại.'),
      light: t('Stand by the window and switch the ceiling light off', 'Đứng cạnh cửa sổ và tắt đèn trần'),
      script: t('Two hours to go. First, a coffee.', 'Còn hai giờ nữa. Trước hết, một ly cà phê.'),
      shots: [
        { id: 'p3-s1', order: 1, label: t('Kettles on the shelf', 'Những chiếc ấm trên kệ'), frame: 'wide', seconds: 3, kept: true, ...lies('file', 'coffee.mp4'), ...lies('still', 'still-kettles.webp') },
        { id: 'p3-s2', order: 2, label: t('Pouring the water', 'Rót nước'), frame: 'hands', seconds: 4, ...lies('still', 'still-pour.webp'), line: t('Say nothing. Let the water be heard.', 'Không nói gì. Để nghe tiếng nước.') },
        { id: 'p3-s3', order: 3, label: t('The first cup', 'Ly đầu tiên'), frame: 'top', seconds: 3, ...lies('still', 'still-cup.webp') },
        { id: 'p3-s4', order: 4, label: t('The guitar waits', 'Cây đàn đang chờ'), frame: 'detail', seconds: 3, ...lies('still', 'still-headstock.webp') },
      ],
      example: lies('url', 'coffee.mp4'),
      versions: [],
      remarks: [],
      approvals: [],
      rights: { where: ['TikTok', 'Instagram'], until: on(45) },
      by: 'leila',
      at: at(-1, 10),
      made: at(-2, 14),
    },
    {
      id: 'pm-clip-4',
      title: t('Friday warm-up acoustic', 'Khởi động acoustic thứ Sáu'),
      kind: 'short',
      ratio: '9:16',
      state: 'out',
      for: { of: 'outlet', id: 'pm-main', label: 'Paper Moon' },
      maker: 'clara',
      filmer: 'hugo',
      cutter: 'hugo',
      checker: 'iris',
      due: on(-2),
      shots: [
        { id: 'p4-s1', order: 1, label: t('The first chord', 'Hợp âm đầu'), frame: 'medium', seconds: 4, kept: true, ...lies('file', 'acoustic.mp4'), ...lies('still', 'still-guitar.webp') },
      ],
      versions: [
        { id: 'pm4-v1', label: '1', n: 1, duration: 10, by: 'hugo', at: at(-4, 12), source: 'human', ...film('acoustic') },
      ],
      remarks: [],
      approvals: [{ id: 'ap-4', version: 'pm4-v1', by: 'iris', at: at(-3, 10), decision: 'yes' }],
      posted: [{ id: 'po-4', outlet: 'TikTok', at: on(-2), views: 14800, likes: 1320, shares: 240, saves: 410 }],
      rights: { where: ['TikTok', 'Instagram'], until: on(120) },
      by: 'clara',
      at: at(-2, 19),
      made: at(-6, 12),
    },
    {
      id: 'pm-clip-5',
      title: t('One guitar, one blanket', 'Một cây đàn, một tấm chăn'),
      kind: 'photo',
      ratio: '1:1',
      state: 'out',
      for: { of: 'outlet', id: 'pm-main', label: 'Paper Moon' },
      maker: 'leila',
      filmer: 'elsa',
      due: on(-1),
      shots: [
        { id: 'p5-s1', order: 1, label: t('The guitar on its blanket', 'Cây đàn trên tấm chăn'), frame: 'top', kept: true, ...lies('still', 'set.webp') },
      ],
      versions: [
        { id: 'pm5-v1', label: '1', n: 1, by: 'elsa', at: at(-2, 15), source: 'upload', ...lies('url', 'set.webp'), ...lies('poster', 'set.webp') },
      ],
      remarks: [],
      approvals: [{ id: 'ap-5', version: 'pm5-v1', by: 'clara', at: at(-1, 9), decision: 'yes' }],
      posted: [{ id: 'po-5', outlet: 'Instagram', at: on(-1), views: 4200, likes: 380, shares: 44, saves: 112 }],
      upload: { key: 'pmUploadRawTakes30DayA', until: on(30), by: 'elsa', at: at(-1, 8), folder: t('The guitar, all pictures', 'Cây đàn, toàn bộ ảnh'), count: 6 },
      rights: { where: ['Instagram', t('our own site', 'trang của mình')], until: on(180) },
      by: 'leila',
      at: at(-1, 14),
      made: at(-5, 11),
    },
    {
      id: 'pm-clip-6',
      title: t('How we light the stage', 'Cách bố trí đèn sân khấu'),
      kind: 'video',
      ratio: '16:9',
      state: 'out',
      for: { of: 'outlet', id: 'pm-main', label: 'Paper Moon' },
      maker: 'mateo',
      filmer: 'elsa',
      cutter: 'hugo',
      due: on(-3),
      shots: [
        { id: 'p6-s1', order: 1, label: t('The hall from the back', 'Khán phòng từ phía sau'), frame: 'wide', seconds: 4, kept: true, ...lies('still', 'lights.webp') },
      ],
      versions: [
        { id: 'pm6-v1', label: '1', n: 1, duration: 12, by: 'hugo', at: at(-5, 17), source: 'human', ...film('lights') },
      ],
      remarks: [],
      approvals: [{ id: 'ap-6', version: 'pm6-v1', by: 'mateo', at: at(-4, 10), decision: 'yes' }],
      posted: [{ id: 'po-6', outlet: 'YouTube', at: on(-3), views: 5100, likes: 290, shares: 68, saves: 145 }],
      rights: { where: ['YouTube'], until: on(8), note: t('Ask for the music again before then.', 'Trước ngày đó hãy xin lại quyền dùng nhạc.') },
      by: 'mateo',
      at: at(-3, 18),
      made: at(-9, 10),
    },
    {
      id: 'pm-clip-7',
      title: t('Poster for the winter show', 'Áp phích đêm diễn mùa đông'),
      kind: 'poster',
      ratio: '4:5',
      state: 'idea',
      for: { of: 'outlet', id: 'pm-main', label: 'Paper Moon' },
      maker: 'leila',
      due: on(4),
      brief: t('One microphone, warm light and two lines of words.', 'Một chiếc micro, ánh đèn ấm và hai dòng chữ.'),
      shots: [
        { id: 'p7-s1', order: 1, label: t('The microphone from below', 'Chiếc micro từ dưới lên'), frame: 'low' },
      ],
      ...lies('still', 'poster.webp'),
      versions: [],
      remarks: [],
      approvals: [],
      by: 'leila',
      at: at(0, 8),
      made: at(-1, 16),
    },
    {
      id: 'pm-clip-8',
      title: t('Doors open at half past seven', 'Mở cửa lúc bảy rưỡi'),
      kind: 'ad',
      ratio: '9:16',
      state: 'ready',
      for: { of: 'outlet', id: 'pm-main', label: 'Paper Moon' },
      maker: 'clara',
      cutter: 'reel',
      due: on(1),
      shots: [
        { id: 'p8-s1', order: 1, label: t('The curtain opens', 'Tấm màn mở ra'), frame: 'split', seconds: 3, ...take('take-curtain') },
      ],
      versions: [
        { id: 'pm8-v1', label: '1', n: 1, duration: 9, by: 'reel', at: at(-1, 19), source: 'auto', ...film('doors') },
      ],
      remarks: [],
      approvals: [{ id: 'ap-8', version: 'pm8-v1', by: 'iris', at: at(0, 8), decision: 'yes' }],
      rights: { where: ['Instagram', 'TikTok'], until: on(30) },
      by: 'clara',
      at: at(0, 8),
      made: at(-2, 12),
    },
  ]

  return { clip: clips }
}
