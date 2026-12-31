// origin: siso build. Takes the white round a product out of its photo, for the places where it stands in a room or on a stage. Both go to the page as text
// (`base/spoken.ts`), so they name nothing outside themselves. Without them the picture's own filter (`#rm-cut`) does it: that one knows only colours, so it
// also takes the white of a lamp, a bath or a plate. This one begins at the edge of the photo and stops where the thing begins.

/** Clears the white round a thing, in the photo's own pixels. False when the photo does not stand on white: then nothing is touched. */
export function cutOut(px: Uint8ClampedArray, w: number, h: number): boolean {
  const n = w * h, light = new Uint8Array(n), out = new Uint8Array(n), line = new Int32Array(n), WHITE = 248
  let clear = 0
  for (let i = 0; i < n; i++) { light[i] = Math.min(px[i * 4]!, px[i * 4 + 1]!, px[i * 4 + 2]!); if (px[i * 4 + 3]! < 250) clear++ }
  if (clear > n / 100) return false
  const rim: number[] = []
  for (let x = 0; x < w; x++) rim.push(x, n - w + x)
  for (let y = 1; y < h - 1; y++) rim.push(y * w, y * w + w - 1)
  if (rim.filter((i) => light[i]! >= WHITE).length < rim.length * 0.35) return false
  const near = (i: number): number[] => { const x = i % w; return [...(x ? [i - 1] : []), ...(x < w - 1 ? [i + 1] : []), ...(i >= w ? [i - w] : []), ...(i < n - w ? [i + w] : [])] }
  // 1: outside. 2: a soft shadow beside it, which fades without a step. 3: white inside the thing.
  let to = 0
  for (const i of rim) if (!out[i] && light[i]! >= WHITE) { out[i] = 1; line[to++] = i }
  for (let at = 0; at < to; at++) for (const next of near(line[at]!)) {
    if (out[next]) continue
    const l = light[next]!, p = next * 4, grey = Math.max(px[p]!, px[p + 1]!, px[p + 2]!) - l <= 8
    if (l >= WHITE) out[next] = 1; else if (grey && l >= 236 && Math.abs(l - light[line[at]!]!) <= 2) out[next] = 2; else continue
    line[to++] = next
  }
  // White that is closed in: through the back of a chair one sees the ground, flat and with a hard edge all round. The shine of a lamp or a mirror fades somewhere.
  for (let i = 0; i < n; i++) {
    if (out[i] || light[i]! < WHITE) continue
    let end = 1, sum = 0, edges = 0, hard = 0; line[0] = i; out[i] = 3
    for (let at = 0; at < end; at++) {
      const here = line[at]!; sum += light[here]!
      for (const next of near(here)) {
        if (!out[next] && light[next]! >= WHITE) { out[next] = 3; line[end++] = next } else if (light[next]! < WHITE) {
          let dark = light[next]!, back = false; for (let k = 1; k <= 3; k++) { const far = next + (next - here) * k; if (far >= 0 && far < n) { dark = Math.min(dark, light[far]!); back ||= light[far]! >= WHITE } }
          if (dark < 234) { edges++; hard++ } else if (!back) edges++ // a crumb in the white is no edge
        }
      }
    }
    if (end >= 9 && sum / end >= 250 && hard >= edges * 0.88) for (let at = 0; at < end; at++) out[line[at]!] = 1
  }
  const gone = (i: number) => out[i] === 1 || out[i] === 2
  // Crumbs a photo's packing leaves on the white: pale, and touching nothing.
  const met = new Uint8Array(n), few = Math.max(6, n / 1500), some = Math.max(12, n / 300)
  for (let i = 0; i < n; i++) {
    if (met[i] || gone(i)) continue
    let end = 1, dark = 255; line[0] = i; met[i] = 1
    for (let at = 0; at < end; at++) { dark = Math.min(dark, light[line[at]!]!); for (const next of near(line[at]!)) if (!met[next] && !gone(next)) { met[next] = 1; line[end++] = next } }
    if ((end < few && dark > 200) || (end < some && dark > 228)) for (let at = 0; at < end; at++) out[line[at]!] = 1
  }
  // White on white: where too much of its edge cannot be told from the ground, a cut would be torn.
  let edge = 0, lost = 0
  for (let i = 0; i < n; i++) {
    if (gone(i) || !near(i).some(gone)) continue
    let dark = 255; const x = i % w, y = (i - x) / w
    for (let v = Math.max(0, y - 2); v <= Math.min(h - 1, y + 2); v++) for (let u = Math.max(0, x - 2); u <= Math.min(w - 1, x + 2); u++) if (!gone(v * w + u)) dark = Math.min(dark, light[v * w + u]!)
    edge++; if (dark > 234) lost++
  }
  if (lost > edge * 0.2) return false
  // The rim is half thing, half white: the white half goes, and what stays takes the colour beside it.
  for (let i = 0; i < n; i++) {
    const p = i * 4, l = light[i]!
    if (out[i] === 1) { px[p + 3] = 0; continue }
    if (out[i] === 2) { px[p + 3] = 255 - l; px[p] = px[p + 1] = px[p + 2] = 0; continue }
    const x = i % w, y = (i - x) / w, reach = l > 215 ? 2 : 1; let beside = false, r = 0, g = 0, b = 0, many = 0
    for (let dy = -reach; dy <= reach && !beside; dy++) for (let dx = -reach; dx <= reach; dx++) { const u = x + dx, v = y + dy; if (u >= 0 && v >= 0 && u < w && v < h && gone(v * w + u)) { beside = true; break } }
    if (!beside) continue
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const u = x + dx, v = y + dy, j = v * w + u; if (u < 0 || v < 0 || u >= w || v >= h || gone(j) || light[j]! > l - 12) continue
      const much = l - light[j]!; r += px[j * 4]! * much; g += px[j * 4 + 1]! * much; b += px[j * 4 + 2]! * much; many += much
    }
    if (!many) continue
    r /= many; g /= many; b /= many
    const full = 255 - Math.min(r, g, b), part = Math.min(1, (255 - l) / full); if (full < 24 || part > 0.96) continue
    px[p] = r; px[p + 1] = g; px[p + 2] = b; px[p + 3] = Math.round(255 * part)
  }
  return true
}

