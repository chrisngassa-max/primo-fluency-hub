import {useState} from "react";
import {levels,resources,flagged,activity,resourceFor,type Resource} from "@/lib/fle160";
import {themes} from "@/lib/prescription";
import {labels} from "@/lib/sessionQuiz";

const reviewed=Array.from(resources.values()).filter(r=>r.audit);
const decisions:Record<string,string>={charge:"Consigne allégée",clarification:"Exercice précisé",fp:"Faux positif",variante:"Variante liée"};
const groups=[
 {name:"Modifiés",rows:reviewed.filter(r=>r.audit?.before)},
 {name:"Faux positifs",rows:reviewed.filter(r=>r.audit?.type==="fp")},
 {name:"Variantes liées",rows:reviewed.filter(r=>r.audit?.type==="variante")},
 {name:"Avis à examiner",rows:reviewed.filter(flagged)}
];

export function Reviews({row}:{row:Resource}){
 const a=row.audit;
 return <div className="space-y-2">
 {a&&<div className="rounded-lg border p-3 space-y-1">
 <p className="font-semibold">{decisions[a.type]}</p><p>{a.why}</p>
 <details className="text-sm"><summary className="cursor-pointer text-primary">{a.before?"Comparer avec la version précédente":"Voir les avis initiaux"}</summary>
 {a.before&&<p className="my-2">{a.before}</p>}
 {a.qwen.map((s,i)=><p key={i}><b>Qwen · </b>{s}</p>)}
 {a.gemma.map((s,i)=><p key={i}><b>Gemma · </b>{s}</p>)}
 </details></div>}
 <details className={"rounded-lg p-2 text-sm "+(flagged(row)?"bg-amber-50 text-amber-950":"bg-muted")}>
 <summary className="cursor-pointer font-medium">{a?"Nouvelle relecture · ":""}Qwen et Gemma · {flagged(row)?"avis à examiner":"aucun signalement"}</summary>
 {(["qwen","gemma"] as const).map(m=><div key={m} className="mt-2"><strong>{m==="qwen"?"Qwen 3.6":"Gemma 4"}</strong>
 {row[m].length?row[m].map((s,i)=><p key={i}>{s}</p>):<p>Aucun problème signalé sur le texte.</p>}</div>)}
 {flagged(row)&&<p className="mt-2 text-xs font-medium">{row.id.endsWith("CO")||row.id.endsWith("CE")?"Contrôle CapTCF · clé unique parmi quatre choix et indice présent dans le support. Les variantes d’un même thème ne sont pas des preuves indépendantes.":"Contrôle CapTCF · consigne et situation présentées ensemble. L’élève peut inventer les détails manquants. Vérifiez la charge de la tâche."}</p>}
 <p className="mt-2 text-xs">Contrôle des textes uniquement. La validation pédagogique vous appartient.</p></details></div>;
}

export function FleBank(){
 const [n,setN]=useState(0),[level,setLevel]=useState("A1"),[skill,setSkill]=useState("CO");
 const [filter,setFilter]=useState(0);
 const jump=(id:string)=>{const [session,level,skill]=id.split("-");setN(Number(session.slice(1))-1);setLevel(level);setSkill(skill)};
 const row=resourceFor(n,level,skill)!;
 const x=activity(row),item=x.contenu.items[0];
 const buttons=(values:string[],selected:string,set:(v:string)=>void,names?:Record<string,string>)=>
 <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">{values.map(v=>
 <button key={v} type="button" aria-pressed={selected===v} onClick={()=>set(v)}
 className={"rounded-md border px-2 py-2 font-medium "+(selected===v?"bg-primary text-primary-foreground":"hover:bg-muted")}>{names?.[v]??v}</button>)}</div>;
 return <details className="rounded-xl border bg-background p-4 text-sm">
 <summary className="cursor-pointer font-semibold">Banque FLE · 160 exercices · A1 à B2</summary>
 <div className="mt-3 space-y-3">
 <p className="text-muted-foreground">10 séances · 4 compétences · 4 niveaux. Aperçu formateur, sans attribution.</p>
 <div className="rounded-xl border bg-muted/30 p-3 space-y-2">
 <h4 className="font-semibold">Bilan de la double relecture · {reviewed.length} exercices repris</h4>
 <p className="text-xs">Les trois premières catégories décrivent le tri. Le dernier filtre montre les remarques de la nouvelle relecture.</p>
 <div className="grid grid-cols-2 sm:grid-cols-4 gap-1">{groups.map(({name,rows},i)=>
 <button key={name} type="button" className={"rounded-lg border p-2 text-left "+(filter===i?"bg-primary text-primary-foreground":"bg-background hover:bg-muted")}
 disabled={!rows.length} aria-pressed={filter===i} onClick={()=>{setFilter(i);jump(rows[0].id)}}>
 <span className="block font-semibold text-lg">{rows.length}</span>{name}</button>)}</div>
 <select aria-label="Exercice du bilan" className="w-full rounded-lg border p-2 bg-background" value={groups[filter].rows.includes(row)?row.id:""} onChange={e=>jump(e.target.value)}>
 <option disabled value="">Consulter un exercice du bilan</option>
 {groups[filter].rows.map(r=><option key={r.id} value={r.id}>{r.id} · {r.topic}</option>)}</select>
 </div>
 <select aria-label="Thème de la banque" className="w-full rounded-lg border p-2 bg-background" value={n} onChange={e=>setN(Number(e.target.value))}>
 {themes.map((theme,i)=><option key={theme} value={i}>{i+1} · {theme}</option>)}</select>
 {buttons(levels,level,setLevel)}
 {buttons(Object.keys(labels),skill,setSkill,labels)}
 <article key={row.id} className="rounded-lg border p-4 space-y-3">
 <h4 className="font-semibold">{x.titre}</h4>
 <p>{x.consigne}</p>
 {x.contenu.texte&&<blockquote className="border-l-4 pl-3">{x.contenu.texte}</blockquote>}
 {x.contenu.script_audio&&<p className="bg-muted p-3 rounded-lg">Script oral · {x.contenu.script_audio}</p>}
 <p className="font-medium">{item.question}</p>
 {item.options?<><ol className="grid gap-2 sm:grid-cols-2">{item.options.map((s,i)=><li className="border rounded p-2" key={s}>{String.fromCharCode(65+i)} · {s}</li>)}</ol>
 <details><summary className="cursor-pointer text-primary font-medium">Voir le corrigé</summary>
 <p className="font-semibold">{item.bonne_reponse}</p><p>{item.explication}</p></details></>:
 <p>À observer · respect de la tâche, organisation, langue, adaptation au destinataire et {skill==="EO"?"intelligibilité et interaction":"lisibilité et cohésion"}. Relever un exemple et proposer une reprise.</p>}
 <Reviews row={row}/>
 </article></div></details>;
}
