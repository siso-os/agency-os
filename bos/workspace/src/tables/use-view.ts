// origin: siso build. What can be done to one view of a table: name it, keep it for oneself, copy it, take it away.
import { useBox } from '../base/box.ts'
import { newId, type Table, type View } from '../base/model.ts'
import { go } from '../base/words.ts'

export function useView(table: Table, view: View) {
  const box = useBox(), views = () => (box.one('table', table.id) ?? table).views
  const set = (part: Partial<View>) => box.patch('table', table.id, { views: views().map((one) => (one.id === view.id ? { ...one, ...part } : one)) })
  return {
    /** The last view everybody shares stays, and stays everybody's. */ loose: !!view.own || table.views.filter((one) => !one.own).length > 1,
    name: (name: string) => { if (name.trim()) set({ name: name.trim() }) },
    keep: (own: boolean) => set({ own: own ? box.me : undefined }),
    copy: () => { const twin = { ...view, id: newId(), name: `${view.name} 2`, own: box.me }; box.patch('table', table.id, { views: [...views(), twin] }); go('tables', table.id, twin.id) },
    drop: () => { box.patch('table', table.id, { views: views().filter((one) => one.id !== view.id) }); go('tables', table.id) },
  }
}
