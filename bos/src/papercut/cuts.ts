// origin: own build. The shapes a paper sheet is cut in: one hole for each time something has to happen, and light falls through those that are done. Here is
// what the holes look like, how many stand beside each other, and which paper it is. No drawing here: only shapes, places and colours.

/** Every shape in a box of 100. Where two outlines cover each other, paper stands: a ribbon across a parcel, a tick on a board. */
export const CUTS = {
  heart: 'M50 90C18 68 6 49 6 32C6 16 18 7 30 7C39 7 47 12 50 21C53 12 61 7 70 7C82 7 94 16 94 32C94 49 82 68 50 90Z',
  parcel: 'M47 29C41 8 15 2 14 17C13 28 34 31 47 29ZM53 29C59 8 85 2 86 17C87 28 66 31 53 29ZM10 34H46V52H7V37Q7 34 10 34ZM54 34H90Q93 34 93 37V52H54ZM12 58H46V94H15Q12 94 12 91ZM54 58H88V91Q88 94 85 94H54Z',
  board: 'M22 12H33V22H67V12H78Q87 12 87 21V86Q87 95 78 95H22Q13 95 13 86V21Q13 12 22 12ZM41 4H59Q62 4 62 7V17H38V7Q38 4 41 4ZM27 58L36 49L46 59L65 37L74 46L46 77Z',
  bubble: 'M18 11H82Q95 11 95 24V58Q95 71 82 71H52L29 92V71H18Q5 71 5 58V24Q5 11 18 11ZM24 41A6 6 0 1 0 36 41A6 6 0 1 0 24 41ZM44 41A6 6 0 1 0 56 41A6 6 0 1 0 44 41ZM64 41A6 6 0 1 0 76 41A6 6 0 1 0 64 41Z',
  tick: 'M8 56L23 40L42 60L78 16L94 30L43 90Z',
  sun: 'M30 50A20 20 0 1 0 70 50A20 20 0 1 0 30 50ZM46 4H54L52 22H48ZM46 96H54L52 78H48ZM4 46V54L22 52V48ZM96 46V54L78 52V48ZM15 21L21 15L32 29L29 32ZM85 21L79 15L68 29L71 32ZM15 79L21 85L32 71L29 68ZM85 79L79 85L68 71L71 68Z',
  umbrella: 'M47 4H53V10C78 12 93 30 95 53Q87 44 79 53Q71 44 64 53Q57 44 53 52V80Q53 95 39 95Q26 95 26 82H34Q34 87 39 87Q45 87 45 80V52Q43 44 36 53Q29 44 21 53Q13 44 5 53C7 30 22 12 47 10Z',
  plane: 'M5 47L88 9L39 58ZM47 63L95 12L67 91Z',
  mic: 'M50 5Q67 5 67 22V44Q67 61 50 61Q33 61 33 44V22Q33 5 50 5ZM20 42H28Q28 70 50 70Q72 70 72 42H80Q80 74 54 77V87H68V95H32V87H46V77Q20 74 20 42Z',
  door: 'M22 95V38Q22 5 50 5Q78 5 78 38V95ZM61 58A5 5 0 1 0 71 58A5 5 0 1 0 61 58Z',
  key: 'M4 50A24 24 0 1 0 52 50A24 24 0 1 0 4 50ZM18 50A10 10 0 1 0 38 50A10 10 0 1 0 18 50ZM55 44H95V66H85V56H77V64H68V56H55Z',
  button: 'M5 50A45 45 0 1 0 95 50A45 45 0 1 0 5 50ZM31 38A7 7 0 1 0 45 38A7 7 0 1 0 31 38ZM55 38A7 7 0 1 0 69 38A7 7 0 1 0 55 38ZM31 62A7 7 0 1 0 45 62A7 7 0 1 0 31 62ZM55 62A7 7 0 1 0 69 62A7 7 0 1 0 55 62Z',
  star: 'M50 4L63 35L97 38L71 60L79 93L50 75L21 93L29 60L3 38L37 35Z',
  camera: 'M13 26H29L37 13H63L71 26H87Q95 26 95 34V79Q95 87 87 87H13Q5 87 5 79V34Q5 26 13 26ZM28 56A22 22 0 1 0 72 56A22 22 0 1 0 28 56ZM37 56A13 13 0 1 0 63 56A13 13 0 1 0 37 56Z',
  shelf: 'M4 43H96V51H4ZM4 87H96V95H4ZM12 40Q8 30 16 22V13H28V22Q36 30 32 40ZM42 11H50V40H42ZM53 7H63V40H53ZM67 15L75 13L82 38L74 40ZM12 63H46Q46 84 34 84H24Q12 84 12 63ZM56 60H70V84H56ZM73 60H87V84H73Z',
  phone: 'M24 6L40 10Q44 11 43 16L40 33Q39 36 36 37L31 39Q38 56 61 69L64 64Q66 61 69 61L87 61Q91 62 91 66L92 83Q92 89 86 91Q62 98 34 70Q6 41 15 13Q17 6 24 6ZM58 10Q88 14 90 44L82 45Q80 21 57 18ZM57 26Q73 28 74 45L66 46Q65 35 56 34Z',
  chair: 'M22 46V24Q22 7 40 7H60Q78 7 78 24V46Q70 48 70 57V60H30V57Q30 48 22 46ZM6 60Q6 51 15 51Q24 51 24 60V67H76V60Q76 51 85 51Q94 51 94 60V78Q94 84 88 84H84L86 95H78L74 84H26L22 95H14L16 84H12Q6 84 6 78Z',
  lamp: 'M32 6H68L88 52H12ZM46 57H54V84H68Q74 84 74 95H26Q26 84 32 84H46Z',
  vase: 'M37 34H63V42Q82 52 82 70Q82 95 60 95H40Q18 95 18 70Q18 52 37 42ZM46 29Q46 18 34 14Q28 12 22 3Q42 2 48 14Q51 4 66 3Q78 2 82 10Q66 12 60 17Q54 21 54 29Z',
} as const
export type Cut = keyof typeof CUTS
export const cutNamed = (name: string | undefined): name is Cut => !!name && Object.hasOwn(CUTS, name)

