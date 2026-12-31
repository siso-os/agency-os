// origin: siso build. Pure browser-and-server permission checks for the Haravan bulk product photo queue.
import type { Box } from '../../src/base/box.ts'
import { isOwner, works } from '../../src/base/line.ts'
import type { Kind, Kinds, Person, Row, Table } from '../../src/base/model.ts'
import { columnIn, hiddenSupplier, limitsOf, stopped, tableLot } from '../../src/roles/api.ts'

const DUMMY_SUPPLY = { id: '', name: '', seller: '', way: 'file' as const, currency: '', lines: [], reads: [], changes: [], by: '', at: 0 }

export type SeesFn = (of: Kind, item: Kinds[Kind]) => boolean

/** Product tables whose picture column this person is allowed to edit. */
export function photoEditorTables(box: Box, me: Person | undefined): { table: Table; pictureField: string; codeField?: string }[] {
  if (!me || !works(me) || me.agent || me.access === 'guest') return []
  const tables = box.all('table').filter((t) => {
    const pic = t.sell?.picture
    return !!pic && t.fields.some((f) => f.id === pic)
  })
  if (isOwner(me)) {
    return tables.map((table) => ({
      table,
      pictureField: table.sell!.picture!,
      ...(table.sell?.code ? { codeField: table.sell.code } : {}),
    }))
  }
  const limits = limitsOf(box, me)
  return tables.flatMap((table) => {
    const picId = table.sell!.picture!
    const field = table.fields.find((f) => f.id === picId)!
    const allowed = limits.every((limit) => {
      if (limit.withheld?.includes(`tables.${table.id}.change`)) return false
      const changingRoles = limit.roles.filter((role) => {
        const lot = tableLot(role, table.id)
        return lot.sees !== 'none' && lot.change
      })
      if (!changingRoles.length) return false
      return changingRoles.some((role) => columnIn(tableLot(role, table.id), field, role.id) === 'free')
    })
    return allowed
      ? [{ table, pictureField: picId, ...(table.sell?.code ? { codeField: table.sell.code } : {}) }]
      : []
  })
}

export const canEditProductPhotos = (box: Box, me: Person | undefined): boolean => photoEditorTables(box, me).length > 0

export function canSeeSuppliers(box: Box, me: Person, seesFn: SeesFn = () => true): boolean {
  if (isOwner(me)) return true
  const limits = limitsOf(box, me)
  if (hiddenSupplier(limits)) return false
  return seesFn('supply', DUMMY_SUPPLY)
}

export function canEditRowPhoto(box: Box, me: Person, row: Row, pictureField: string, seesFn: SeesFn = () => true): boolean {
  if (!works(me) || me.agent || me.access === 'guest') return false
  if (isOwner(me)) return true
  const limits = limitsOf(box, me)
  const next: Row = { ...row, values: { ...row.values, [pictureField]: 'kept:probe' } }
  return !stopped(box, me, limits, 'row', row, next, seesFn)
}
