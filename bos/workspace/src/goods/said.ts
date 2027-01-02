// origin: siso build. Words, history, worth, walls and role rules for Goods (Products). Never imported by the first page.
import { runStory } from '../prices/story.ts'
import type { Box } from '../base/box.ts'
import { to } from '../base/kind.ts'
import { rowName } from '../base/links.ts'
import type { Row, Table } from '../base/model.ts'
import type { PageLine, SaidFor } from '../base/said-kind.ts'
import type { goods } from './kind.ts'

export const line: PageLine = {
  en: 'What you sell, and its price',
  vi: 'Những gì bạn bán, giá bao nhiêu',
}

export const said: SaidFor<typeof goods> = {
  productRun: {
    worth: 'any', reach: 'rows', says: 'no', wall: 'open', where: () => ({ path:'goods/runs' }),
    roleSees: (run, {one, sees}) => run.lines.every(line => { const row = one('row',line.row); return !!row && sees('row',row) }),
    told: {
      en: {new:'Edited products in bulk',changed:'Undid product edits',gone:'Removed a product edit record'},
      vi: {new:'Sửa hàng loạt sản phẩm',changed:'Hoàn tác sửa sản phẩm',gone:'Xoá bản ghi sửa sản phẩm'},
      about: run => ({name:run.id,where:'',at:''}),
    },
  },
  priceRun: runStory,
  factOffer: {
    worth: 'any', reach: 'rows', says: 'no', wall: (one, {row}) => row(one.row),
    roleSees: (one, {one: get, sees}) => { const row = get('row',one.row); return !!row && sees('row',row) },
    where: () => ({ path:'goods' }),
    told: {
      en: { new: 'Suggested a fact for {name}|Suggest a fact for {name}|Suggested {n} facts|Suggest {n} facts', changed: 'Reviewed a fact for {name}|Review a fact for {name}|Reviewed {n} facts|Review {n} facts', gone: 'Removed a suggestion for {name}|Remove a suggestion for {name}|Removed {n} suggestions|Remove {n} suggestions' },
      vi: { new: 'Đề xuất thông số cho {name}|Đề xuất {n} thông số', changed: 'Duyệt thông số cho {name}|Duyệt {n} thông số', gone: 'Bỏ đề xuất cho {name}|Bỏ {n} đề xuất' },
      about: (one, _id, here, box) => ({ name: rowName(box as unknown as Box,one.row), where:'',at:one.row,href:here ? to('goods',one.row) : undefined }),
    },
  },
  factNight: {
    worth: 'any', reach: 'rows', says: 'no', wall: 'open', where: () => ({ path: 'goods/runs' }),
    roleSees: () => false,
    told: {
      en: { new: 'Filled in empty product facts at night', changed: 'Took back product facts of a night', gone: 'Removed the record of a night' },
      vi: { new: 'Điền thông tin sản phẩm còn trống trong đêm', changed: 'Hoàn tác thông tin điền trong đêm', gone: 'Xoá bản ghi của một đêm' },
      about: (one, _id, here) => ({ name: one.id, where: '', at: '', href: here ? to('goods', 'runs') : undefined }),
    },
  },
  haul: {
    worth: 'any',
    reach: 'rows',
    // A whole sheet from another system: a person looks at the sums first.
    opensUp: () => true,
    says: 'no',
    wall: 'open',
    where: (id) => ({ path: 'goods/file', of: 'haul', item: id }),
    told: {
      en: {
        new: 'Brought in {name}|Bring in {name}|Brought in {n} files of products|Bring in {n} files of products',
        changed: 'Took back {name}|Take back {name}|Took back {n} files of products|Take back {n} files of products',
        gone: 'Threw away the note of {name}|Throw away the note of {name}|Threw away the notes of {n} files|Throw away the notes of {n} files',
      },
      vi: {
        new: 'Nhập tệp {name}|Nhập {n} tệp sản phẩm',
        changed: 'Hoàn tác tệp {name}|Hoàn tác {n} tệp sản phẩm',
        gone: 'Bỏ ghi chép tệp {name}|Bỏ ghi chép {n} tệp',
      },
      about: (one, _id, here) => ({ name: one.file, where: '', at: '', href: here ? to('goods', 'file') : undefined }),
    },
  },
  scan: {
    worth: 'any',
    reach: 'rows',
    says: 'always',
    wall: (one, { thing }) => thing(one.of, one.doc),
    // What was scanned against a paper is for whoever sees the paper.
    roleSees: (one, { one: get, sees }) => { const paper = get(one.of, one.doc); return !!paper && sees(one.of, paper) },
    where: (id) => ({ path: `goods/scan/${id}`, of: 'scan', item: id }),
    told: {
      en: {
        new: 'Began to scan {name}|Begin to scan {name}|Began to scan {n} papers|Begin to scan {n} papers',
        changed: 'Scanned {name}|Scan {name}|Scanned {n} papers|Scan {n} papers',
        gone: 'Threw away what was scanned for {name}|Throw away what was scanned for {name}|Threw away what was scanned for {n} papers|Throw away what was scanned for {n} papers',
      },
      vi: {
        new: 'Bắt đầu quét {name}|Bắt đầu quét {n} phiếu',
        changed: 'Quét {name}|Quét {n} phiếu',
        gone: 'Xoá phần đã quét của {name}|Xoá phần đã quét của {n} phiếu',
      },
      about: (one, id, here, box) => ({ name: (box.one(one.of, one.doc) as { number?: string } | undefined)?.number ?? '', where: '', at: '', href: here ? to('goods', 'scan', id) : undefined }),
    },
  },
  rival: {
    worth: 'any',
    reach: 'rows',
    says: 'no',
    wall: 'open',
    where: () => ({ path: 'goods/others' }),
    told: {
      en: {
        new: 'Wrote down what {name} asks|Write down what {name} asks|Wrote down {n} prices of others|Write down {n} prices of others',
        changed: 'Changed what {name} asks|Change what {name} asks|Changed {n} prices of others|Change {n} prices of others',
        gone: 'Took out {name}|Take out {name}|Took out {n} prices of others|Take out {n} prices of others',
      },
      vi: {
        new: 'Ghi giá của {name}|Ghi {n} giá của nơi khác',
        changed: 'Sửa giá của {name}|Sửa {n} giá của nơi khác',
        gone: 'Bỏ giá của {name}|Bỏ {n} giá của nơi khác',
      },
      about: (one, _id, here, box) => ({ name: one.shop, where: rowName(box as unknown as Box, one.row), at: one.row, href: here ? to('goods', one.row) : undefined }),
    },
  },
  tag: {
    worth: 'any',
    reach: 'rows',
    says: 'no',
    wall: 'open',
    told: {
      en: {
        new: 'Wrote down the price tags of {name}|Write down the price tags of {name}|Wrote down {n} lots of price tags|Write down {n} lots of price tags',
        changed: 'Changed the price tags of {name}|Change the price tags of {name}|Changed {n} lots of price tags|Change {n} lots of price tags',
        gone: 'Took away the price tags of {name}|Take away the price tags of {name}|Took away {n} lots of price tags|Take away {n} lots of price tags',
      },
      vi: {
        new: 'Ghi tem giá đã in của {name}|Ghi {n} lần in tem giá',
        changed: 'Sửa tem giá của {name}|Sửa {n} lần in tem giá',
        gone: 'Bỏ tem giá của {name}|Bỏ {n} lần in tem giá',
      },
      about: (one, _id, here, box) => {
        const only = one.lines.length === 1 ? one.lines[0]!.row : undefined
        return { name: (only && rowName(box as unknown as Box, only)) || ((box.one('table', one.table) as Table | undefined)?.name ?? '…'), where: '', at: only ?? '', href: here ? to('goods', 'tags') : undefined }
      },
    },
  },
  stall: {
    worth: 'any',
    reach: 'setup',
    says: 'always',
    wall: 'open',
    where: (id) => ({ path: 'goods/stalls', of: 'stall', item: id }),
    told: {
      en: {
        new: 'Let {name} sell our goods|Let {name} sell our goods|Let {n} other shops sell our goods|Let {n} other shops sell our goods',
        changed: 'Changed what {name} gets of our goods|Change what {name} gets of our goods|Changed {n} other shops|Change {n} other shops',
        gone: 'Took our goods away from {name}|Take our goods away from {name}|Took our goods away from {n} shops|Take our goods away from {n} shops',
      },
      vi: {
        new: 'Cho {name} bán hàng của mình|Cho {n} nơi khác bán hàng của mình',
        changed: 'Sửa hàng gửi cho {name}|Sửa hàng gửi cho {n} nơi',
        gone: 'Ngừng gửi hàng cho {name}|Ngừng gửi hàng cho {n} nơi',
      },
      about: (one, _id, here) => ({ name: one.name || '…', where: '', at: '', href: here ? to('goods', 'stalls') : undefined }),
    },
  },
  wait: {
    worth: 'any',
    reach: 'customers',
    says: 'always',
    wall: (one, look) => look.ofThem(one),
    // Who waits for a thing stands with the thing.
    roleSees: (one, { one: get, sees }) => { const thing = get('row', one.thing); return thing && !sees('row', thing) ? false : undefined },
    roleOwn: (one, { ours, one: get }) => ours(one.by) || ours((get('row', one.row) as Row | undefined)?.by),
    where: (id, box) => { const one = box.one('wait', id) as { thing: string } | undefined; return one ? { path: `goods/${one.thing}`, of: 'row', item: one.thing } : null },
    told: {
      en: {
        new: 'Put somebody in line for {name}|Put somebody in line for {name}|Put {n} people in line|Put {n} people in line',
        changed: 'Changed who waits for {name}|Change who waits for {name}|Changed {n} who wait|Change {n} who wait',
      },
      vi: {
        new: 'Ghi khách chờ {name}|Ghi {n} khách chờ hàng',
        changed: 'Sửa khách chờ {name}|Sửa {n} khách chờ hàng',
      },
      about: (one, _id, here, box) => ({ name: rowName(box as unknown as Box, one.thing) || '…', where: one.who.name, at: '', href: here ? to('goods', one.thing) : undefined }),
    },
  },
}
