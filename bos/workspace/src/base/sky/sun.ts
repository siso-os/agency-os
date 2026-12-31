// origin: port of SunCalc (https://github.com/mourner/suncalc, BSD-2-Clause, (c) Vladimir Agafonkin), cut to what a sky needs.
// Where the sun and the moon stand over a place at a moment. Angles go in and come out in degrees; a bearing is counted from north,
// eastwards. Good to about a tenth of a degree and a minute or two, which is finer than a picture can show.
const RAD = Math.PI / 180, DAY = 86_400_000, J2000 = 2_451_545, TILT = RAD * 23.4397
const { sin, cos, tan, asin, acos, atan2, round } = Math

export interface Spot { lat: number; lng: number }
export interface Aloft { /** Above the horizon; below it is negative. */ height: number; bearing: number }

const daysOf = (at: number) => at / DAY - .5 + 2_440_588 - J2000
const momentOf = (julian: number) => (julian + .5 - 2_440_588) * DAY
const anomaly = (d: number) => RAD * (357.5291 + .98560028 * d)
const longitude = (m: number) => m + RAD * (1.9148 * sin(m) + .02 * sin(2 * m) + .0003 * sin(3 * m)) + RAD * 102.9372 + Math.PI
const declination = (l: number, b: number) => asin(sin(b) * cos(TILT) + cos(b) * sin(TILT) * sin(l))
const ascension = (l: number, b: number) => atan2(sin(l) * cos(TILT) - tan(b) * sin(TILT), cos(l))

function aloft(d: number, { lat, lng }: Spot, dec: number, ra: number): Aloft {
  const phi = RAD * lat, turn = RAD * (280.16 + 360.9856235 * d) + RAD * lng - ra
  return { height: asin(sin(phi) * sin(dec) + cos(phi) * cos(dec) * cos(turn)) / RAD, bearing: (atan2(sin(turn), cos(turn) * sin(phi) - tan(dec) * cos(phi)) / RAD + 540) % 360 }
}

export function sunAt(at: number, spot: Spot): Aloft {
  const d = daysOf(at), l = longitude(anomaly(d))
  return aloft(d, spot, declination(l, 0), ascension(l, 0))
}

const moonOf = (d: number) => {
  const l = RAD * (218.316 + 13.176396 * d), m = RAD * (134.963 + 13.064993 * d), f = RAD * (93.272 + 13.22935 * d)
  const lon = l + RAD * 6.289 * sin(m), b = RAD * 5.128 * sin(f)
  return { dec: declination(lon, b), ra: ascension(lon, b), far: 385_001 - 20_905 * cos(m) }
}
export function moonAt(at: number, spot: Spot): Aloft {
  const d = daysOf(at), { dec, ra } = moonOf(d)
  return aloft(d, spot, dec, ra)
}
/** How much of the moon is lit, and where in its month it is: 0 new, .25 first quarter, .5 full, .75 last quarter. */
export function moonPhase(at: number): { lit: number; phase: number } {
  const d = daysOf(at), l = longitude(anomaly(d)), dec = declination(l, 0), ra = ascension(l, 0), moon = moonOf(d), far = 149_598_000
  const apart = acos(sin(dec) * sin(moon.dec) + cos(dec) * cos(moon.dec) * cos(ra - moon.ra)), inc = atan2(far * sin(apart), moon.far - far * cos(apart))
  const side = atan2(cos(dec) * sin(ra - moon.ra), sin(dec) * cos(moon.dec) - cos(dec) * sin(moon.dec) * cos(ra - moon.ra))
  return { lit: (1 + cos(inc)) / 2, phase: .5 + .5 * inc * (side < 0 ? -1 : 1) / Math.PI }
}

/** The sun's day around a noon given as a moment. Near a pole it may not rise or not set: those two are left out then. */
export function sunDay(noon: number, { lat, lng }: Spot): { top: number; rise?: number; set?: number } {
  const lw = -RAD * lng, phi = RAD * lat, n = round(daysOf(noon) - .0009 - lw / (2 * Math.PI))
  const transit = (turn: number, m: number, l: number) => J2000 + .0009 + (turn + lw) / (2 * Math.PI) + n + .0053 * sin(m) - .0069 * sin(2 * l)
  const m = anomaly(.0009 + lw / (2 * Math.PI) + n), l = longitude(m), dec = declination(l, 0), top = transit(0, m, l)
  const turn = acos((sin(RAD * -.833) - sin(phi) * sin(dec)) / (cos(phi) * cos(dec)))
  if (Number.isNaN(turn)) return { top: momentOf(top) }
  const set = transit(turn, m, l)
  return { top: momentOf(top), rise: momentOf(2 * top - set), set: momentOf(set) }
}
