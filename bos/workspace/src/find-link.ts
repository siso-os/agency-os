// origin: siso build. Copy the workspace address without demo, sign-in or other query parameters.
import { Link2 } from 'lucide-react'
import type { FindAction } from './modules.tsx'

export function copyLink(href: string, vi: boolean, valid: () => boolean): FindAction {
  return { id: 'copy', icon: Link2, offline: true, label: vi ? 'Sao chép liên kết' : 'Copy link', run: async () => {
    if (!valid()) throw Error(vi ? 'Không còn quyền truy cập' : 'No longer available')
    const link = location.origin + location.pathname + href
    try { await navigator.clipboard.writeText(link) }
    catch { throw Error(vi ? 'Không thể sao chép liên kết' : 'Couldn’t copy the link') }
    return { words: vi ? 'Đã sao chép liên kết' : 'Link copied', undo: async () => {
      // Only inspect the clipboard at an explicit Undo, and leave a later copy alone.
      if (await navigator.clipboard.readText() !== link) return vi ? 'Bạn đã sao chép nội dung khác' : 'Clipboard changed'
      await navigator.clipboard.writeText('')
      return vi ? 'Đã xoá liên kết đã sao chép' : 'Copied link cleared'
    } }
  } }
}
