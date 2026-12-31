import { expect, it } from 'vitest'
import { resolveWords } from '../workspace/src/base/kind.ts'

it('gives the same words object at every draw, so nothing that waits on it runs again', () => {
  const en = { add: 'Add', save: 'Save' }, vi = { add: 'Thêm', save: 'Lưu' }, th = { add: 'เพิ่ม' }
  for (const lang of ['en', 'vi', 'vi-VN', 'th']) expect(resolveWords({ en, vi, th }, lang), lang).toBe(resolveWords({ en, vi, th }, lang))
  expect(resolveWords({ en, vi, th }, 'vi')).toEqual(vi)
  expect(resolveWords({ en, vi, th }, 'th')).toEqual({ add: 'เพิ่ม', save: 'Save' })
  // Another page may share the English words and have its own Vietnamese.
  expect(resolveWords({ en, vi: { add: 'Thêm mới', save: 'Lưu' } }, 'vi').add).toBe('Thêm mới')
})
