import {describe,it,expect,vi} from 'vitest';
import {handleHelpRequest} from './deliver';
import {NO_HELP} from './contract';
import {louiseItem01,pilot,factsHash,source} from '../assistant-pedagogique/fixtures';
import type {Context} from '../assistant-pedagogique/load';
import {adaptLouise} from './louise-adapter';
const body={exerciseId:'20000000-0000-4000-8000-000000000001',devoirId:'30000000-0000-4000-8000-000000000001',itemIndex:0,requestId:'40000000-0000-4000-8000-000000000001',question:'Donne-moi un indice'};
describe('help RPC edge boundary',()=>{
 it('forwards selectors and request ID only, never client level or authorisation claims',async()=>{
  const rpc=vi.fn().mockResolvedValue({data:{allowed:true,text:'Indice autorisé',level:2,body:{secret:'never'}},error:null});
  const r=await handleHelpRequest({...body,user_id:'fake',mode:'entrainement',submitted:true,facts_hash:'fake',tool:{name:'deliver_validated_hint',args:{level:3}}},{rpc});
  expect(r?.text).toBe('Indice autorisé'); expect(r?.aiInvoked).toBe(false);expect(r).not.toHaveProperty('body');
  expect(rpc).toHaveBeenCalledWith('assistant_help_deliver',{p_exercise_id:body.exerciseId,p_devoir_id:body.devoirId,p_session_id:null,p_item_index:0,p_action:'hint',p_request_id:body.requestId});
 });
 it('returns the exact no-pack fallback and never synthesises from corrections',async()=>{
  const rpc=vi.fn().mockResolvedValue({data:{allowed:false,text:NO_HELP,reason:'no_validated_help'},error:null});
  expect((await handleHelpRequest({...body,correction:'SECRET'},{rpc}))?.text).toBe(NO_HELP);
 });
 it.each(['Explique la consigne','Quel est mon objectif ?','Quelles erreurs fréquentes ?','Pourquoi ma réponse est fausse ?'])('routes %s to the secure RPC',async question=>{
  const rpc=vi.fn().mockResolvedValue({data:{allowed:false,text:'Refus'},error:null});
  expect((await handleHelpRequest({...body,question},{rpc}))?.refused).toBe(true);expect(rpc).toHaveBeenCalledOnce();
 });
 it('fails closed on SQL error; navigation remains with existing handler',async()=>{
  const rpc=vi.fn().mockResolvedValue({error:{message:'SECRET_SQL'},data:null});
  expect((await handleHelpRequest(body,{rpc}))?.text).not.toContain('SECRET');
  expect(await handleHelpRequest({...body,question:'Ouvrir ma séance'},{rpc})).toBeNull();
 });
 it('rejects a missing request ID without falling back to a client counter',async()=>{
  const rpc=vi.fn(); expect((await handleHelpRequest({...body,requestId:null},{rpc}))?.refused).toBe(true);expect(rpc).not.toHaveBeenCalled();
 });
 it('serves the unchanged Louise hint at the ordinal granted by SQL, missing legacy fields remain unavailable',async()=>{
  const item=louiseItem01();
  const context={exerciseId:pilot[0][1],itemId:item.id,sourceId:source,factsHash,level:'A1',mode:'entrainement',factRefs:item.fact_refs,instruction:item.instruction,sealedChoices:item.choices,sealedJustification:item.justification} as Context;
  const rpc=vi.fn().mockResolvedValue({data:{allowed:true,legacy:'louise-hints-v1',level:1,item_id:item.id},error:null});
  const result=await handleHelpRequest({...body,exerciseId:context.exerciseId},{rpc},async()=>context);
  expect(result?.text).toBe(adaptLouise()[0].items[0].hints[0].text);expect(result?.refused).toBe(false);
  expect(JSON.stringify(result)).not.toContain(item.justification);
  context.mode='evaluation';expect((await handleHelpRequest({...body,exerciseId:context.exerciseId},{rpc},async()=>context))?.refused).toBe(true);
 });
});
