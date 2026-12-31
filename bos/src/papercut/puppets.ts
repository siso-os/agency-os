// origin: own build. The customers to practise with, cut from paper: each is a tree of pieces that turn around a pin, so one face can be cross, listen, be glad
// or go. No picture is loaded and nothing is drawn here: shapes, colours and pins. `puppet.tsx` pins them together, `puppet.css` moves them.
export interface Piece { /** What moves it (`puppet.css`). */ is?: string; /** Where its pin is, in the stage of 320 by 320. */ pin?: [x: number, y: number]; d?: string; fill?: string; /** A line instead of a shape: its colour and how wide. */ line?: [colour: string, wide: number]; /** Lies on what is under it, without a shadow of its own. */ flat?: true; /** The same once more, on the other side. */ twin?: true; in?: Piece[] }
export interface Puppet { /** The paper behind. */ paper: string; /** They come in from the side, a little more with every kind word. */ peeks?: true; pieces: Piece[] }

const INK = '#241a16', CREAM = '#f4e7cd'
const round = (x: number, y: number, rx: number, ry = rx) => `M${x - rx} ${y}A${rx} ${ry} 0 1 0 ${x + rx} ${y}A${rx} ${ry} 0 1 0 ${x - rx} ${y}Z`
/** An eye with a heavy lid: the ball, what looks, the lid over it, the one that blinks and the one that lifts from below when they smile. */
const eye = (x: number, y: number, r: number, ball: string, lid: string): Piece => ({ is: 'cp-eye', pin: [x, y], in: [
  { d: round(x, y, r * 1.12, r), fill: ball }, { is: 'cp-pupil', pin: [x, y], flat: true, in: [{ d: round(x, y, r * .5), fill: INK, flat: true }, { d: round(x - r * .17, y - r * .19, r * .14), fill: '#fff8e8', flat: true }] },
  { is: 'cp-lid', pin: [x, y - r * 1.3], d: `M${x - r * 1.32} ${y - r * .06}Q${x - r * 1.3} ${y - r * 1.42} ${x} ${y - r * 1.42}Q${x + r * 1.3} ${y - r * 1.42} ${x + r * 1.32} ${y - r * .06}Q${x} ${y + r * .2} ${x - r * 1.32} ${y - r * .06}Z`, fill: lid },
  { is: 'cp-blink', pin: [x, y - r * 1.3], d: `M${x - r * 1.3} ${y - r * .2}Q${x - r * 1.3} ${y - r * 1.42} ${x} ${y - r * 1.42}Q${x + r * 1.3} ${y - r * 1.42} ${x + r * 1.3} ${y - r * .2}Q${x + r * 1.2} ${y + r * 1.12} ${x} ${y + r * 1.12}Q${x - r * 1.2} ${y + r * 1.12} ${x - r * 1.3} ${y - r * .2}Z`, fill: lid, flat: true },
  { is: 'cp-under', pin: [x, y + r * 1.4], d: `M${x - r * 1.34} ${y + r * .72}Q${x} ${y - r * .62} ${x + r * 1.34} ${y + r * .72}Q${x + r * .9} ${y + r * 1.4} ${x} ${y + r * 1.4}Q${x - r * .9} ${y + r * 1.4} ${x - r * 1.34} ${y + r * .72}Z`, fill: lid, flat: true },
] })
/** The three mouths of one face, of which one is seen. */
const mouths = (x: number, y: number, wide: number, line = 3.4): Piece => ({ is: 'cp-mouth', pin: [x, y], flat: true, in: [
  { is: 'cp-m-cross', d: `M${x - wide} ${y + wide * .34}Q${x} ${y - wide * .42} ${x + wide} ${y + wide * .34}`, line: [INK, line], flat: true },
  { is: 'cp-m-calm', d: `M${x - wide * .8} ${y}Q${x} ${y + wide * .1} ${x + wide * .8} ${y}`, line: [INK, line], flat: true },
  { is: 'cp-m-glad', d: `M${x - wide} ${y - wide * .2}Q${x} ${y + wide * .82} ${x + wide} ${y - wide * .2}`, line: [INK, line], flat: true },
] })
const brow = (x: number, y: number, wide: number, fill: string): Piece => ({ is: 'cp-brow', pin: [x, y], d: `M${x - wide} ${y - 4}Q${x} ${y - 9} ${x + wide} ${y - 3}L${x + wide - 1} ${y + 3}Q${x} ${y - 1} ${x - wide} ${y + 4}Z`, fill, twin: true })

