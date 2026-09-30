import { NO_HELP, type HelpAction } from './contract.ts';
import { adaptLouise } from './louise-adapter.ts';
import { deliverValidatedHint } from '../assistant-pedagogique/banks/deliver-hint.ts';
import { object, string } from '../assistant-pedagogique/store.ts';
import type { Context } from '../assistant-pedagogique/load.ts';
import type { PedagogicalResponse } from '../assistant-pedagogique/index.ts';

export interface HelpRpc {rpc(name:string,args:Record<string,unknown>):PromiseLike<{data:unknown;error:unknown}>}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function helpAction(input:unknown):HelpAction|null {
 const b=object(input),tool=string(object(b.tool).name);
 if(tool)return tool==='deliver_validated_hint'?'hint':null;
 const q=string(b.question).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().slice(0,500);
 if(/professeur|formateur|aide humaine/.test(q))return null;
 if(/indice/.test(q))return 'hint';
 if(/erreurs? frequentes?|pieges?/.test(q))return 'common_errors';
 if(/pourquoi|fausse|erreur|corrig/.test(q))return 'explanation';
 if(/competence|objectif/.test(q))return 'objective';
 if(/consigne|dois.je faire|explique|reformul/.test(q))return 'instruction';
 return null;
}
function response(text:string,allowed:boolean,action:HelpAction):PedagogicalResponse {
 return {text,refused:!allowed,provider:allowed?'server_context':'faq_fallback',visibleFallback:!allowed,
  aiInvoked:false,realAiBlocked:true,tool:action==='hint'?{name:'deliver_validated_hint',allowed}:null};
}
/** Called before the legacy handler. A matched help action never falls through,
 * including on missing migration, malformed request, or RPC failure. */
export async function handleHelpRequest(input:unknown,client:HelpRpc,loadLegacy?:()=>Promise<Context>):Promise<PedagogicalResponse|null> {
 const action=helpAction(input);if(!action)return null;
 const b=object(input);
 if(!uuid.test(string(b.requestId))||!uuid.test(string(b.exerciseId))||!Number.isInteger(b.itemIndex)||Number(b.itemIndex)<0)
  return response('La demande d’aide est incomplète. Réessaie depuis l’exercice.',false,action);
 try {
  const {data,error}=await client.rpc('assistant_help_deliver',{
   p_exercise_id:b.exerciseId,p_devoir_id:b.devoirId||null,p_session_id:b.devoirId?null:b.sessionId||null,
   p_item_index:b.itemIndex,p_action:action,p_request_id:b.requestId,
  });
  if(error)throw new Error('help_unavailable');
  const r=object(data);
  if(r.legacy==='louise-hints-v1'&&r.allowed===true&&action==='hint'&&loadLegacy){
   const ctx=await loadLegacy();
   const entry=adaptLouise().find(p=>p.exercise_id===ctx.exerciseId&&p.source_id===ctx.sourceId&&p.facts_hash===ctx.factsHash)?.items.find(i=>i.item_id===ctx.itemId);
   if(!entry||r.item_id!==ctx.itemId)return response(NO_HELP,false,action);
   const projected=deliverValidatedHint({mode:ctx.mode,exerciseId:ctx.exerciseId,itemId:ctx.itemId,factsHash:ctx.factsHash,
    sealedItem:{exercise_id:ctx.exerciseId,level:ctx.level as 'A1'|'A2'|'B1'|'B2',item_id:ctx.itemId,facts_hash:ctx.factsHash,
     fact_refs:ctx.factRefs,instruction:ctx.instruction,choices:ctx.sealedChoices,justification:ctx.sealedJustification}},Number(r.level));
   const adapted=entry.hints.find(h=>h.level===r.level);
   return response(projected.allowed&&adapted?adapted.text:NO_HELP,projected.allowed&&!!adapted,action);
  }
  if(typeof r.text!=='string'||typeof r.allowed!=='boolean')throw new Error('invalid_projection');
  // Deliberately project only the permitted text/decision, not RPC internals.
  return response(r.text,r.allowed,action);
 } catch {return response('L’aide validée est temporairement indisponible. Réessaie ou demande au professeur.',false,action);}
}
