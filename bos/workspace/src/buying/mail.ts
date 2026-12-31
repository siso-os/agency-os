// origin: siso build. Where a supplier reads mail: the email their row says.
import type { Box } from '../base/box.ts'

export function emailOf(box: Pick<Box, 'one'>, id: string | undefined): string | undefined {
  const row = box.one('row', id), table = row && box.one('table', row.table), said = table?.fields.filter((one) => one.type === 'email').map((one) => row!.values[one.id]).find((one) => typeof one === 'string' && !!one.trim())
  return typeof said === 'string' ? said.trim() : undefined
}
