// origin: siso build. The one place that shows a product's long text on a page that got its products without them (`far.ts`): it is read when this is drawn,
// and while it is not here nothing says that there is none.
import { Suspense, type ReactNode } from 'react'
import { Button } from '@siso-blocks/bos/ui'
import { useAll, useBox } from './box.ts'
import { words } from './words.ts'

const useT = words(
  { coming: 'Reading the description…', not: 'The description could not be read.', again: 'Try again' },
  { coming: 'Đang tải mô tả…', not: 'Chưa tải được mô tả.', again: 'Thử lại' },
)
/** `children` is drawn once the texts of this product are here. Draw in there, from the product as it is then. */
export function WhenRead({ id, children }: { id: string; children: () => ReactNode }) {
  const t = useT()
  return <Suspense fallback={<p className="ws-far" aria-busy="true">{t.coming}</p>}><Read id={id}>{children}</Read></Suspense>
}
function Read({ id, children }: { id: string; children: () => ReactNode }) {
  const t = useT(), box = useBox(); useAll('row')
  return box.text(id) ? <>{children()}</> : <p className="ws-far">{t.not} <Button variant="outline" size="sm" onClick={() => box.textAgain(id)}>{t.again}</Button></p>
}
