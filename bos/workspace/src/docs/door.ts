// origin: siso build. The front door of docs for whoever reads or writes the words of a page without drawing it.
export { type SellingNoteKind } from './kinds.ts'
export { captureSearchText, docSource, type DocSource } from './passages.ts'
export {
  SELLING_KINDS,
  addSellingNote,
  canHideSellingNote,
  canUnhideSellingNote,
  sellingKindLabel,
  sellingNoteBody,
  sellingNotesFor,
  sellingVoteCount,
  setSellingNoteHidden,
  toggleUsefulVote,
} from './selling.ts'
export { gapsIn, linesOf, mentionsOf, opening, textOf, write, type Block } from './write.ts'
