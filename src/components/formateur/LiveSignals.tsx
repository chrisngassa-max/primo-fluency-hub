import {ClassMonitorView} from "./ClassMonitorView";
import {liveEntries,type Feed} from "@/lib/classMonitor";
import {useEffect,useState,useRef} from "react";
import {useQuery} from "@tanstack/react-query";
import {supabase} from "@/integrations/supabase/client";
import {AlertTriangle,Clock3,Repeat2,CheckCircle2} from "lucide-react";
import type {LiveEvent} from "@/hooks/useLiveSession";
import {observe,rehearsal,signals,type Attempt,type Job,type Observation,type Quiz,type Signal} from "@/lib/liveSignals";

const display={
 slow:["Blocage possible","bg-amber-50 text-amber-950 border-amber-300",Clock3],
 wrong:["Mauvaise réponse provisoire","bg-orange-50 text-orange-950 border-orange-300",AlertTriangle],
 corrected:["Erreur après correction","bg-orange-50 text-orange-950 border-orange-300",AlertTriangle],
 repeat:["Erreur répétée","bg-rose-50 text-rose-950 border-rose-300",Repeat2]
} as const;
type Props={feed?:Feed;teacher:string;session:string;members:{eleve_id:string;eleve:{prenom:string;nom:string}|null}[];
 jobs:Job[];attempts:Attempt[]|undefined;events:LiveEvent[];stamp:number;unavailable:boolean;connected:boolean;focus:(id:string)=>void};
const btn="rounded-lg border px-3 py-2 text-sm font-medium hover:bg-muted";
export function SignalList({rows,name,focus}:{rows:Signal[];name:(id:string)=>string;focus?:(id:string)=>void}){
 return <div className="grid grid-cols-1 gap-2 lg:grid-cols-2">{rows.map((r,i)=>{
  const [label,color,Icon]=display[r.kind];
  return <article key={r.kind+r.learner+i} className={"rounded-xl border p-3 space-y-2 break-words "+color}>
   <div className="flex items-center flex-wrap gap-2"><Icon size={17}/><strong>{label}</strong>
   {focus?<button type="button" className="ml-auto font-semibold underline underline-offset-4" onClick={()=>focus(r.learner)}>{name(r.learner)}</button>:<b className="ml-auto">{name(r.learner)}</b>}</div>
   <p>{r.detail}</p><p className="text-xs">{r.tip}</p>
  </article>
 })}</div>;
}

export function Playback({limit}:{limit:number}){
 const [t,move]=useState(0);
 const [playing,play]=useState(true);
 const last=limit+110;
 useEffect(()=>{
  if(!playing||t>=last)return;
  const timer=setTimeout(()=>move(v=>Math.min(last,v+10)),1000);
  return ()=>clearTimeout(timer);
 },[t,playing,last]);
 const {students,alerts}=rehearsal(t,limit);
 const seek=(v:number)=>{play(false);move(v)};
 return <div role="region" aria-label="Simulation A2 et B1" className="rounded-xl border-2 border-dashed border-blue-400 bg-blue-50/40 p-3 space-y-3">
 <div className="flex items-center flex-wrap gap-2"><strong className="mr-auto text-blue-900">Simulation · élèves fictifs · temps ×10</strong>
 <span className="tabular-nums text-sm">{Math.floor(t/60)} min {String(t%60).padStart(2,"0")} s</span>
 <button type="button" className={btn} onClick={()=>{if(t>=last){move(0);play(true)}else play(!playing)}}>{t>=last?"Rejouer":playing?"Pause":"Reprendre"}</button></div>
 <p className="text-xs">Aucun envoi. Les réponses simulées ne comptent pas dans les alertes de la classe.</p>
 <div className="grid gap-2 sm:grid-cols-2">{students.map(s=>
 <article key={s.id} className="bg-card rounded-lg border p-3 space-y-2"><div className="flex gap-2 justify-between"><strong>Profil {s.id} · {s.title}</strong><b>{s.count}/3</b></div>
 <div className="grid grid-cols-3 gap-1">{s.choices.map((v,i)=><div key={i} className={"h-1.5 rounded "+(!v?"bg-muted":v===s.questions[i].bonne_reponse?"bg-emerald-500":"bg-orange-500")}/>)}</div>
 <div className="font-medium">{s.status}</div>
 {s.choices.map((v,i)=><p key={i} className="text-xs">Q{i+1} · {s.questions[i].question} <b className={!v?"text-muted-foreground":v===s.questions[i].bonne_reponse?"text-emerald-800":"text-orange-800"}>{!v?"En attente":v+(v===s.questions[i].bonne_reponse?" ✓":" ✗")}</b></p>)}
 </article>)}</div>
 <div className="flex flex-wrap gap-2">{[["Début",0],["Mauvaise réponse",30],["Blocage",limit+10],["Répétition",limit+50],["Reprise A2",last]].map(([label,v])=>
 <button key={label} type="button" aria-pressed={t===v} className={t===v?"bg-primary text-primary-foreground rounded-lg px-3 py-2":btn} onClick={()=>seek(Number(v))}>{label}</button>)}</div>
 <p className="text-xs">{t>=limit+50?"B1 a répondu par un lieu à trois questions demandant une heure. Les trois erreurs sont classées après correction.":t>=30?"Le choix de B1 peut encore changer avant la remise.":"Les deux élèves ouvrent leur exercice."} {t>=limit+90?"A2 a repris son exercice. L’alerte de blocage disparaît.":""}</p>
 <SignalList rows={alerts} name={id=>"Profil "+id}/>
 </div>;
}

