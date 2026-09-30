import { describe, it, expect } from 'vitest';
import { validateHelpBody, emptyHelpBody } from './contract';
import { adaptLouise } from './louise-adapter';
import { LOUISE_HINTS_V1 } from '../assistant-pedagogique/banks/louise-hints-v1';

const exercise = { contenu: { items: [{ id: 'q1', instruction: 'Comment voyage la personne ?', choices: [
  {text:'En bicyclette',is_correct:true}, {text:'En autobus',is_correct:false},
], justification: 'Le document indique un trajet en bicyclette.' }] } };
export function validBody() {
  const b=emptyHelpBody(['q1'],{max_listens:null});
  b.student_objective='Repérer les informations utiles.'; b.simplified_instruction='Compare les propositions.';
  b.items[0].hints.forEach((h,i)=>h.text=['Repère le passage utile.','Compare les informations.','Vérifie ton choix.'][i]);
  b.items[0].common_errors=['Ne confonds pas les personnes.']; b.items[0].explanation='Le document parle de bicyclette.';
  b.items[0].forbidden_reveals=['bicyclette']; return b;
}
describe('assistant-help-v1 contract',()=>{
 it('accepts an exact teacher body, rejects unknown fields, incomplete coverage and invalid levels',()=>{
  expect(validateHelpBody(validBody(),exercise)).toEqual([]);
  expect(validateHelpBody({...validBody(),user_id:'spoof'},exercise).length).toBeGreaterThan(0);
  const b=validBody(); b.items[0].hints[1].level=1;
  expect(validateHelpBody(b,exercise).length).toBeGreaterThan(0);
  expect(validateHelpBody({...validBody(),items:[]},exercise).length).toBeGreaterThan(0);
 });
 it.each(['student_objective','simplified_instruction','hint','error'])('blocks leakage in %s',field=>{
  const b=validBody();
  if(field==='hint') b.items[0].hints[0].text='Cherche une bicyclette.';
  else if(field==='error') b.items[0].common_errors=['Élimine la seconde option.'];
  else b[field as 'student_objective'|'simplified_instruction']='La réponse est la bicyclette.';
  expect(validateHelpBody(b,exercise).some(i=>i.code==='help_leak')).toBe(true);
 });
 it('adapts 21 Louise items and 63 hints without fabricating missing approvals',()=>{
  const packs=adaptLouise(); expect(packs).toHaveLength(4);
  expect(packs.flatMap(p=>p.items)).toHaveLength(21);
  expect(packs.flatMap(p=>p.items.flatMap(i=>i.hints)).map(h=>h.text)).toEqual(LOUISE_HINTS_V1.flatMap(e=>e.hints.map(h=>h.text)));
  expect(packs.every(p=>p.student_objective===null && p.simplified_instruction===null)).toBe(true);
  expect(packs[0].items[0].validation.validator).toBe('propriétaire');
 });
 it('blocks short discriminant words in the older options/bonne_reponse format',()=>{
  const b=validBody();b.items[0].hints[0].text='Repère le bus.';
  expect(validateHelpBody(b,{contenu:{items:[{id:'q1',options:['En bus','En train'],bonne_reponse:'En bus'}]}}).some(i=>i.code==='help_leak')).toBe(true);
 });
});
