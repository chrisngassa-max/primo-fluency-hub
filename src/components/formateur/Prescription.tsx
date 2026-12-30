import {Reviews} from "./FleBank";
import {flagged} from "@/lib/fle160";
import {useRef,useState} from "react";
import {useQuery,useQueryClient} from "@tanstack/react-query";
import {supabase} from "@/integrations/supabase/client";
import {labels} from "@/lib/sessionQuiz";
import {objectives,prescribe,themes,type Bank,type Plan} from "@/lib/prescription";

type Props={teacher:string;session:string;learner:string;name:string;plan:Plan;exclude:string[];errors:string[]};
const primary="rounded-lg bg-primary text-primary-foreground px-4 py-2 font-semibold disabled:opacity-50";
const outline="rounded-lg border px-3 py-2 hover:bg-muted disabled:opacity-50";
async function loadResources({teacher,session,learner}:Props){
 const [bank,previous,group,refs]=await Promise.all([
  (supabase as any).from("exercices").select("id,titre,consigne,competence,format,niveau_vise,difficulte,contenu,point_a_maitriser_id,theme,validation_status,points_a_maitriser!exercices_point_a_maitriser_id_fkey(nom)" as string)
   .eq("formateur_id",teacher).is("eleve_id",null).eq("is_template",false).eq("is_devoir",false)
   .eq("p0_homework_executable",true).in("validation_status",["validated_auto","approved_human"]).in("competence",["CO","CE","EO","EE"]).order("id") as PromiseLike<{data:Bank[];error:unknown}>,
  supabase.from("devoirs").select("ex:exercices!devoirs_exercice_id_fkey(titre)").eq("formateur_id",teacher).eq("eleve_id",learner).order("created_at",{ascending:false}).limit(1000),
  supabase.from("sessions").select("group_id").eq("id",session).single(),
  supabase.from("points_a_maitriser").select("id,nom,sous_sections!inner(epreuves!inner(competence))").order("ordre")
 ]);
 if(refs.error||bank.error||bank.data.length>=1000||previous.error||previous.data.length>=1000||group.error||!group.data.group_id)throw Error("Ressources indisponibles");
 return {points:refs.data.map(p=>({id:p.id,nom:p.nom,skill:String(p.sous_sections.epreuves.competence)})),bank:bank.data,done:previous.data.map(x=>x.ex?.titre??""),group:group.data.group_id};
}
export function Prescription(props:Props){
 const [opened,setOpen]=useState(false);
 const {teacher,session,learner,plan}=props;
 const q=useQuery({queryKey:["prescription",teacher,session,learner],enabled:opened,queryFn:()=>loadResources(props),retry:1,refetchOnWindowFocus:false});
 if(!plan.priorities.length)return null;
 return <section aria-label="Prescription pédagogique" className="mt-4 rounded-xl border p-4 text-sm space-y-3">
 <div className="flex items-center justify-between flex-wrap gap-2"><div><h3 className="font-semibold text-base">Prescription pédagogique</h3>
 <p className="text-muted-foreground">TCF IRN · 10 séances de 3 h · {props.name}</p></div>
 <button type="button" className={opened?outline:primary} aria-expanded={opened} onClick={()=>setOpen(!opened)}>{opened?"Fermer la sélection":"Préparer les exercices"}</button></div>
 {opened&&(q.isError?<button type="button" className={outline} onClick={()=>q.refetch()}>Lecture impossible · Réessayer</button>:q.data?
 <Selection {...props} {...q.data} key={q.dataUpdatedAt}/>:<p role="status">Lecture de la banque et des devoirs…</p>)}
 </section>;
}
function nextWeek(){
 const d=new Date();d.setDate(d.getDate()+7);
 return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);
}
export function Selection({points,bank,done,group,plan,exclude,learner,name,session,errors}:Props&Awaited<ReturnType<typeof loadResources>>){
 const cache=useQueryClient();
 const lessons=prescribe(plan,bank,[...done,...exclude],true);
 const hint=errors.some(s=>/heure|pourquoi|report|horaire/i.test(s));
 const [n,setN]=useState(hint&&lessons[2].choices.length?2:0);
 const [omit,setOmit]=useState<string[]>([]);
 const [date,setDate]=useState(nextWeek);
 const [request,setRequest]=useState("");
 const [status,setStatus]=useState<"idle"|"pending"|"failed"|"sent">("idle");
 const lock=useRef(false);
 const [chosen,setChosen]=useState<Record<string,string>>({});
 const {theme}=lessons[n];
 const choices=lessons[n].choices.map(row=>{
  const x=row.exercise;
  const {options,initial}=objectives(n,x,points);
  return {...row,options,exercise:{...x,point_a_maitriser_id:chosen[x.titre]??initial}};
 });
 const selected=choices.filter(x=>!omit.includes(x.exercise.titre));
 const deadline=new Date(date+"T23:59:59");
 const complete=selected.every(x=>x.options.some(p=>p.id===x.exercise.point_a_maitriser_id));
 const [checked,check]=useState<string[]>([]);
 const examined=selected.every(x=>!x.resource||!flagged(x.resource)||checked.includes(x.resource.id));
 const valid=examined&&complete&&selected.length>0&&deadline.getTime()>Date.now();
 const locked=status!=="idle";
 async function send(){
  if(!request||lock.current||!valid||status==="sent")return;
  lock.current=true;setStatus("pending");
  try{
   const {data,error}=await (supabase as any).rpc("send_automatic_homework",{
    p_request_id:request,p_session_id:session,p_group_id:group,p_deadline:deadline.toISOString(),
    p_entries:selected.map(({exercise})=>({student_id:learner,serie:1,exercise}))
   });
   if(error||data?.request_id!==request||data.homework_count!==selected.length||data.exercise_count!==selected.length)throw Error();
   setStatus("sent");
   void cache.invalidateQueries({predicate:q=>q.queryKey[0]!=="prescription"});
   void cache.invalidateQueries({queryKey:["prescription"],refetchType:"none"});
  }catch{setStatus("failed");lock.current=false;}
 }
 if(status==="sent")return <p role="status">{selected.length} exercice(s) attribué(s) à {name} pour le {deadline.toLocaleDateString("fr-FR")}.</p>;
 return <>
 <p>Écart à la cible {plan.goal} · {plan.priorities.map(c=>labels[c]+" ("+plan.distribution.find(x=>x.competence===c)?.niveau+")").join(" et ")}.</p>
 {hint&&<p className="text-muted-foreground">Piste issue de la copie · séance 3 pour retravailler l’horaire ou la cause d’un changement.</p>}
 <div className="grid grid-cols-5 sm:grid-cols-10 gap-1">{themes.map((t,i)=><button type="button" key={t} title={t} disabled={locked} aria-label={"Séance "+(i+1)+" · "+t} aria-pressed={i===n}
 onClick={()=>{setN(i);setRequest("");setOmit([])}} className={i===n?primary+" !px-1":outline+" !px-1"}>{String(i+1).padStart(2,"0")}</button>)}</div>
 <h4 className="font-semibold">Séance {n+1} · {theme}</h4>
 {plan.priorities.filter(c=>!choices.some(x=>x.exercise.competence===c)).map(c=><p key={c}>{labels[c]} · aucun exercice inédit compatible à ce niveau.</p>)}
 <div className={"grid gap-3 grid-cols-1 "+(choices.length>1?"lg:grid-cols-2":"")}>{choices.map(({exercise:x,options,source,resource})=>
 <article key={x.titre} className="rounded-lg border p-3 space-y-2 break-words">
 <label className="flex items-start gap-2 cursor-pointer"><input className="mt-1" type="checkbox" disabled={locked} checked={!omit.includes(x.titre)} onChange={e=>{setRequest("");setOmit(e.target.checked?omit.filter(v=>v!==x.titre):[...omit,x.titre])}}/>
 <strong>{labels[x.competence]} · {x.niveau_vise}</strong></label>
 <p className="text-xs text-muted-foreground">{resource?"Banque FLE · séance et niveau exacts":source?"Banque · rapprochement thématique":"Adaptation CapTCF · à relire"}</p>
 <label className="block text-xs">Objectif · {x.competence}
 <select className="block mt-1 p-2 rounded border bg-background text-sm w-full min-w-0" disabled={locked} value={x.point_a_maitriser_id}
 onChange={e=>{setRequest("");setChosen({...chosen,[x.titre]:e.target.value})}}>
 <option value="">{options.length?"Choisir un objectif":"Aucun objectif compatible"}</option>
 {options.map(p=><option key={p.id} value={p.id}>{p.nom}</option>)}</select></label>
 <p className="font-medium">{x.titre}</p><p>{x.consigne}</p>
 {x.contenu.texte&&<blockquote className="bg-muted rounded p-2">{x.contenu.texte}</blockquote>}
 {x.contenu.script_audio&&<p className="bg-muted rounded p-2">Script à écouter · {x.contenu.script_audio}</p>}
 {x.contenu.items.map((item,i)=><div key={i} className="space-y-1"><p>{item.question}</p>
 {item.options?<><p>{item.options.join(" / ")}</p><p className="text-emerald-800">Réponse · {item.bonne_reponse}</p><p>{item.explication}</p></>:<p className="text-muted-foreground">Correction formateur · respect de la consigne, clarté du message et adaptation au destinataire.</p>}</div>)}
 {resource&&<><Reviews row={resource}/>{flagged(resource)&&<label className="flex items-start gap-2 text-sm"><input type="checkbox" className="mt-1" disabled={locked} checked={checked.includes(resource.id)} onChange={e=>{setRequest("");check(e.target.checked?[...checked,resource.id]:checked.filter(id=>id!==resource.id))}}/>J’ai examiné les avis et je retiens cette activité.</label>}</>}
 </article>)}</div>
 <div className="border-t pt-3 flex flex-wrap gap-3 items-center justify-between">
 <label>Échéance <input type="date" disabled={locked} className="rounded border bg-background p-2" value={date} onChange={e=>{setDate(e.target.value);setRequest("")}}/></label>
 {!request?<button type="button" disabled={!valid} className={primary} onClick={()=>setRequest(crypto.randomUUID())}>Valider ma sélection</button>:
 <><strong>{name} · {selected.length} exercice(s) · séance ouverte</strong>
 <button type="button" className={outline} disabled={locked} onClick={()=>setRequest("")}>Annuler la validation</button>
 <button type="button" disabled={!valid||status==="pending"} className={primary} onClick={send}>{status==="pending"?"Envoi…":status==="failed"?"Réessayer le même envoi":"Attribuer"}</button></>}
 </div>
 <p role="status" className="text-xs text-muted-foreground">{status==="failed"?"Envoi non confirmé. Vérifiez les devoirs avant de réessayer.":!complete?"Choisissez un objectif pour chaque exercice coché.":!examined?"Examinez les avis signalés avant validation.":!valid?"Sélectionnez un exercice et une échéance future.":request?"Sélection validée localement. Seul « Attribuer » crée les devoirs.":"Relisez le contenu et l’objectif proposé. Seuls les exercices cochés seront rattachés à la séance ouverte après validation puis attribution manuelle."}</p>
 </>;
}