export function LiveSignals({teacher,session,members,jobs,attempts,events,stamp,unavailable,connected,focus,feed}:Props){
 const memory=useRef<Record<string,number>>({});
 const [board,setBoard]=useState<"demo"|"live"|null>(null);
 const [now,tick]=useState(Date.now);
 const [limit,setLimit]=useState(90);
 const [step,setStep]=useState<number|null>(null);
 const [observed,update]=useState<Observation[]>([]);
 const ids=[...new Set(jobs.filter(j=>!["fait","arrete","annule","archive"].includes(j.statut)).map(j=>j.exercice_id))].sort();
 const q=useQuery({queryKey:["signal-keys",teacher,session,ids],enabled:!!ids.length,staleTime:60000,
  queryFn:async()=>{
   const all:Quiz[]=[];
   for(let i=0;i<ids.length;i+=40){
    const {data,error}=await supabase.from("exercices").select("id,titre,items:contenu->items" as string)
     .in("id",ids.slice(i,i+40)).eq("formateur_id",teacher).eq("format","qcm").returns<Quiz[]>();
    if(error)throw error;
    all.push(...data);
   }
   return all;
  }});
 useEffect(()=>{const timer=setInterval(()=>tick(Date.now()),1000);return ()=>clearInterval(timer)},[]);
 const paused=unavailable||q.isError||!!ids.length&&(!stamp||now-stamp>15000||!q.data);
 const data=q.data;
 useEffect(()=>{
  if(paused||!data){update([]);return}
  const when=Date.now();
  update(old=>observe(old,jobs,attempts??[],data,events.filter(e=>e.session_id===session),when));
 },[jobs,attempts,data,events,paused,stamp,session]);
 const current=events.filter(e=>e.session_id===session&&members.some(m=>m.eleve_id===e.eleve_id));
 const active=signals(paused?[]:observed.filter(r=>members.some(m=>m.eleve_id===r.learner)),current,now,limit);
 const name=(id:string)=>{const m=members.find(x=>x.eleve_id===id)?.eleve;return m?[m.prenom,m.nom].join(" "):"Apprenant"};
 return <section aria-label="Alertes en direct" className="rounded-2xl border bg-card p-4 text-sm space-y-3">
 <div className="flex flex-wrap gap-2">
 {feed&&<button className="rounded-lg bg-primary text-primary-foreground px-4 py-2 font-semibold" onClick={()=>setBoard("live")}>Ma classe · vue en onglets</button>}
 <button className={btn} onClick={()=>setBoard("demo")}>Simulation · 12 élèves</button>
 </div>
 {board==="demo"&&<ClassMonitorView close={()=>setBoard(null)}/>}
 {board==="live"&&feed&&<ClassMonitorView memory={memory} close={()=>setBoard(null)} focus={focus}
 notice={paused?"Données QCM suspendues":!connected?"Connexion aux événements en attente":"Suivi des activités · dernière situation connue"}
 rows={liveEntries(members.map(m=>m.eleve_id),name,current,active,paused?[]:observed,{...feed,jobs},(data??[]).map(d=>d.id))}/>}
 <header className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-semibold mr-auto">Alertes en direct · {active.length}</h2>
 <label>Sans changement <select className="border rounded-lg bg-background p-2" value={limit} onChange={e=>setLimit(Number(e.target.value))}>
 {[60,90,120,180].map(v=><option key={v} value={v}>{v} s</option>)}</select></label>
 <button type="button" className={btn} aria-expanded={step!==null} onClick={()=>setStep(step===null?1:null)}>{step===null?"Démonstration A2 et B1":"Fermer la démonstration"}</button></header>
 <p className="text-xs text-muted-foreground">{paused?"Suivi des choix suspendu · données indisponibles ou trop anciennes.":!connected?"Connexion aux événements en attente · les résultats peuvent être retardés.":"QCM en cours · choix provisoires. Les erreurs classées restent visibles 10 min."}</p>
 <div role="status" aria-live="polite">{!active.length&&!paused&&<p className="flex items-center gap-2"><CheckCircle2 size={16}/>Aucune alerte récente reçue.</p>}</div>
 <SignalList rows={active} name={name} focus={focus}/>
 {step!==null&&<Playback key={limit} limit={limit}/>}
 <details className="text-xs text-muted-foreground"><summary className="cursor-pointer">Comment lire ces alertes ?</summary>
 <p className="mt-2">Le délai part de l’ouverture observée ou du dernier changement reçu sur un QCM incomplet. Une pause ou une coupure côté élève peut expliquer le silence. Le suivi provisoire expire après 15 minutes sans activité.</p>
 <p>Une correction de choix retire le signal provisoire. La répétition dépend du classement après correction, à trois erreurs de même type en dix minutes. Cliquez sur un nom pour ouvrir la fiche.</p></details>
 </section>;
}
