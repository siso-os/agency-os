import { describe, expect, it } from 'vitest'
import { utils, write } from 'xlsx'
import { cellsOf } from '../workspace/src/sheets-in/bring.ts'
import { openSheets } from '../workspace/src/sheets-in/xlsx.ts'
import { readList, type Asks, type List } from '../workspace/src/supply/read.ts'

const csv = async (name: string, text: string, options: Partial<Asks> = {}) => {
  const file = new File([text], name + '.csv')
  const result = readList(await openSheets(file, cellsOf, { supplier: true }), { currency: 'VND', ...options })
  if ('wrong' in result) throw Error(result.wrong)
  return result
}
describe('made-up price files', () => {
  it('reads past a banner, including units only on the right column', async () => {
    const list = await csv('quarter', 'Price List Q4\nCode;Name;Price (k);Retail (millions)\nA1;Kettle;850;1.2')
    expect(list).toMatchObject({ head: 2, priceUnit: 1000, lines: [{ price: 850000, sell: 1200000 }], warnings: [{ code: 'unit_thousand' }, { code: 'unit_million' }] })
  })
  it('multiplies before rounding and respects cell shorthand', async () => {
    const list = await csv('units', 'Unit: thousands\nCode;Name;Price\n' + ['8.5','7tr5','7tr25','7.500k','850k','2.5M','7.5k'].map((v,i) => i + ';Cup;' + v).join('\n'))
    expect(list.lines.map(l => l.price)).toEqual([8500,7500000,7250000,7500000,850000,2500000,7500])
    expect((await csv('foreign','Units: thousands\nCode;Name;Price (USD)\na;Cup;4.25')).lines[0]?.price).toBe(425)
  })
  it('asks about conflicts and missing units without guessing', async () => {
    const text = 'Code;Name;Price\nA;Cup;7\nB;Pan;12'
    expect(await csv('small',text)).toMatchObject({ needsUnit:['price'], warnings:[{ code:'suspect_small_prices' }], lines:[{price:7},{price:12}] })
    expect(await csv('confirmed',text,{ scales:{ price:1000 } })).toMatchObject({ needsUnit:[], lines:[{price:7000},{price:12000}] })
    expect(await csv('conflict','Units: millions\n'+text.replace('Price','Price (k)'))).toMatchObject({needsUnit:['price'],warnings:[{code:'unit_conflict'}]})
  })
  it('leaves price on request blank', async () => {
    const list = await csv('request','Code;Name;Price\n'+['Call','contact','tbd','tba','n/a','quote','ask','inbox','-','–','—','?','LH'].map((v,i)=>i+';Cup;'+v).join('\n'))
    expect(list.odd).toEqual([])
    expect(list.lines.every(l=>l.price===undefined)).toBe(true)
  })
  it('reads real merges and a section under two header rows. Matches tab names without losing spaces', async () => {
    const book = utils.book_new(), sheet = utils.aoa_to_sheet([['Code','Colour','Retail',''],['','','Price','Notes'],['Cookware'],['A1','red',9,'hot'],['','blue',8,'cool']])
    sheet['!merges'] = ['C1:D1','A4:A5'].map(utils.decode_range)
    utils.book_append_sheet(book, sheet, 'Tábles ')
    utils.book_append_sheet(book, utils.aoa_to_sheet([['Other']]), 'Other')
    const tabs = await openSheets(new File([write(book,{type:'array',bookType:'xlsx'})],'merged.xlsx'), cellsOf, { supplier: true })
    const list = readList(tabs,{currency:'USD',tab:'tables'}) as List
    expect(list.warnings).toEqual([{code:'merge_filled',count:2},{code:'two_row_header'}])
    expect(list.lines).toMatchObject([{code:'A1',sell:900,section:'Cookware'},{code:'A1 · blue',sell:800,note:'cool'}])
    expect(readList(tabs,{currency:'USD',tab:'absent'})).toEqual({ wrong:'head', tabs:['Tábles ','Other'] })
    expect(readList(tabs.slice(0,1),{currency:'USD',tab:'absent'})).toMatchObject({tab:'Tábles '})
  })
  it('infers unmapped columns and saves only valid barcodes', async () => {
    const list = await csv('unknown','Code;Name;;x;y;z;u;v;w;q\n'+Array.from({length:10},(_,i)=>[i,'Mug AX'+i,i===9?'4006381333932':'4006381333931','AX'+i,'France','12 months','https://example.org/1.png','https://example.org/1.mp4','https://example.org/1','Testbrand'].join(';')).join('\n'),{brands:['Testbrand']})
    expect(list.map).toMatchObject({bars:'#3',model:'x',origin:'y',warranty:'z',picture:'u',video:'v',link:'w',brand:'q'})
    expect(list.sure).not.toContain('model')
    expect(list.lines.filter(l=>l.bars)).toHaveLength(9)
    expect(list.invalidBarcodes).toEqual([{column:'#3',invalidCount:1}])
    expect(list.contentHints?.bars?.confidence).toBe(.9)
  })
})