/** Hanna Wolf: a red coat, and the parcel that came empty. */
const WOLF: Puppet = { paper: '#2c3b52', pieces: [
  { is: 'cp-body', pin: [160, 320], in: [
    { d: 'M58 340C60 262 96 222 160 222C224 222 260 262 262 340Z', fill: '#96303a' }, { d: 'M160 340L108 236Q132 214 160 262Q188 214 212 236Z', fill: '#b3434a' }, { d: 'M160 340L136 252Q148 246 160 268Q172 246 184 252Z', fill: '#e8dcc4' },
  ] },
  { is: 'cp-head', pin: [160, 226], in: [
    { d: 'M100 206L112 238L124 224L136 254L148 238L160 264L172 238L184 254L196 224L208 238L220 206Q160 176 100 206Z', fill: '#b8b6b2' },
    { is: 'cp-ear', pin: [112, 104], twin: true, in: [{ d: 'M88 124C84 90 82 62 88 38C108 50 130 72 146 98Z', fill: '#565d6b' }, { d: 'M98 106C95 86 95 72 97 60C108 68 119 80 128 94Z', fill: '#c08a80', flat: true }] },
    { d: 'M160 72C200 72 226 94 232 126L254 150L234 152L242 174L217 172C205 200 184 218 160 220C136 218 115 200 103 172L78 174L86 152L66 150L88 126C94 94 120 72 160 72Z', fill: '#6b7280' },
    { d: 'M160 74C170 74 178 92 172 118L160 140L148 118C142 92 150 74 160 74Z', fill: '#4c5361', flat: true },
    { d: 'M160 126C172 104 208 106 214 134C214 162 194 184 160 214C126 184 106 162 106 134C112 106 148 104 160 126Z', fill: '#a9aaab' },
    eye(131, 137, 13, '#f2d27a', '#7c838f'), eye(189, 137, 13, '#f2d27a', '#7c838f'), brow(130, 118, 19, '#3b414d'),
    { d: 'M160 144C180 144 194 164 194 182C194 204 178 216 160 216C142 216 126 204 126 182C126 164 140 144 160 144Z', fill: '#efe6d4' },
    mouths(160, 193, 18), { d: 'M160 168V190', line: [INK, 3], flat: true }, { d: 'M144 155Q160 145 176 155Q174 170 160 175Q146 170 144 155Z', fill: INK },
  ] },
  { is: 'cp-prop', pin: [160, 274], in: [
    { d: 'M92 236L74 214L116 220L128 236ZM228 236L246 214L204 220L192 236Z', fill: '#d1a36a' }, { d: 'M92 236H228V254H92Z', fill: '#4a2d17' }, { d: 'M88 248H232V340H88Z', fill: '#bd8b52' }, { d: 'M150 248H170V340H150Z', fill: '#d9b27a', flat: true },
    { is: 'cp-prize', pin: [160, 236], in: [{ d: 'M158 236C146 200 104 200 110 222C114 236 140 238 158 236ZM162 236C174 200 216 200 210 222C206 236 180 238 162 236Z', fill: '#e8b84a' }, { d: round(160, 232, 9), fill: '#f6d27a' }] },
    { d: 'M96 242Q96 228 110 228Q126 228 126 242V260Q126 270 111 270Q96 270 96 260Z', fill: '#6b7280', twin: true }, { d: 'M106 258V269M116 258V269', line: ['#3b414d', 2.4], flat: true, twin: true },
  ] },
] }
/** Pavel Horak: ten minutes, and everything he was given to hold hangs on his antlers. */
const MOOSE: Puppet = { paper: '#553049', pieces: [
  { is: 'cp-body', pin: [160, 320], in: [{ d: 'M46 340C52 272 92 238 160 238C228 238 268 272 274 340Z', fill: '#3c6a58' }, { d: 'M52 306L74 288L96 306L118 288L140 306L160 288L180 306L202 288L224 306L246 288L268 306V318L246 300L224 318L202 300L180 318L160 300L140 318L118 300L96 318L74 300L52 318Z', fill: '#e6cf9c', flat: true }] },
  { is: 'cp-head', pin: [160, 246], in: [
    { is: 'cp-antler', pin: [130, 96], twin: true, in: [{ d: 'M136 104C112 102 98 92 90 76C66 82 34 74 16 46C26 50 36 52 44 48C32 38 26 24 28 8C38 22 50 32 62 34C58 22 60 10 68 0C72 16 80 28 92 36C94 24 100 14 108 8C108 28 112 46 122 62C128 72 136 78 144 82Z', fill: '#d8b98c' }] },
    { is: 'cp-hang', pin: [52, 70], in: [{ d: 'M52 68V104', line: ['#efe0bd', 2], flat: true }, { d: round(52, 122, 19), fill: '#e3b04b' }, { d: round(52, 122, 14), fill: CREAM, flat: true }, { d: 'M52 122V112M52 122L60 126', line: [INK, 2.6], flat: true }, { d: 'M48 100H56V106H48Z', fill: '#e3b04b' }] },
    { is: 'cp-hang cp-late', pin: [262, 72], in: [{ d: 'M262 68V98', line: ['#efe0bd', 2], flat: true }, { d: 'M262 96L278 110V142H246V110Z', fill: '#d7604a' }, { d: round(262, 109, 3.6), fill: '#553049', flat: true }] },
    { is: 'cp-ear', pin: [120, 116], twin: true, in: [{ d: 'M124 108C104 92 78 94 62 108C78 126 104 130 124 124Z', fill: '#6a4530' }, { d: 'M112 112C100 104 88 104 78 109C90 118 102 120 112 118Z', fill: '#c4917a', flat: true }] },
    { d: 'M146 250C148 276 154 290 160 292C166 290 172 276 174 250Z', fill: '#5d3c29' },
    { d: 'M160 76C190 76 204 94 206 120C208 146 216 164 216 190C216 222 190 240 160 240C130 240 104 222 104 190C104 164 112 146 114 120C116 94 130 76 160 76Z', fill: '#80563c' }, { d: 'M138 90C140 66 152 62 158 78C162 58 178 60 182 90Q160 104 138 90Z', fill: '#5d3c29' },
    eye(137, 128, 11.5, CREAM, '#8f6447'), eye(183, 128, 11.5, CREAM, '#8f6447'), brow(136, 109, 15, '#4a2f20'),
    { d: 'M160 158C196 158 222 178 222 206C222 236 192 250 160 250C128 250 98 236 98 206C98 178 124 158 160 158Z', fill: '#a97d5c' }, { d: round(134, 190, 7, 9.5), fill: '#4a2f20', flat: true, twin: true }, mouths(160, 226, 22, 3.8),
  ] },
] }
/** Maja Lindgren: at the door for the first time, and too tall for it. */
const GIRAFFE: Puppet = { paper: '#2f5a50', peeks: true, pieces: [
  { is: 'cp-body', pin: [160, 330], in: [
    { d: 'M124 340C128 280 136 230 138 176H182C184 230 192 280 196 340Z', fill: '#e3b768' }, { d: 'M140 204L156 198L160 216L146 226L139 220ZM166 208L180 202L183 222L170 228ZM136 288L152 284L156 304L138 312L132 304ZM166 290L184 286L190 308L172 314Z', fill: '#a9692f', flat: true },
    { d: 'M122 250C140 262 180 262 198 250L202 274C180 288 140 288 118 274Z', fill: '#c4574a' }, { d: 'M174 274L198 270L206 326L180 330Z', fill: '#b04a40' }, { d: 'M181 316L205 312M182 322L206 318', line: ['#f0c9a8', 2], flat: true },
  ] },
  { is: 'cp-head', pin: [160, 206], in: [
    { d: 'M136 96C132 78 131 66 132 54H142C144 66 147 78 150 90Z', fill: '#d3a352', twin: true }, { d: round(137, 50, 9.5), fill: '#7a4a24', twin: true },
    { is: 'cp-ear', pin: [128, 116], twin: true, in: [{ d: 'M130 106C108 88 82 88 66 102C82 122 108 128 130 124Z', fill: '#d8a955' }, { d: 'M118 110C104 100 90 99 80 103C92 114 106 118 118 118Z', fill: '#c98a78', flat: true }] },
    { d: 'M160 78C190 78 206 98 204 124C202 144 196 154 196 168C196 192 180 204 160 204C140 204 124 192 124 168C124 154 118 144 116 124C114 98 130 78 160 78Z', fill: '#e9c077' }, { d: 'M152 82L168 82L172 100L160 110L148 100ZM120 134L130 140L130 154L123 150ZM200 134L190 140L190 154L197 150Z', fill: '#b67537', flat: true },
    eye(135, 124, 14, '#fff6e2', '#d8a955'), eye(185, 124, 14, '#fff6e2', '#d8a955'), brow(133, 102, 12, '#8a5528'),
    { d: 'M118 118L108 112M117 124L106 122', line: [INK, 2.4], flat: true, twin: true },
    { d: 'M160 152C184 152 200 166 200 182C200 202 182 212 160 212C138 212 120 202 120 182C120 166 136 152 160 152Z', fill: '#f3e0ba' }, { d: round(147, 172, 4.4, 5.6), fill: '#7a4a24', flat: true, twin: true }, mouths(160, 192, 15),
  ] },
] }
export const PUPPETS: Record<string, Puppet> = { late: WOLF, gift: MOOSE, door: GIRAFFE }
