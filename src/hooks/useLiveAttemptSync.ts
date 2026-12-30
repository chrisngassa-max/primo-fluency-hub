import {useEffect,useMemo,useState} from "react";
import {supabase} from "@/integrations/supabase/client";

export interface UseLiveAttemptSyncOptions {
 exerciseId?:string|null;
 learnerId?:string|null;
 answers:Record<number|string,string>;
 items:Array<{bonne_reponse?:string;[k:string]:unknown}>;
 disabled?:boolean;
 sourceApp?:string;
}
type SyncState={status:"idle"|"pending"|"saved"|"retry";attemptId:string|null};
const idle:SyncState={status:"idle",attemptId:null};

// Serialize writes for one exercise. Never finalize a result from this hook.
function writer(exercise:string,learner:string,source:string){
 let latest="",ack="",running:Promise<void>|undefined;
 let active=false,seen=false;
 let state=idle;
 let notify:(s:SyncState)=>void=()=>{};
 function publish(status:SyncState["status"],attemptId=state.attemptId){
  state={status,attemptId};
  if(active)notify(state);
 }
 async function drain(){
  while(active&&latest&&latest!==ack){
   const snapshot=latest;
   const {answers,total}=JSON.parse(snapshot) as {answers:Record<string,string>;total:number};
   const items=Array.from({length:total},(_,idx)=>{
    const value=answers[idx];
    return typeof value==="string"&&value.trim()?{idx,answered:true,reponse:value}:{idx,answered:false};
   });
   const payload={answers,source_app:source,item_results:{items,answered:items.filter(i=>i.answered).length,total,provisional:true}};
   const update=()=>supabase.from("exercise_attempts").update(payload as never)
     .eq("exercise_id",exercise).eq("learner_id",learner).eq("status","in_progress").select("id").maybeSingle();
   try{
    let response=await update();
    if(response.error)throw response.error;
    if(!response.data?.id){
     if(!active)return;
     // Only a successful empty UPDATE justifies INSERT. A concurrent creator may win.
     response=await supabase.from("exercise_attempts").insert({...payload,exercise_id:exercise,learner_id:learner,
      status:"in_progress",started_at:new Date().toISOString()} as never).select("id").maybeSingle();
     if(response.error?.code==="23505"&&active)response=await update();
    }
    if(response.error||!response.data?.id)throw Error("unconfirmed");
    ack=snapshot;
    publish(snapshot===latest?"saved":"pending",response.data.id);
   }catch{
    publish("retry");return;
   }
  }
 }
 function send(){
  if(!active||!latest||!navigator.onLine){if(active&&latest!==ack)publish("retry");return Promise.resolve()}
  if(!running&&latest!==ack){
   publish("pending");
   running=drain().finally(()=>{running=undefined});
  }
  return running||Promise.resolve();
 }
 return {
  send,
  start(fn:typeof notify){active=true;notify=fn;fn(state)},
  stop(){active=false},
  set(snapshot:string,hasAnswer:boolean){
   if(!seen&&!hasAnswer)return; // A blank initial form must not erase a saved answer.
   seen=true;latest=snapshot;
   if(active)publish(!running&&ack===latest?"saved":navigator.onLine?"pending":"retry");
  },
  retry(){if(latest!==ack)void send()}
 };
}
export function useLiveAttemptSync({exerciseId,learnerId,answers,items,disabled=false,sourceApp="primo-live"}:UseLiveAttemptSyncOptions){
 const [state,set]=useState<SyncState>(idle);
 const queue=useMemo(()=>exerciseId&&learnerId&&!disabled?writer(exerciseId,learnerId,sourceApp):null,
  [exerciseId,learnerId,sourceApp,disabled]);
 const snapshot=JSON.stringify({answers,total:items.length});
 const hasAnswer=Object.values(answers).some(v=>typeof v==="string"&&!!v.trim());
 useEffect(()=>{
  if(!queue){set(idle);return}
  queue.start(set);
  const retry=setInterval(queue.retry,10000);
  window.addEventListener("online",queue.retry);
  return ()=>{clearInterval(retry);window.removeEventListener("online",queue.retry);queue.stop()};
 },[queue]);
 useEffect(()=>{
  if(!queue)return;
  queue.set(snapshot,hasAnswer);
  const t=setTimeout(queue.retry,800);
  return ()=>clearTimeout(t);
 },[queue,snapshot,hasAnswer]);
 return {...state,syncNow:queue?.send??(async()=>{})};
}
