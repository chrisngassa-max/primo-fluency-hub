import type {LiveEvent} from "@/hooks/useLiveSession";
import {flag,advice,type Item} from "./sessionQuiz";

export type Job={id:string;exercice_id:string;eleve_id:string;statut:string};
export type Attempt={source_app:string|null;learner_id:string|null;exercise_id:string|null;item_results:unknown;status:string|null};
export type Quiz={id:string;titre:string;items:Item[]};
export type Observation={key:string;learner:string;title:string;values:string[];questions:Item[];changed:number;opened:number;seen:number};
export type Signal={learner:string;kind:"repeat"|"slow"|"wrong"|"corrected";detail:string;tip:string;time:number};
const minute=60000;
const clean=(s:unknown)=>typeof s==="string"?s.trim():"";
const names:Record<string,string>={
 LEX_CONFUSION:"Lexique",CONSIGNE_NC:"Consigne",GRAM_ACCORD:"Accord",GRAM_TEMPS:"Temps verbal",
 HORS_SUJET:"Hors sujet",INTERPRETATION:"Interprétation",JUSTIFICATION:"Justification",PHONO:"Phonologie",
 PRODUCTION_COURTE:"Production courte",REGISTRE:"Registre",COHERENCE_ADMIN:"Cohérence administrative",
 CO_DISCRIMINATION:"Discrimination à l’écoute",METHODO_REPERAGE:"Repérage à l’écrit",
 STRUCT_CONJ:"Conjugaison",STRUCT_MORPHO:"Morphosyntaxe",STRUCT_CONNECTEURS:"Connecteurs"
};

// A pre-existing snapshot is not proof of recent activity. Start timing only
// after a recent opening event or a change actually seen by this dashboard.
export function observe(previous:Observation[],jobs:Job[],attempts:Attempt[],quizzes:Quiz[],events:LiveEvent[],now:number){
 const result:Observation[]=[];
 for(const job of jobs){
  if(["fait","arrete","annule","archive"].includes(job.statut))continue;
  const learner=job.eleve_id,key="primo-live:"+job.id;
  const ex=quizzes.find(x=>x.id===job.exercice_id);
  if(!ex||!Array.isArray(ex.items)||!ex.items.length)continue;
  const a=attempts.filter(x=>x.source_app===key&&x.learner_id===learner&&x.exercise_id===ex.id);
  if(a.length>1||a.length&&a[0].status!=="in_progress")continue;
  const payload=a[0]?.item_results as {items?:{reponse?:unknown;idx?:number}[];provisional?:boolean}|undefined;
  const items=payload?.items;
  if(a.length&&(!Array.isArray(items)||!items.length||items.length>ex.items.length||payload?.provisional===false||
   items.some((v,i)=>!v||v.idx!==undefined&&v.idx!==i)))continue;
  const values=items?items.map(v=>clean(v.reponse)):ex.items.map(()=>"");
  const old=previous.find(x=>x.key===key&&x.learner===learner);
  const recent=events.filter(e=>e.eleve_id===learner&&["exercice_demarre","exercice_termine","fiche_terminee"].includes(e.event_type))
   .sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at))[0];
  const opened=recent?.event_type==="exercice_demarre"&&recent.payload?.exercice_id===ex.id?Date.parse(recent.created_at):0;
  const change=!!old&&JSON.stringify(values)!==JSON.stringify(old.values);
  let changed=old?.changed??0;
  if(change)changed=now;
  else if(opened&&opened!==old?.opened&&opened>changed&&opened<=now&&now-opened<15*minute)changed=values.some(Boolean)?now:opened;
  if(recent&&!opened&&Date.parse(recent.created_at)>=changed)changed=0;
  if(old&&now-old.seen>15000&&!change)changed=0;
  result.push({key,learner,title:ex.titre,values,questions:ex.items.slice(0,values.length),changed,opened,seen:now});
 }
 return result;
}
export function signals(rows:Observation[],events:LiveEvent[],now:number,seconds:number){
 const out:Signal[]=[];
 for(const row of rows){
  const {learner,values,questions,changed,title}=row;
  const elapsed=Math.floor((now-changed)/1000);
  if(!changed||elapsed<0||elapsed>=900||now-row.seen>15000)continue;
  const count=values.filter(Boolean).length;
  if(count<values.length&&elapsed>=seconds)out.push({learner,kind:"slow",time:changed,
   detail:title+" · "+count+"/"+values.length+" renseignées · "+Math.floor(elapsed/60)+" min "+String(elapsed%60).padStart(2,"0")+" s sans changement",
   tip:"Vérifier l’écoute et la connexion, puis demander ce qui pose problème."});
  values.forEach((value,i)=>{
   const q=questions[i];
   if(!value||!q||!Array.isArray(q.options)||!q.options.includes(value)||value===q.bonne_reponse||
      flag(q,{question:q.question,reponse_eleve:value,bonne_reponse:q.bonne_reponse,correct:false}))return;
   out.push({learner,kind:"wrong",time:changed,detail:title+" · Q"+(i+1)+" · "+q.question+" · Choix provisoire « "+value+" »",tip:advice(q)});
  });
 }
 // Prefer the existing server classification. Never infer a repeated error
 // from a student toggling an option or from repeated polling.
 const recent=events.filter(e=>e.eleve_id&&now>=Date.parse(e.created_at)&&now-Date.parse(e.created_at)<10*minute)
  .sort((a,b)=>Date.parse(b.created_at)-Date.parse(a.created_at));
 const groups=new Map<string,Set<string>>();
 for(const e of recent){
  const learner=e.eleve_id!,type=e.type_erreur_id;
  if(e.event_type==="reponse_incorrecte"&&type&&e.payload?.exercice_id&&Number.isInteger(e.payload.item_idx)){
   const k=JSON.stringify([learner,type]);
   const ids=groups.get(k)??new Set<string>();
   ids.add(JSON.stringify([e.payload.exercice_id,e.payload.item_idx]));groups.set(k,ids);
  }
 }
 const used=new Set<string>();
 for(const e of recent){
  if(!["reponse_incorrecte","erreur_repetee"].includes(e.event_type))continue;
  const learner=e.eleve_id!,type=e.type_erreur_id,key=JSON.stringify([learner,type]);
  if(used.has(key))continue;
  const repeated=type&&((groups.get(key)?.size??0)>=3||recent.some(r=>r.eleve_id===learner&&r.type_erreur_id===type&&r.event_type==="erreur_repetee"));
  const label=type?names[type]??"Même catégorie":"Réponse corrigée";
  const detail=clean(e.payload?.question);
  out.push({learner,kind:repeated?"repeat":"corrected",time:Date.parse(e.created_at),
   detail:label+(repeated?" · 3 occurrences en 10 min":"")+(detail?" · "+detail:""),
   tip:repeated?"Reprendre un exemple avec l’élève, puis vérifier sur une autre question.":"Faire expliquer le choix avant de donner un indice."});
  used.add(key);
 }
 const priority={repeat:0,slow:1,wrong:2,corrected:3};
 return out.sort((a,b)=>priority[a.kind]-priority[b.kind]||b.time-a.time);
}