/** The paper of each: from the drawer the Friday cards were cut from. */
const PAPER: Record<Cut, string> = { heart: '#8a3850', parcel: '#a87526', board: '#1f5146', bubble: '#4a3262', tick: '#2f5478', sun: '#a04c2b', umbrella: '#24446b', plane: '#357073', mic: '#7a2a35', door: '#4d5a2e', key: '#6b4a2b', button: '#6a3a55', star: '#37295a', camera: '#28405f', shelf: '#245a5c', phone: '#8a3227', chair: '#6f6a2c', lamp: '#97601f', vase: '#7d4630' }
export const paperOf = (cut: Cut) => PAPER[cut]

export const WIDE = 200, HIGH = 180
/** Above this many the holes would be too small to be worth cutting: then it is one, and the light rises in it. */
export const MOST = 24, MOST_SMALL = 12
export interface Hole { x: number; y: number; size: number }
/** So many holes, as large as they go, the first one at the bottom left: what was done lies under what is still to do. */
/** The wall is an arch: above this height it curves in, and a hole stays a finger's width inside. */
const CURVE = 92, EDGE = 5
export const inArch = (x: number, y: number) => y >= CURVE || ((x - WIDE / 2) / (WIDE / 2 - EDGE)) ** 2 + ((CURVE - y) / (CURVE - EDGE)) ** 2 <= 1
const laid = (n: number, rows: number, each: number, size: number): Hole[] => { const across = Math.ceil(n / rows); return Array.from({ length: n }, (_, at): Hole => { const row = Math.floor(at / across), here = Math.min(across, n - row * across), col = at - row * across; return { x: WIDE / 2 + (col - (here - 1) / 2) * each, y: HIGH / 2 + ((rows - 1) / 2 - row) * each, size } }) }
const stays = ({ x, y, size }: Hole) => inArch(x - size / 2, y - size / 2) && inArch(x + size / 2, y - size / 2)
export function holesFor(need: number, most = MOST): Hole[] {
  const n = need > most ? 1 : Math.max(1, need); if (n === 1) return laid(1, 1, 0, 128)
  let best: Hole[] = []
  for (let rows = 1; rows <= n; rows += 1) { let each = Math.min(84, (WIDE - 28) / Math.ceil(n / rows), (HIGH - 24) / rows), all = laid(n, rows, each, each * .8); while (!all.every(stays)) { each *= .97; all = laid(n, rows, each, each * .8) } if (all[0]!.size > (best[0]?.size ?? 0)) best = all }
  return best
}
