// @vitest-environment jsdom
import {act,createElement as h} from 'react'
import {createRoot} from 'react-dom/client'
import {expect,it} from 'vitest'
import {KpiSpark} from '../src/analytics/kpi-spark'
it('keeps New and percentages by default and accepts a consumer change label with the same goodWhen tone',()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true})
 const host=document.createElement('div'),root=createRoot(host)
 act(()=>root.render(h(KpiSpark,{label:'Stock',value:1,previous:0,goodWhen:'down'})))
 expect(host.querySelector('.bos-chip')?.textContent).toBe('Mới')
 act(()=>root.render(h(KpiSpark,{label:'Stock',value:1,previous:0,goodWhen:'down',changeLabel:'+1'})))
 expect(host.querySelector('.bos-chip')).toBeNull();expect(host.querySelector('.bos-kpi-change')?.textContent).toContain('+1')
 expect(host.querySelector('.bos-kpi')?.getAttribute('data-tone')).toBe('crit')
 expect(host.querySelector('.sr-only')?.textContent).toContain('+1');expect(host.querySelector('.sr-only')?.textContent).toContain('(0)')
 act(()=>root.render(h(KpiSpark,{label:'Sales',value:1300,previous:100})))
 expect(host.querySelector('.bos-kpi-change')?.textContent).toContain('+1.200%')
 act(()=>root.unmount())
})
it('keeps one secondary line readable and never invents a trend without history',()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true})
 const host=document.createElement('div'),root=createRoot(host)
 act(()=>root.render(h(KpiSpark,{label:'Doanh thu',value:850000,money:true,secondary:'9 đơn'})))
 expect(host.querySelector('.bos-kpi-secondary')?.textContent).toBe('9 đơn')
 expect(host.querySelector('.bos-kpi-change')).toBeNull()
 expect(host.querySelector('svg')).toBeNull()
 act(()=>root.unmount())
})
