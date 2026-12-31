// @vitest-environment jsdom
import {act,createElement as h} from 'react'
import {createRoot} from 'react-dom/client'
import {expect,it,vi} from 'vitest'
import {AskBox} from '../src/ask-box/ask-box'
it('keeps an embedded composer open after focus leaves and Escape, while preserving normal collapse',()=>{
 Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true})
 vi.stubGlobal('ResizeObserver',class{observe(){}disconnect(){}})
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host)
 act(()=>root.render(h(AskBox,{defaultOpen:true,collapsible:false,onAsk:()=>{}})))
 const field=host.querySelector('textarea')!
 act(()=>{field.focus();field.blur();field.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))})
 expect(host.querySelector('textarea')).not.toBeNull()
 expect(host.querySelector('.ab-fold')).toBeNull()
 act(()=>root.render(h(AskBox,{defaultOpen:true,onAsk:()=>{}})))
 expect(host.querySelector('.ab-fold')).not.toBeNull()
 act(()=>root.unmount());host.remove()
})
it('keeps the field and the caret while something stands in its place',()=>{
 const host=document.createElement('div');document.body.append(host);const root=createRoot(host),draw=(instead?:string)=>act(()=>root.render(h(AskBox,{defaultOpen:true,collapsible:false,onAsk:()=>{},draft:'Pay the',onDraft:()=>{},instead:instead&&h('p',{id:'instead'},instead)})))
 draw();const field=host.querySelector('textarea')!;act(()=>field.focus())
 draw('Speak now');expect(host.querySelector('#instead')!.textContent).toBe('Speak now');expect(host.querySelector('textarea')).toBe(field);expect(document.activeElement).toBe(field);expect(field.readOnly).toBe(true)
 draw();expect(host.querySelector('#instead')).toBeNull();expect(document.activeElement).toBe(field);expect(field.readOnly).toBe(false);expect(field.value).toBe('Pay the')
 act(()=>root.unmount());host.remove()
})
