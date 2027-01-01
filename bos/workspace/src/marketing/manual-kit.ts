// origin: siso build. One-tap manual posting kit for unconnected social channels:
// copies the resolved post text AND downloads real product photos from the app (never external URLs).
import type { Box } from '../base/box.ts'
import { goodAt } from '../till/goods.ts'

export function photoUrlsOf(box: Pick<Box, 'one'>, goodId: string | undefined): string[] {
  if (!goodId) return []
  const urls: string[] = []
  const good = goodAt(box as Box, goodId)
  if (good?.picture) urls.push(good.picture)
  const row = box.one('row', goodId)
  const table = row ? box.one('table', row.table) : undefined
  if (row && table) {
    for (const field of table.fields) {
      if (field.type !== 'picture' && field.type !== 'file') continue
      const val = row.values[field.id]
      if (typeof val === 'string' && (/^https:\/\//.test(val) || /^\/files\//.test(val) || /^data:image\//.test(val))) {
        if (!urls.includes(val)) urls.push(val)
        continue
      }
      if (!Array.isArray(val)) continue
      for (const item of val) {
        const fileId = typeof item === 'string' ? item : typeof item?.id === 'string' ? item.id : undefined
        const file = fileId ? box.one('file', fileId) : undefined
        if (file && /^image\//.test(file.type)) {
          const url = `/files/${encodeURIComponent(file.id)}`
          if (!urls.includes(url)) urls.push(url)
        }
      }
    }
  }
  return urls
}

/** Downloads each real photo URL in turn (same-origin `/files/...` or data URI). */
export function downloadPhotos(urls: readonly string[], stem = 'san-pham'): number {
  let count = 0
  urls.forEach((url, idx) => {
    if (!url || !(/^\/files\//.test(url) || /^data:image\//.test(url) || /^https:\/\//.test(url))) return
    const a = document.createElement('a')
    a.href = url
    a.download = `${stem}-${idx + 1}.jpg`
    a.rel = 'noopener'
    document.body.append(a)
    a.click()
    a.remove()
    count += 1
  })
  return count
}

export async function copyAndDownloadKit(words: string, urls: readonly string[], stem = 'bai-dang'): Promise<{ copied: boolean; downloaded: number }> {
  let copied = false
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(words)
      copied = true
    }
  } catch {
    copied = false
  }
  const downloaded = downloadPhotos(urls, stem)
  return { copied, downloaded }
}
