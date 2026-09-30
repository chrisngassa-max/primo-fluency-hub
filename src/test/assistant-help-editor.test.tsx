import {describe,it,expect,vi,afterEach} from 'vitest';
import {act} from 'react';
import {createRoot,type Root} from 'react-dom/client';
import AssistantHelpEditor from '@/components/formateur/AssistantHelpEditor';
import {emptyHelpBody} from '../../supabase/functions/_shared/assistant-help/contract';
const {read,save,validate,archive}=vi.hoisted(()=>({read:vi.fn(),save:vi.fn(),validate:vi.fn(),archive:vi.fn()}));
vi.mock('@/lib/assistantHelp',()=>({helpApi:{read,save,validate,archive}}));
const exercise={id:'ex',contenu:{items:[{id:'q1'}]}};
let container:HTMLDivElement,root:Root;
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
async function render(element:React.ReactNode){container=document.createElement('div');document.body.append(container);root=createRoot(container);await act(async()=>root.render(element));}
function labelled(label:string):HTMLElement {
 const l=[...container.querySelectorAll('label')].find(l=>l.textContent===label); if(!l)throw new Error(`Missing label ${label}`);
 return document.getElementById(l.htmlFor)??l.querySelector('input')!;
}
const screen={findByLabelText:async(label:string)=>labelled(label),getByLabelText:labelled,getByRole:(_role:string,{name}:{name:string})=>{
 const b=[...container.querySelectorAll('button')].find(b=>b.textContent===name);if(!b)throw new Error(`Missing button ${name}`);return b;
}};
const fireEvent={click:async(el:HTMLElement)=>{await act(async()=>el.click());},change:async(el:HTMLElement,{target}:{target:{value:string}})=>{
 await act(async()=>{Object.getOwnPropertyDescriptor(el instanceof HTMLTextAreaElement?HTMLTextAreaElement.prototype:HTMLSelectElement.prototype,'value')!.set!.call(el,target.value);el.dispatchEvent(new Event(el instanceof HTMLSelectElement?'change':'input',{bubbles:true}));});
}};
async function waitFor(check:()=>void){await act(async()=>{await new Promise(r=>setTimeout(r,10));});check();}
function pack(status='draft'){
 const body=emptyHelpBody(['q1'],{max_listens:2});body.student_objective='Comprendre le passage.';body.simplified_instruction='Lis les propositions.';
 body.items[0].hints.forEach(h=>h.text=`Repère le passage utile ${h.level}.`);body.items[0].common_errors=['Relis la question.'];body.items[0].explanation='Explication validée.';
 return {id:'pack',revision:1,status,body,stale:false};
}
afterEach(async()=>{if(root)await act(async()=>root.unmount());container?.remove();vi.resetAllMocks();});
describe('professor help editor',()=>{
 it('saves separately, validates only explicitly, and labels every field',async()=>{
  const p=pack();read.mockResolvedValue({packs:[p],items:[{item_id:'q1'}],audio_rules:{max_listens:2}});save.mockResolvedValue(p);validate.mockResolvedValue({...p,status:'validated'});
  await render(<AssistantHelpEditor exercise={exercise}/>);
  await screen.findByLabelText('Objectif élève');
  await fireEvent.click(screen.getByRole('button',{name:'Enregistrer le brouillon'}));await waitFor(()=>expect(save).toHaveBeenCalledOnce());expect(validate).not.toHaveBeenCalled();
  await waitFor(()=>expect(screen.getByRole('button',{name:'Valider cette révision'})).not.toBeDisabled());
  await fireEvent.click(screen.getByRole('button',{name:'Valider cette révision'}));await waitFor(()=>expect(validate).toHaveBeenCalledOnce());
  for(const field of document.querySelectorAll('textarea'))expect(document.querySelector(`label[for="${field.id}"]`)).toBeTruthy();
 });
 it('shows errors beside fields, puts focus on the invalid input, never saves leakage',async()=>{
  read.mockResolvedValue({packs:[pack()],items:[{item_id:'q1'}],audio_rules:{max_listens:2}});
  await render(<AssistantHelpEditor exercise={exercise}/>);const input=await screen.findByLabelText('Indice 1 — q1');
  await fireEvent.change(input,{target:{value:'Élimine la seconde proposition.'}});await fireEvent.click(screen.getByRole('button',{name:'Enregistrer le brouillon'}));
  expect(save).not.toHaveBeenCalled();expect(input).toHaveAttribute('aria-invalid','true');await waitFor(()=>expect(document.activeElement).toBe(input));
 });
 it('requires confirmation before archive and previews evaluation without hints',async()=>{
  const p=pack('validated');read.mockResolvedValue({packs:[p],items:[{item_id:'q1'}],audio_rules:{max_listens:2}});archive.mockResolvedValue({...p,status:'archived'});
  await render(<AssistantHelpEditor exercise={exercise}/>);await screen.findByLabelText('Objectif élève');
  await fireEvent.click(screen.getByRole('button',{name:'Archiver'}));expect(archive).not.toHaveBeenCalled();await fireEvent.click(screen.getByRole('button',{name:'Confirmer l’archivage'}));await waitFor(()=>expect(archive).toHaveBeenCalledOnce());
  await fireEvent.click(screen.getByRole('button',{name:'Prévisualiser l’expérience élève'}));await fireEvent.change(screen.getByLabelText('Mode du pilote'),{target:{value:'evaluation'}});
  expect(screen.getByRole('button',{name:'Demander le prochain indice'})).toBeDisabled();
 });
 it('opens an editable new revision without modifying the validated pack',async()=>{
  const p=pack('validated');read.mockResolvedValue({packs:[p],items:[{item_id:'q1'}],audio_rules:{max_listens:2}});
  save.mockResolvedValue({...p,id:'new',revision:2,status:'draft'});
  await render(<AssistantHelpEditor exercise={exercise}/>);
  expect(await screen.findByLabelText('Objectif élève')).toBeDisabled();
  await fireEvent.click(screen.getByRole('button',{name:'Créer une nouvelle révision'}));
  expect(await screen.findByLabelText('Objectif élève')).not.toBeDisabled();expect(save).not.toHaveBeenCalled();
  await fireEvent.click(screen.getByRole('button',{name:'Enregistrer le brouillon'}));
  expect(save).toHaveBeenCalledWith('ex',p.body,'pack');expect(validate).not.toHaveBeenCalled();
 });
});