// Local playback, isolated from the real roster and all persistence.
export function rehearsal(t:number,seconds=90){
 const begin=1800000000000;
 const jobs:Job[]=["A2","B1"].map(id=>({id,eleve_id:id,exercice_id:id,statut:"en_cours"}));
 const quizzes:Quiz[]=[
  {id:"A2",titre:"Annonce du bus",items:[
   {question:"Où part le bus ?",options:["Devant la gare","Au marché"],bonne_reponse:"Devant la gare"},
   {question:"Pourquoi est-il retardé ?",options:["Des travaux","Une panne"],bonne_reponse:"Des travaux"},
   {question:"À quelle heure part-il ?",options:["À neuf heures","À dix heures"],bonne_reponse:"À neuf heures"}]},
  {id:"B1",titre:"Changements d’horaires",items:["À quelle heure commence le cours ?","À quelle heure ouvre le bureau ?","À quelle heure finit la réunion ?"].map((question,i)=>({
   question,options:[["À neuf heures","À midi","À seize heures"][i],["En salle deux","Au premier étage","Dans le hall"][i]],bonne_reponse:["À neuf heures","À midi","À seize heures"][i]
  }))}
 ];
 const events:LiveEvent[]=jobs.map(({id})=>({id,session_id:"demo",eleve_id:id,event_type:"exercice_demarre",created_at:new Date(begin).toISOString(),
  payload:{exercice_id:id},type_erreur_id:null,priorite_score:null}));
 const stage=seconds+10;
 const history=(time:number)=>[
  [time>=10?"Devant la gare":"",time>=stage+80?"Des travaux":"",time>=stage+100?"À neuf heures":""],
  [time>=30?"En salle deux":"",time>=70?"Au premier étage":"",time>=stage+20?"Dans le hall":""]
 ];
 const snapshots=(time:number):Attempt[]=>jobs.map(({id},i)=>({source_app:"primo-live:"+id,learner_id:id,exercise_id:id,
  status:i===1&&time>=stage+40?"completed":"in_progress",item_results:{items:history(time)[i].map((reponse,idx)=>({idx,reponse}))}}));
 let rows:Observation[]=[];
 for(let time=0;time<=t;time+=10)rows=observe(rows,jobs,snapshots(time),quizzes,events,begin+time*1000);
 if(t>=stage+40)for(let i=0;i<3;i++)events.push({id:"e"+i,session_id:"demo",eleve_id:"B1",event_type:"reponse_incorrecte",
   created_at:new Date(begin+(stage+40)*1000).toISOString(),type_erreur_id:"CONSIGNE_NC",priorite_score:null,
   payload:{exercice_id:"B1",item_idx:i,question:quizzes[1].items[i].question}});
 return {alerts:signals(rows,events,begin+t*1000,seconds),students:quizzes.map((q,i)=>{
  const choices=history(t)[i],count=choices.filter(Boolean).length;
  return {id:q.id,title:q.titre,choices,count,questions:q.items,
   status:i===1&&t>=stage+40?"Copie corrigée":count===3?"Réponses saisies":i===0&&count===1&&t>=stage?"En pause sur Q2":"Travaille sur Q"+(count+1)};
 })};
}
