// A screenshot pasted (Ctrl+V / Cmd+V) or dropped into the message box goes the same way a picked file does. The
// browser names a pasted picture "image.png", so it is named by the minute instead, with letters a file name can take.
const EXT: Record<string, string> = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' }

/** The first picture on the clipboard or in a drop, named `anh-chup-<yyyymmdd-hhmmss>.<ext>`; null when there is none. */
export function pastedImage(data: { files?: ArrayLike<File> } | null, now = new Date()): File | null {
  const shot = Array.from(data?.files ?? []).find((f) => f.type in EXT)
  if (!shot) return null
  const at = now.toISOString().replace(/\D/g, '').slice(0, 14)
  return new File([shot], `anh-chup-${at.slice(0, 8)}-${at.slice(8)}.${EXT[shot.type]}`, { type: shot.type })
}

/** A file name that reads as a picture the chat can draw as a thumbnail. */
export const isPictureName = (name: string | undefined) => /\.(png|jpe?g|webp|gif)$/i.test(name ?? '')