/** Does it to every picture that stands in a room or on a stage, now and when the page changes. Gives back what stops it. */
export function cutLive(cut: typeof cutOut, doc: Document = document): () => void {
  const WHAT = '.rm-shape img, .sh-cutout img', MOST = 900, made = new Map<string, Promise<string>>(), ready = new Map<string, string>()
  /** The picture, in a form whose pixels may be read. One from another address is asked for again, saying so; where that address says no, it stays as it is. */
  const readable = (img: HTMLImageElement, from: string): Promise<HTMLImageElement | null> => {
    const at = img.currentSrc || from; if (/^(data|blob):/.test(at) || new URL(at, location.href).origin === location.origin) return Promise.resolve(img)
    return new Promise((done) => { const again = new Image(); again.crossOrigin = 'anonymous'; again.onload = () => done(again); again.onerror = () => done(null); again.src = at })
  }
  const draw = async (img: HTMLImageElement, from: string): Promise<string> => {
    const sharp = Math.min(2, doc.defaultView?.devicePixelRatio ?? 1), stands = img.getBoundingClientRect().width, of = await readable(img, from), canvas = doc.createElement('canvas'), pen = canvas.getContext('2d', { willReadFrequently: true })
    if (!of || !pen) return ''
    const wide = Math.min(MOST, of.naturalWidth, Math.max(240, Math.ceil(stands * sharp))), high = Math.round(wide * of.naturalHeight / of.naturalWidth); canvas.width = wide; canvas.height = high
    pen.imageSmoothingQuality = 'high'; pen.drawImage(of, 0, 0, wide, high)
    try { const all = pen.getImageData(0, 0, wide, high); if (!cut(all.data, wide, high)) return ''; pen.putImageData(all, 0, 0) } catch { return '' }
    return new Promise((done) => canvas.toBlob((blob) => done(blob ? URL.createObjectURL(blob) : '')))
  }
  const wear = (img: HTMLImageElement, url: string) => { if (!url) { img.dataset.cut = 'no'; return } img.dataset.cut = 'yes'; img.removeAttribute('srcset'); img.removeAttribute('loading'); img.decoding = 'sync'; img.src = url }
  const one = (img: HTMLImageElement) => {
    if (img.dataset.cut) return
    const from = img.getAttribute('src') ?? '', had = ready.get(from); if (had !== undefined) { wear(img, had); return }
    if (!img.complete || !img.naturalWidth) { if (img.dataset.waits) return; img.dataset.waits = 'yes'; img.addEventListener('load', () => one(img), { once: true }); return }
    img.dataset.cut = 'now'; let work = made.get(from); if (!work) made.set(from, work = draw(img, from))
    void work.then((url) => { ready.set(from, url); wear(img, url) })
  }
  const all = () => { for (const img of doc.querySelectorAll<HTMLImageElement>(WHAT)) one(img) }
  const watch = new MutationObserver(all); watch.observe(doc.documentElement, { childList: true, subtree: true }); all()
  // What was cut stays: a picture on the page may still be loading it. The browser lets go of it with the page.
  return () => watch.disconnect()
}
