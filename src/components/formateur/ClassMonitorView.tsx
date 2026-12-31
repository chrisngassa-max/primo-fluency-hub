import {useEffect,useRef,useState} from "react";
import {createPortal} from "react-dom";
import {classDemo,visit} from "@/lib/classRehearsal";
import {requests,type Entry} from "@/lib/classMonitor";
import "./ClassMonitorView.css";

const labels=["Exercices","Quiz","Bilan","À aider"];
type Props={memory?:{current:Record<string,number>};rows?:Entry[];notice?:string;close?:()=>void;focus?:(id:string)=>void};
export function ClassMonitorView({rows,notice,close,focus,memory}:Props){
 const demo=rows===undefined;
 const [tab,setTab]=useState(0),[step,setStep]=useState(0),[mode,setMode]=useState(-1);
 const [selected,select]=useState(""),[running,run]=useState(false);
 const [actions,setActions]=useState<Record<string,number>>(memory?.current??{});
 useEffect(()=>{if(memory)memory.current=actions},[actions,memory]);
 const board=useRef<HTMLDialogElement>(null);
 const all=rows??classDemo(step,mode);
 const queue=requests(all,actions);
 const pending=queue.filter(r=>!actions[r.request!.id]).length;
 const counts=labels.map((_,n)=>n===3?queue.length:all.filter(x=>x.activity===n).length);
 const visible=tab===3?queue:all.filter(x=>x.activity===tab);
 const pupil=all.find(x=>x.id===selected&&(tab!==3||queue.includes(x)));
 function go(n:number,manual=true){
  if(manual)run(false);
  if(n<step)setActions({});
  setStep(n);setTab(mode<0?visit[n][0]:mode);select(mode<0?visit[n][1]:"");
  if(n===visit.length-1)run(false);
 }
 useEffect(()=>{
  if(!running)return;
  const timer=setTimeout(()=>go(step+1,false),7500);
  return ()=>clearTimeout(timer);
 },[running,step,mode]);
 useEffect(()=>{
  const dialog=board.current;
  if(!dialog)return;
  dialog.showModal();
  return ()=>dialog.close();
 },[]);
 function handle(r:Entry){
  const key=r.request!.id;
  run(false);setActions(prev=>({...prev,[key]:prev[key]?2:1}));
  if(actions[key])select("");
 }
 const state=(r:Entry)=>r.request&&actions[r.request.id]||0;
 const status=(r:Entry)=>state(r)===2?"Aide terminée":state(r)===1?"Pris en charge":r.status;
 const body=<div className="ct12-shell">
 <header><strong>Cap<span>TCF</span>　/　Ma classe</strong>
 <b>{demo?"SIMULATION · 12 élèves fictifs":"Suivi direct · "+all.length+" élèves"}</b>
 {close&&<button onClick={close}>Fermer ×</button>}</header>
 {demo&&<div className="ct12-tools">
 <select aria-label="Répartition" value={mode} onChange={e=>{run(false);setMode(+e.target.value);setTab(Math.max(0,+e.target.value));select("")}}>
 <option value="-1">Groupe réparti</option>{labels.slice(0,3).map((l,i)=><option key={l} value={i}>12 en {l.toLowerCase()}</option>)}</select>
 <button onClick={()=>{go(0);setActions({})}}>Début</button>
 <button disabled={!step} aria-label="Étape précédente" onClick={()=>go(step-1)}>‹</button>
 <button disabled={step===7} onClick={()=>go(step+1)}>Suivant ›</button>
 <button className="ct12-primary" onClick={()=>{if(step===7){go(0);setActions({})}run(!running)}}>{running?"Pause":step===7?"Rejouer":step?"Reprendre":"▶ Visite guidée"}</button>
 </div>}
 <nav aria-label="Activités et demandes">{labels.map((l,i)=><button key={l} aria-pressed={i===tab} onClick={()=>{run(false);setTab(i);select("")}}
 className={i===3&&pending?"ct12-alert":""}>{l} <b key={i===3?pending:0}>{counts[i]}</b></button>)}</nav>
 <div role="status" className="ct12-notice">{demo?(step+1)+"/8 · "+(mode>=0?"12 élèves dans la même activité":visit[step][2]):notice}
 {pending>0&&<strong> · {pending} à traiter</strong>}</div>
 <div className={"ct12-grid"+(pupil?" ct12-focus":"")}>
 <article><table><thead><tr><th>Élève</th><th className="ct12-extra">{tab===3?"Activité":"Support"}</th>
 <th>{["Avancement","Réponses","Étapes","Motif"][tab]}</th><th className="ct12-score">{demo?"1er essai":"Score"}</th>
 <th className="ct12-aid">{tab===2&&demo?"À revoir / aide":demo?"Compagnon IA":"Intervention"}</th><th>Situation</th></tr></thead>
 <tbody>{visible.map(r=><tr key={r.id} className={r.id===selected?"ct12-picked":""} onClick={()=>{run(false);select(r.id===selected?"":r.id)}}>
 <td><button aria-expanded={r.id===selected}>{r.name}</button> <small>{r.level}</small></td>
 <td className="ct12-extra" title={r.subject}>{tab===3?labels[r.activity]:r.subject}</td>
 <td title={tab===3?r.request?.reason:undefined}>{tab===3?r.request?.reason:r.total?<><progress max={r.total} value={r.done}/> {r.done}/{r.total}</>:"—"}</td>
 <td className="ct12-score">{r.score}</td><td className="ct12-aid">{r.aid}</td>
 <td><span className={"ct12-tag ct12-"+(state(r)?"info":r.tone)}>{status(r)}</span></td></tr>)}</tbody></table>
 {!visible.length&&<p>{tab===3?"Aucune demande en attente.":"Aucun élève dans cette activité."}</p>}</article>
 {pupil&&<aside key={pupil.id} aria-label="Fiche individuelle"><div><strong>{pupil.name} {pupil.level}</strong><button onClick={()=>{run(false);select("")}}>Fermer ×</button></div>
 <small>{labels[pupil.activity]} · {pupil.subject} · {status(pupil)}</small>
 {pupil.messages.map((line,i)=><p key={i} className={/^(Compagnon|Correction|Consigne · Busca)/.test(line)?"ct12-chat":""}>{line}</p>)}
 {pupil.request&&state(pupil)!==2&&<button className="ct12-primary" onClick={()=>handle(pupil)}>{state(pupil)?"Marquer comme résolu":"Je prends le relais"}</button>}
 {focus&&<button onClick={()=>{close?.();focus(pupil.id)}}>Fiche et intervention</button>}
 <small>{demo?"Simulation · aucun message envoyé":"Suivi local · ouvrir la fiche pour envoyer une aide."}</small></aside>}
 </div>
 <footer>{demo?"Quiz d’entraînement · Premier essai avant aide · Échanges simulés":"Score du bilan si disponible · Les choix en cours restent provisoires · Prise en charge locale"}</footer>
 </div>;
 return createPortal(<dialog className="ct12-window" aria-label="Pilotage de classe" ref={board} onCancel={e=>{e.preventDefault();run(false);if(selected)select("");else close?.()}}>{body}</dialog>,document.body);
}
