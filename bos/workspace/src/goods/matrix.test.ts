import { expect, it } from 'vitest'
import { thingsOf } from './list.ts'
import { cellsOf, layOn } from './many.ts'
import { editMatrix, matching, matrix } from './matrix.ts'
import { propose, undoOffers } from './offers.ts'
import { shelf } from './offers.test.ts'

it('fills three agreements and lists the disagreement and occupied cell, even with a source filter',()=>{
  const box = shelf(5), table = box.one('table','t')!
  for (const row of box.all('row')) {
    const input = {row:row.id,field:'power',value:1800,ref:'A'}
    propose(box,[{...input,source:'supplier'},{...input,source:'web',value:row.id === '3' ? 2000 : 1800}])
  }
  const last = box.one('row','4')!
  box.patch('row','4',{values:{...last.values,power:1900}})
  const view = matrix(thingsOf(box),table,box.all('factOffer'),{source:'web'})
  const result = matching(box,view.rows,view.fields)
  expect(result.applied).toBe(3)
  expect(result.skipped.map(e => [e.row,e.why])).toEqual([['3','conflict'],['4','occupied']])
  expect(box.all('row').map(r => r.values.power)).toEqual([1800,1800,1800,undefined,1900])
  expect(undoOffers(box,result.batch)).toEqual({restored:3,kept:0})
  expect(matching(box,view.rows,view.fields,true).applied).toBe(4)
})
it('pages by code with progress and suggestion counts over the entire selection',()=>{
  const box = shelf(103), table = box.one('table','t')!
  propose(box,[{row:'102',field:'power',value:9,ref:'A',source:'package'}])
  const view = matrix(thingsOf(box).reverse(),table,box.all('factOffer'),{},1)
  expect(view.rows.map(o => o.code)).toEqual(['L100','L101','L102'])
  expect(view).toMatchObject({count:103,pages:2,pending:1,total:309,filled:103})
  expect(matrix(thingsOf(box),table,box.all('factOffer'),{pending:true}).count).toBe(1)
})
it('pastes blanks safely, rejects invalid units and changes only the confirmed live value',()=>{
  const box=shelf(), first=box.one('row','0')!
  box.patch('row','0',{values:{...first.values,cover:'220V'}})
  const {edits}=layOn(cellsOf('1 kW\t\n3 kg\t12m'),['0','1'],['power','cover'],0,0)
  expect(editMatrix(box,edits,'USD').applied).toBe(2)
  expect(box.one('row','0')!.values.cover).toBe('220V')
  const change=[{id:'0',field:'cover',typed:'230V'}]
  expect(editMatrix(box,change,'USD').skipped[0]?.current).toBe('220V')
  expect(editMatrix(box,change,'USD',{current:'110V'}).applied).toBe(0)
  expect(editMatrix(box,change,'USD',{current:'220V'}).applied).toBe(1)
})
