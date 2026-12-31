// origin: siso build. What somebody typed or pasted about posts, read as readings: one post a line, its link first. Pure.
export interface Line { post: string; link?: string; views: number; likes: number; comments: number; shares: number; published?: number }

/** The number of a post, out of its link where it is one. */
export function postIn(said: string): { post: string; link?: string } | undefined {
  const words = said.trim(); if (!words) return undefined
  if (!/^https?:\/\//i.test(words)) return /^[\w.:/-]{1,120}$/.test(words) ? { post: starts(words) } : undefined
  try { const url = new URL(words), last = url.searchParams.get('v') ?? url.pathname.split('/').filter(Boolean).at(-1) ?? ''; url.protocol = 'https:'; return /^[\w.:-]{1,120}$/.test(last) ? { post: starts(last), link: url.href } : undefined } catch { return undefined }
}
const starts = (id: string) => (/^[A-Za-z0-9]/.test(id) ? id : `p:${id}`)
/** "12,500" and "12.500" are both twelve thousand five hundred: nothing here is counted in parts. Nothing written is 0. */
export const wholeIn = (said: string | undefined): number | undefined => { const words = (said ?? '').trim(); if (!words) return 0; return /^\d{1,3}(?:[.,\s]\d{3})+$|^\d+$/.test(words) ? Number(words.replace(/\D/g, '')) : undefined }
const dayIn = (said: string | undefined): number | undefined | null => { const words = (said ?? '').trim(); if (!words) return undefined; const own = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(words), at = Date.parse(own ? `${own[3]}-${own[2]!.padStart(2, '0')}-${own[1]!.padStart(2, '0')}T00:00:00Z` : /^\d{4}-\d{2}-\d{2}$/.test(words) ? `${words}T00:00:00Z` : 'x'); return Number.isNaN(at) ? null : at }

/** `bad` is the number of the first line that is not clear. A first line of headings is left out. */
export function linesIn(said: string): { lines: Line[]; bad?: number } {
  const all = said.split(/\r?\n/), lines: Line[] = [], split = all.some((one) => one.includes('\t')) ? /\t/ : all.some((one) => one.includes(';')) ? /;/ : /,\s*/
  for (const [n, line] of all.entries()) {
    if (!line.trim()) continue
    const [what = '', views, likes, comments, shares, day] = line.split(split), post = postIn(what), some = [views, likes, comments, shares].map(wholeIn), published = dayIn(day)
    if (!lines.length && views !== undefined && !/\d/.test(views)) continue
    if (!post || !views?.trim() || some.includes(undefined) || published === null) return { lines, bad: n + 1 }
    lines.push({ ...post, views: some[0]!, likes: some[1]!, comments: some[2]!, shares: some[3]!, ...(published === undefined ? {} : { published }) })
  }
  return { lines }
}
