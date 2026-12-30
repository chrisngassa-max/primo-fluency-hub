import {FleBank} from "./FleBank";
import {Prescription} from "./Prescription";
import {useState} from "react";
import {useQuery} from "@tanstack/react-query";
import {supabase} from "@/integrations/supabase/client";
import {advice,analyse,labels,planFor,selectPapers,statsFor,type Paper,type Profile} from "@/lib/sessionQuiz";
import {BarChart3,RefreshCw,Check,X,TriangleAlert} from "lucide-react";

type Job={id:string;exercice_id:string;eleve_id:string;statut:string};
type Member={eleve_id:string;eleve:{prenom:string;nom:string}|null};
type Props={teacher:string;session:string;members:Member[];jobs:Job[];tracked:string[];levels:Map<string,Profile>};
const box="rounded-xl border bg-card p-4";
const select="rounded-lg border bg-background px-2 py-1.5 text-sm";
const colors=["bg-teal-100 text-teal-900","bg-rose-100 text-rose-900","bg-amber-100 text-amber-900"];
export function SessionQuiz({teacher,session,members,jobs,tracked,levels}:Props){
 const ids=jobs.filter(j=>j.statut==="fait"&&members.some(m=>m.eleve_id===j.eleve_id)).map(j=>j.id).sort();
 const [history,setHistory]=useState(false);
 const query=useQuery({
  queryKey:["session-quiz",teacher,session,ids],
  enabled:!!teacher&&!!session&&!!ids.length,
  refetchOnWindowFocus:true,
  queryFn:async()=>{
   const papers:Paper[]=[];
   for(let start=0;start<ids.length;start+=40){
    const chunk=ids.slice(start,start+40);
    const exids=[...new Set(jobs.filter(j=>chunk.includes(j.id)).map(j=>j.exercice_id))];
    const [ex,results]=await Promise.all([
      supabase.from("exercices").select("id,titre,niveau_vise,competence,format,items:contenu->items" as string).in("id",exids).eq("format","qcm").returns<Array<{id:string;titre:string;niveau_vise:string|null;competence:string;items:unknown}>>(),
      supabase.from("resultats").select("id,devoir_id,eleve_id,exercice_id,created_at,score,correction_detaillee").in("devoir_id",chunk).order("created_at")
    ]);
    if(ex.error||results.error||results.data.length>=1000)throw Error("Lecture incomplète");
    for(const r of results.data){
     const j=jobs.find(x=>x.id===r.devoir_id&&x.eleve_id===r.eleve_id&&x.exercice_id===r.exercice_id);
     const e=ex.data.find(x=>x.id===r.exercice_id);
     if(!j||!e||!Array.isArray(e.items)||!e.items.length||!Array.isArray(r.correction_detaillee)||!Number.isFinite(r.score))continue;
     papers.push({id:r.id,learner:j.eleve_id,exercise:e.id,job:j.id,title:e.titre,level:e.niveau_vise??"—",skill:e.competence,
      items:e.items as unknown as Paper["items"],marks:r.correction_detaillee as unknown as Paper["marks"],score:r.score,date:r.created_at,tracked:false});
    }
   }
   return papers;
  }
 });
 if(!ids.length)return <FleBank/>;
 if(query.isError)return <div role="alert" className={box}>Analyse des quiz indisponible. <button className="underline" onClick={()=>void query.refetch()}>Réessayer</button></div>;
 if(!query.data)return <p role="status">Lecture des quiz rendus…</p>;
 const all=query.data.map(p=>({...p,tracked:tracked.includes("primo-live:"+p.job)}));
 const synced=all.filter(p=>p.tracked);
 const visible=history||!synced.length?all:synced;
 if(!visible.length)return <><FleBank/><p className={box}>Aucune copie de QCM avec corrigé accessible pour cette séance.</p></>;
 return <section aria-label="Analyse des quiz" className="rounded-2xl border border-primary/20 bg-muted/30 p-3 sm:p-5 space-y-4">
  <div className="flex flex-wrap gap-3 justify-between items-center">
   <h2 className="font-semibold text-lg flex items-center gap-2"><BarChart3 className="text-primary" size={21}/> Analyse des quiz</h2>
   <div className="flex flex-wrap gap-3 items-center text-xs">
    {synced.length>0&&synced.length<all.length&&<label className="flex items-center gap-2"><input type="checkbox" checked={history} onChange={e=>setHistory(e.target.checked)}/> Inclure les autres copies ({all.length-synced.length})</label>}
    <button aria-label="Actualiser les quiz" className="rounded-lg p-2 border bg-background" onClick={()=>void query.refetch()}><RefreshCw size={15} className={query.isFetching?"animate-spin":""}/></button>
   </div>
  </div>
  <FleBank/>
  <QuizView context={{teacher,session}} papers={visible} members={members} levels={levels}/>
 </section>;
}
export function QuizView({papers,members,levels,context}:Pick<Props,"members"|"levels">&{papers:Paper[];context?:Pick<Props,"teacher"|"session">}){
 const [mode,setMode]=useState<"first"|"last">("last");
 const [picked,pick]=useState("");
 const [question,setQuestion]=useState<number|null>(null);
 const [goal,setGoal]=useState("");
 const [tab,setTab]=useState<"profile"|"items">("profile");
 const selected=selectPapers(papers,mode);
 const rows=selected.map(p=>({p,...analyse(p)})).sort((a,b)=>a.p.level.localeCompare(b.p.level));
 const active=rows.find(x=>x.p.id===picked)??rows[0];
 if(!active)return null;
 const {p}=active;
 const name=(key:string)=>{const m=members.find(x=>x.eleve_id===key)?.eleve;return m?[m.prenom,m.nom].join(" "):"Profil indisponible"};
 const total=rows.reduce((s,x)=>s+x.rows.length,0);
 const alerts=rows.reduce((s,x)=>s+x.alerts.length,0);
 const plan=planFor(levels.get(p.learner),goal||p.level);
 const stats=statsFor(p,selected);
 const focus=active.rows.find(x=>x.i===question)??active.errors[0]??active.alerts[0]??active.rows[0];
 const st=stats.get(focus.i);
 const target=goal||p.level;
 const open=(paper:Paper,i:number|null)=>{pick(paper.id);setQuestion(i);setTab(i===null?"profile":"items")};
 return <>
 <div className="flex gap-2 flex-wrap items-center text-sm">
   <span className="font-semibold">{new Set(selected.map(x=>x.learner)).size} {selected.length===1?"apprenant":"apprenants"}</span>
   <span>· {total} questions</span>
   {!!alerts&&<span className="rounded-full bg-amber-100 text-amber-900 px-2 py-1">{alerts} à vérifier</span>}
   <select aria-label="Tentative retenue" value={mode} onChange={e=>{setMode(e.target.value as typeof mode);setQuestion(null);pick("")}} className={select+" ml-auto max-w-full"}>
    <option value="last">Dernière remise par exercice</option><option value="first">Première remise par exercice</option>
   </select>
 </div>
 <div className="overflow-x-auto rounded-xl border bg-card">
 <table className="w-full text-sm text-left"><thead className="bg-muted text-xs text-muted-foreground"><tr>
 {["Apprenant","Support","Note","Réponses","Justes retenues"].map(h=><th key={h} className="px-3 py-2 whitespace-nowrap">{h}</th>)}</tr></thead>
 <tbody>{rows.map(x=><tr key={x.p.id} className={"border-t "+(x===active?"bg-primary/5":"")}>
 <td className="p-3"><button aria-pressed={x===active} onClick={()=>open(x.p,null)} className="font-semibold text-primary text-left hover:underline">{name(x.p.learner)}</button></td>
 <td className="px-3 py-2 max-w-[16rem]"><span className="font-medium">{x.p.level} · {x.p.skill}</span><div className="text-xs text-muted-foreground">{x.p.title}</div></td>
 <td className="px-3 font-semibold tabular-nums">{x.p.score} %</td>
 <td className="p-2"><div className="flex gap-1 flex-wrap min-w-[135px]">{x.rows.map(r=>{
 const idx=r.reason?2:r.mark.correct?0:1;
 const Icon=[Check,X,TriangleAlert][idx];
 return <button key={r.i} aria-label={name(x.p.learner)+" Q"+(r.i+1)+" "+["juste","à reprendre","à vérifier"][idx]} onClick={()=>open(x.p,r.i)}
 className={"flex items-center rounded-md text-xs px-1.5 py-2 gap-0.5 "+colors[idx]+(x===active&&r.i===focus.i&&tab==="items"?" ring-2 ring-primary":"")}><Icon size={13}/>Q{r.i+1}</button>})}</div></td>
 <td className="px-3 py-2 whitespace-nowrap">{x.usable?x.hits+" / "+x.usable:"À vérifier"}
 <div className="mt-1 h-1.5 w-20 rounded bg-muted overflow-hidden"><div className="h-full bg-teal-600" style={{width:(x.usable?100*x.hits/x.usable:0)+"%"}}/></div></td>
 </tr>)}</tbody></table></div>
 <p className="text-xs text-muted-foreground">Sélectionnez un nom pour son parcours ou une question pour sa correction. Les questions signalées sont exclues du diagnostic. La note enregistrée reste inchangée.</p>
 <div className="flex flex-wrap gap-2 items-center">
 <strong className="mr-auto">{name(p.learner)} · {p.level}</strong>
 {(["profile","items"] as const).map(k=><button key={k} aria-pressed={k===tab} onClick={()=>setTab(k)} className={"rounded-lg px-3 py-2 text-sm font-medium "+(tab===k?"bg-primary text-primary-foreground":"border bg-card")}>{k==="profile"?"Parcours individuel":"Détail des questions"}</button>)}
 </div>
 {tab==="profile"?<div className="grid gap-3 lg:grid-cols-2">
 <div className={box}>
 <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="font-semibold">Profil enregistré</h3>
 <label className="text-xs">Cible simulée <select className={select} value={goal} onChange={e=>setGoal(e.target.value)}>
 <option value="">Support ({p.level})</option>{["A2","B1","B2"].map(n=><option key={n}>{n}</option>)}</select></label></div>
 <div className="mt-3 space-y-2">{plan.distribution.map(s=><div key={s.competence} className="flex items-center gap-2 text-sm">
 <span className="flex-1">{labels[s.competence]}</span>
 <span className="font-medium">{s.niveau??"À observer"}</span>
 <span className={"rounded px-2 py-1 min-w-16 text-center text-xs "+(plan.priorities.includes(s.competence)?"bg-primary text-primary-foreground":"bg-muted")}>{s.minutes===null?"—":s.minutes.toLocaleString("fr-FR")+" min"}</span>
 </div>)}</div>
 <p className="mt-3 text-xs text-muted-foreground">Projection sur 45 min pour une cible {target}. Les niveaux proviennent du profil et restent à confirmer en autonomie.</p>
 </div>
 <div className={box+" space-y-3"}>
 <h3 className="font-semibold">Prochaine séance</h3>
 <p className="text-sm">{plan.priorities.length?"Priorités proposées · "+plan.priorities.map(c=>labels[c]).join(" et "):plan.guidance}</p>
 <p className="text-sm font-medium">Sur cette copie · {labels[p.skill as keyof typeof labels]??p.skill}</p>
 {active.errors.length?active.errors.map(r=><button className="block text-left text-sm hover:underline" key={r.i} onClick={()=>open(p,r.i)}><b className="text-rose-700">Q{r.i+1} · </b>{advice(r.item)}</button>):<p className="text-sm">Vérifier sur un autre support sans aide.</p>}
 {active.alerts.map(r=><button key={r.i} onClick={()=>open(p,r.i)} className="text-sm text-left rounded-lg p-2 bg-amber-50 text-amber-900">Q{r.i+1} · {r.reason}</button>)}
 <p className="text-xs text-muted-foreground">Aucune attribution automatique.</p>
 </div></div>:<div className="grid gap-3 lg:grid-cols-2">
 <div className={box+" space-y-2 text-sm"}>
 <h3 className="font-semibold">Q{focus.i+1} · {String(focus.item?.question??"Question indisponible")}</h3>
 {focus.reason&&<p className="rounded-lg p-2 bg-amber-50 text-amber-900">{focus.reason}</p>}
 <p>Choix de l’apprenant · <b>{String(focus.mark?.reponse_eleve||"Sans réponse")}</b></p>
 <p>Corrigé enregistré · <b>{String(focus.mark?.bonne_reponse??"Indisponible")}</b></p>
 <p className="text-muted-foreground">{String(focus.mark?.explication??"")}</p></div>
 <div className={box+" text-sm space-y-2"}><h3 className="font-semibold">Choix du groupe · même version</h3>
 {st?<><p>{st.hits} réponse(s) juste(s) sur {st.n} · {st.omissions} sans réponse</p>
 {st.choices.map(c=><div key={c.value} className="flex gap-2 items-center"><span className="flex-1">{c.value}</span><span className="w-16 h-2 rounded bg-muted overflow-hidden"><span className={"block h-full "+(c.correct?"bg-teal-600":"bg-slate-400")} style={{width:(100*c.count/st.n)+"%"}}/></span><b>{c.count}</b></div>)}
 <p className="text-xs text-muted-foreground">{st.discriminationPct===null?(st.n<20?"Indice de discrimination masqué avant 20 copies comparables.":"Indice non calculable, résultats trop uniformes."):"Indice de discrimination · "+st.discriminationPct.toFixed(1)+" %"+(st.review?" · vérifier cette question":"")} Usage des aides non vérifié.</p></>:<p>Statistiques suspendues pour cette question. Vérifier la consigne et le corrigé.</p>}
 </div></div>}
 {tab==="profile"&&context&&<Prescription key={JSON.stringify([context.teacher,context.session,p.learner,p.id,target,plan.distribution])}
 {...context} learner={p.learner} name={name(p.learner)} plan={plan}
 exclude={papers.filter(x=>x.learner===p.learner).map(x=>x.title)}
 errors={active.errors.map(r=>r.item.question)}/>}
 </>;
}
