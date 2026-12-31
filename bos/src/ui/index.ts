// origin: siso build. Shared base UI door for Agency OS screens (`@siso-blocks/bos/ui`).
// Screens import primitives here instead of directly from `@siso-blocks/ui`, so swapping a shared part
// (e.g. Dialog in ./dialog.tsx or Table in ./table.tsx) takes effect across every page from one place.
export {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from './dialog.tsx'
export {
  DataTable,
  RowOpen,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  onRowItself,
  type Column,
  type DataTableProps,
  type SortState,
  type TableState,
} from './table.tsx'
export * from '@siso-blocks/ui'
export { NumberBand, numberSeries, numberAt, type NumberSelection } from '../../../ui/src/number/number.tsx'
