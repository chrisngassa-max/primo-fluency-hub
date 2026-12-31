import {createClient} from "@supabase/supabase-js";

const prompts = {
 A2: "Explique simplement le mot objectif avec un exemple sur le parcours d’Awa.",
 B1: "Propose un exemple pour distinguer un droit et une règle dans la vie quotidienne."
};
const model="deepseek-flash";
const limits=new Map();

// Estimate in USD, per million tokens, including the two time bands.
// Treat an unknown holiday as a normal weekday, retaining both price bounds.
export function bill(usage,seconds){
 const input=usage?.prompt_tokens,output=usage?.completion_tokens,hit=usage?.prompt_cache_hit_tokens??usage?.prompt_tokens_details?.cached_tokens??0;
 if(![input,output,hit].every(n=>Number.isSafeInteger(n)&&n>=0)||hit>input)return null;
 const date=new Date(seconds*1000),hour=date.getUTCHours();
 const peak=date.getUTCDay()>=1&&date.getUTCDay()<=5&&((hour>=1&&hour<4)||(hour>=6&&hour<10));
 const low=((input-hit)*0.15+hit*0.003+output*0.60)/1e6;
 return {input,output,hit,usd:low*(peak?2:1),low,high:low*2,peak};
}
export function question(level){
 return {model,thinking:{type:"disabled"},max_tokens:180,stream:false,messages:[
 {role:"system",content:"Tu es le compagnon de français langue étrangère de CapTCF. Réponds uniquement en français, niveau "+level+", en 3 phrases courtes, 55 mots maximum. Awa est une apprenante qui veut mieux parler français au travail. Illustre le vocabulaire en situation. Termine par une petite question de vérification. Pas de conseil juridique, de règle administrative ni de note."},
 {role:"user",content:prompts[level]}]};
}
export default async function handler(req,res){
 res.setHeader("Cache-Control","private, no-store");
 const fail=(status,error)=>res.status(status).json({error});
 if(req.method!=="POST")return fail(405,"method");
 if(req.body?.consent!==true||req.body?.lesson!=="S01"||!["A2","B1"].includes(req.body?.level))return fail(400,"scope");
 const auth=req.headers.authorization;
 if(!auth?.startsWith("Bearer "))return fail(401,"auth");
 const {VITE_SUPABASE_URL:url,VITE_SUPABASE_PUBLISHABLE_KEY:pub,DEEPSEEK_API_KEY:key}=process.env;
 if(!key||!url||!pub)return fail(503,"configuration");
 try{
 const sb=createClient(url,pub,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{headers:{Authorization:auth}}});
 const {data:{user},error}=await sb.auth.getUser(auth.slice(7));
 if(error||!user)return fail(401,"auth");
 const [{data:consent},{data:profile}]=await Promise.all([
 sb.from("ai_processing_consents").select("source,consent_ai,revoked_at").eq("user_id",user.id).maybeSingle(),
 sb.from("profils_eleves").select("niveau_actuel,sandbox_session_id").eq("eleve_id",user.id).maybeSingle()]);
 if(!consent?.consent_ai||consent.revoked_at||consent.source!=="sandbox"||!profile?.sandbox_session_id||profile.niveau_actuel!==req.body.level)return fail(403,"sandbox");
 const {data:member}=await sb.from("group_members").select("group_id").eq("eleve_id",user.id).eq("sandbox_session_id",profile.sandbox_session_id).maybeSingle();
 if(!member)return fail(403,"membership");
 const {data:session}=await sb.from("sessions").select("id").eq("group_id",member.group_id).eq("sandbox_session_id",profile.sandbox_session_id).in("statut",["en_cours","planifiee"]).maybeSingle();
 if(!session||session.id!==req.body.session)return fail(403,"session");
 const now=Date.now();
 for(const [id,q] of limits)if(now-q.start>=3600000)limits.delete(id);
 const quota=limits.get(user.id)??{start:now,count:0,last:0};
 if(now-quota.last<12000||quota.count>=4)return fail(429,"quota");
 limits.set(user.id,{...quota,count:quota.count+1,last:now});
 const response=await fetch("https://api.deepseek.com/chat/completions",{method:"POST",
 headers:{"Content-Type":"application/json",Authorization:"Bearer "+key},redirect:"error",signal:AbortSignal.timeout(17000),
 body:JSON.stringify(question(profile.niveau_actuel))});
 if(!response.ok)return fail(502,"deepseek_"+response.status);
 const data=await response.json();
 const answer=data.choices?.[0]?.message?.content?.trim();
 if(!answer||data.choices[0].finish_reason!=="stop")return fail(502,"incomplete");
 return res.status(200).json({model,text:answer.slice(0,600),usage:bill(data.usage,data.created||Math.floor(now/1000))});
 }catch{return fail(502,"unavailable")}
}
