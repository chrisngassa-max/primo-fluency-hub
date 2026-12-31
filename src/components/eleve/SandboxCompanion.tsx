import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { isSandboxEmbed } from "@/integrations/supabase/sandboxEmbed";
import { DEFAULT_AIDE_CONTEXT } from "@/lib/avatar/pedagogicalTypes";
import { answerContextualQuestion } from "@/lib/avatar/answerContextualQuestion";
import { getAssistantAiConsent } from "@/lib/avatar/assistantConsent";
import { createEdgeAssistantProvider } from "@/lib/avatar/providers/edgeAssistantProvider";
import { isAssistantAiLiveEnabled } from "@/lib/avatar/assistantFeatureFlags";

// Two fixed prompts only. Do not send free text, identity, grades or a previous attempt.
const prompts = {
 A2: "Explique simplement le mot objectif avec un exemple sur le parcours d’Awa.",
 B1: "Propose un exemple pour distinguer un droit et une règle dans la vie quotidienne."
};
type Context = {session:string;level:keyof typeof prompts;title:string};
async function classroom(id:string):Promise<Context|null>{
 const {data:profile}=await supabase.from("profils_eleves").select("niveau_actuel,sandbox_session_id").eq("eleve_id",id).maybeSingle();
 const level=profile?.niveau_actuel;
 if(!profile?.sandbox_session_id||(level!=="A2"&&level!=="B1"))return null;
 const {data:member}=await supabase.from("group_members").select("group_id").eq("eleve_id",id)
  .eq("sandbox_session_id",profile.sandbox_session_id).maybeSingle();
 if(!member)return null;
 const {data:session}=await supabase.from("sessions").select("id,titre").eq("group_id",member.group_id)
  .eq("sandbox_session_id",profile.sandbox_session_id).in("statut",["en_cours","planifiee"]).maybeSingle();
 return session?{session:session.id,title:session.titre,level}:null;
}
type Result=Context & {source:"ia"|"faq"|"indisponible";text:string;model:string;cost:string};
export function SandboxCompanion({id}:{id:string}){
 const [result,setResult]=useState<Result|null>(null);
 const [busy,setBusy]=useState(false),[sent,setSent]=useState(false),[error,setError]=useState("");
 if(!isSandboxEmbed())return null;
 async function ask(){
  if(busy||getAssistantAiConsent()!=="accepted")return;
  setBusy(true);setError("");setResult(null);setSent(false);
  try{
   const ctx=await classroom(id);
   if(!ctx){setError("Aucune séance de test A2 ou B1 unique disponible.");return}
   let model="",cost="",failure=isAssistantAiLiveEnabled()?"":"IA désactivée sur ce site.";
   const provider=createEdgeAssistantProvider({invokeFn:async ()=>{
    const {data:{session}}=await supabase.auth.getSession();
    if(!session||session.user.id!==id)throw new Error("session");
    const response=await fetch("/api/compagnon",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},
      body:JSON.stringify({lesson:"S01",consent:true,session:ctx.session,level:ctx.level}),signal:AbortSignal.timeout(21000)});
    const data=await response.json();
    if(!response.ok){
     failure="DeepSeek indisponible ("+response.status+" · "+String(data.error||"service").slice(0,35)+").";
     throw new Error("provider");
    }
    const u=data.usage;
    cost=u&&Number.isFinite(u.usd)?"Estimation "+u.usd.toFixed(9)+" USD · "+u.input+" en entrée ("+u.hit+" en cache), "+u.output+" en sortie":"Coût indisponible";
    if(typeof data?.text!=="string"||!data.text.trim())throw new Error("empty");
    if(data.provider==="faq_fallback"||data.aiInvoked===false)return {text:data.text,provider:"faq_fallback"};
    if(typeof data.model!=="string"||!data.model)throw new Error("missing provider");
    model=data.model.slice(0,80);
    return {text:data.text,uncertain:data.uncertain};
   }});
   const answer=await answerContextualQuestion(prompts[ctx.level],{...DEFAULT_AIDE_CONTEXT,sessionCode:"S01",niveau:ctx.level},
    {provider,timeoutMs:23000,authenticated:true,assistantConsent:getAssistantAiConsent(),allowLocalWithoutConsent:false});
   const source=answer.aiInvoked&&model?"ia":answer.source==="faq"?"faq":"indisponible";
   setResult({...ctx,source,model,cost,text:[failure,answer.text].filter(Boolean).join(" ")});
  }catch{setError("Impossible de vérifier le compagnon. Aucun appel au formateur.")}
  finally{setBusy(false)}
 }
 async function share(){
  if(!result||busy||sent||getAssistantAiConsent()!=="accepted")return;
  setBusy(true);setError("");
  try{
   const ctx=await classroom(id);
   if(ctx?.session!==result.session||ctx.level!==result.level)throw new Error("changed");
   const {error}=await supabase.from("session_live_events").insert({
    session_id:ctx.session,eleve_id:id,event_type:"aide_demandee",
    payload:{demande_explicite:true,categorie:"comprehension",companion_s01:true,source:result.source,
     question:prompts[result.level],explication:result.text.slice(0,700),model:result.model,cout:result.cost}
   });
   if(error)throw error;
   setSent(true);
  }catch{setError("Envoi non confirmé. Vérifie la séance.")}
  finally{setBusy(false)}
 }
 return <div className="space-y-2 bg-blue-50 text-slate-900 rounded-lg p-2 text-xs">
  <strong>Test isolé · compagnon S01 · DeepSeek Flash</strong>
  <button type="button" className="block rounded border bg-white p-2" disabled={busy} onClick={ask}>Essayer DeepSeek sur la séance 1</button>
  {busy&&<p role="status">Vérification en cours…</p>}
  {result&&<><p>{result.level} · {prompts[result.level]}</p>
    <p role="status">{result.source==="ia"?"IA · "+result.model:result.source==="faq"?"FAQ · sans génération":"IA indisponible"}</p>
    <p>{result.text}</p>{result.cost&&<p>{result.cost}</p>}<small>Destinataire · formateur de {result.title}</small>
    {sent?<p role="status">Appel transmis au formateur.</p>:<button type="button" className="block rounded bg-blue-900 p-2 text-white" disabled={busy} onClick={share}>Appeler et partager cette réponse</button>}</>}
  {error&&<p role="alert">{error}</p>}
 </div>;
}
