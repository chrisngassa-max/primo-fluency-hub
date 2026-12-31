import type {EleveStateLive,LiveEvent} from "@/hooks/useLiveSession";
import type {Observation,Signal} from "./liveSignals";

export type Entry = {
 id:string; name:string; level?:string; activity:number; subject:string; done:number; total:number;
 score:string; aid:string; status:string; tone:"normal"|"help"|"warn"|"info";
 messages:string[]; request?:{id:string; reason:string; priority:number};
};
export type Feed = {
 companionEvents?:LiveEvent[];
 bilanEvents?:LiveEvent[];
 jobs?:{id:string;exercice_id:string;eleve_id:string}[];
 states:Map<string,EleveStateLive>;
 reports?:{eleve_id:string;score_global:number;created_at:string}[];
 library?:{id:string;titre:string;contenu_texte:string}[];
};
export function requests(rows:Entry[],actions:Record<string,number>){
 return rows.filter(x=>x.request&&actions[x.request.id]!==2).sort((a,b)=>
 (actions[a.request!.id]||0)-(actions[b.request!.id]||0)||a.request!.priority-b.request!.priority);
}
export function latestCall(events:LiveEvent[]){
 return events.filter(e=>e.event_type==="aide_demandee"&&!e.payload?.intervention_acknowled&&!e.payload?.intervention_acknowledged)
  .sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))[0];
}
export function liveEntries(ids:string[],name:(id:string)=>string,events:LiveEvent[],alerts:Signal[],observed:Observation[],feed:Feed,quizIds:string[]):Entry[]{
 return ids.map(id=>{
 const log=events.concat(feed.bilanEvents??[]).filter(e=>e.eleve_id===id).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
 const state=feed.states.get(id);
 const current=state?.exercice_en_cours_id;
 const report=feed.reports?.filter(r=>r.eleve_id===id).sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))[0];
 const latest=log.find(e=>e.payload?.bilan_test_id||e.event_type==="exercice_demarre"||e.event_type==="exercice_termine");
 const bilan=!!latest?.payload?.bilan_test_id||(!current&&!!report&&(!latest||Date.parse(report.created_at)>=Date.parse(latest.created_at)));
 const attempts=observed.filter(o=>o.learner===id&&(!current||feed.jobs?.some(j=>j.eleve_id===id&&j.exercice_id===current&&o.key==="primo-live:"+j.id)));
 const attempt=!bilan&&attempts.length===1?attempts[0]:undefined;
 const activity=bilan?2:attempt||current&&quizIds.includes(current)?1:0;
 const call=latestCall(log);
 const shared=call?.payload?.companion_s01===true?call.payload:null;
 const source=shared?.source==="ia"&&typeof shared.model==="string"&&shared.model?"IA":shared?.source==="faq"?"FAQ":"Sans IA";
 const flags=alerts.filter(s=>s.learner===id);
 const repeat=flags.find(s=>s.kind==="repeat"),slow=flags.find(s=>s.kind==="slow");
 const intervention=log.find(e=>e.event_type==="intervention_recue"&&e.payload?.intervention_id);
 const text=feed.library?.find(x=>x.id===intervention?.payload?.intervention_id);
 const messages=flags.flatMap(s=>[s.detail,s.tip]);
 if(source==="IA"&&typeof shared?.cout==="string"&&shared.cout)messages.push(shared.cout.slice(0,150));
 if(shared&&typeof shared.explication==="string"&&typeof shared.question==="string"){
  messages.unshift("S01 · "+shared.question.slice(0,200),"Compagnon · "+source+(source==="IA"?" · "+String(shared.model).slice(0,80):"")+" · "+shared.explication.slice(0,700));
 }
 if(!bilan&&attempts.length>1)for(const o of attempts)messages.push(o.title+" · "+o.values.map((v,i)=>"Q"+(i+1)+" "+(v||"—")).join(" / "));
 if(attempt)attempt.values.forEach((v,i)=>{if(v)messages.push("Q"+(i+1)+" · "+v)});
 if(intervention)messages.push((intervention.payload?.auto_dispatch?"Aide automatique":"Intervention envoyée")+" · "+(typeof intervention.payload?.contenu_texte==="string"?intervention.payload.contenu_texte:text?[text.titre,text.contenu_texte].filter(Boolean).join(" — "):"Texte indisponible"));
 const chats=(feed.companionEvents??[]).filter(e=>e.eleve_id===id&&e.event_type==="intervention_recue"&&e.payload?.companion_free===true)
  .sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
 const history=chats.slice(0,5).flatMap(e=>{
   const p=e.payload!;
   const time=new Date(e.created_at).toLocaleTimeString("fr-FR");
   return [time+" · "+String(p.question??"").slice(0,400),"Compagnon · DeepSeek Flash · "+String(p.explication??"").slice(0,600),String(p.cout??"").slice(0,150)];
 });
 messages.unshift(...history);
 const classified=log.find(e=>e.event_type==="erreur_repetee"||e.event_type==="reponse_incorrecte");
 const request=call?{id:call.id,reason:shared?"S01 · "+source:call.payload?.categorie==="technique"?"Aide technique":"Appel de l’élève",priority:0}:repeat?{id:id+":"+(log.find(e=>Date.parse(e.created_at)===repeat.time&&e.type_erreur_id)?.id??classified?.id??repeat.time),reason:repeat.detail,priority:1}:undefined;
 return {id,name:name(id),activity,subject:shared?"Compagnon S01":bilan?"Bilan de séance":attempt?.title||state?.exercice_en_cours_titre||"Activité non précisée",
 done:attempt?.values.filter(Boolean).length||0,total:attempt?.values.length||0,
 score:bilan&&report&&report.score_global!=null?Math.round(report.score_global)+" %":"—",
 aid:chats.length?"IA · "+chats.length:shared?"Compagnon · "+source:intervention?intervention.payload?.auto_dispatch?"Aide automatique":"Aide envoyée":"—",
 status:call?"Appel direct":repeat?"Erreur répétée":slow?"Blocage possible":flags.some(f=>f.kind==="wrong")?"Choix à revoir":flags.length?"Erreur corrigée":bilan?(report?"Bilan remis":"En cours"):attempt||current?"En cours":"En attente",
 tone:request?"help":flags.length?"warn":intervention||chats.length?"info":"normal",messages,request};
 });
}
