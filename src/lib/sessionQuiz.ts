import {quizReport} from "./quizReport";
import {individualPlan} from "./individualPlan";
export type Item={question:string;options:string[];bonne_reponse:string};
export type Mark={question:string;correct:boolean;bonne_reponse:string;reponse_eleve:string|null;explication?:string};
export type Paper={job:string;id:string;learner:string;exercise:string;title:string;level:string;skill:string;items:Item[];marks:Mark[];score:number;date:string;tracked:boolean};
export type Profile={niveau_co?:string|null;niveau_ce?:string|null;niveau_eo?:string|null;niveau_ee?:string|null};
export const labels={CO:"Compréhension orale",CE:"Compréhension écrite",EO:"Expression orale",EE:"Expression écrite"};
export function planFor(p:Profile|undefined,goal:string){
 return individualPlan([{competence:"CO",niveau:p?.niveau_co??null},{competence:"CE",niveau:p?.niveau_ce??null},
 {competence:"EO",niveau:p?.niveau_eo??null},{competence:"EE",niveau:p?.niveau_ee??null}],goal);
}
export function flag(q:Item,m:Mark){
 if(!q||!m||typeof q.question!=="string"||!Array.isArray(q.options)||!q.options.every(x=>typeof x==="string")||
    q.options.length<2||new Set(q.options).size!==q.options.length||!q.options.includes(q.bonne_reponse)||
    m.question!==q.question||m.bonne_reponse!==q.bonne_reponse||typeof m.correct!=="boolean"||
    (m.reponse_eleve && !q.options.includes(m.reponse_eleve))||m.correct!==(m.reponse_eleve===q.bonne_reponse))
   return "Le corrigé et la version de la question ne concordent pas.";
 if(/quel est le motif|quelle est la raison/i.test(q.question)&&q.options.every(x=>/matin|après-midi|journée|plus tôt|soir|[0-9]h/i.test(x))&&!q.options.some(x=>/parce que|en raison|pour cause/i.test(x)))
   return "La consigne demande une cause, les choix indiquent des horaires. Vérifier la formulation.";
 return "";
}
export function advice(q:Item){
 if(/pourquoi|motif|raison/i.test(q.question))return "Faire reformuler la cause en complétant « parce que… », puis vérifier sur une autre annonce.";
 if(/quelle heure|horaire/i.test(q.question))return "Faire distinguer l’heure annoncée du lieu, puis demander ce qui change et ce qui reste identique.";
 if(/quand|date/i.test(q.question))return "Faire relever les deux dates, puis faire justifier celle à retenir.";
 return "Demander quel indice justifie la réponse, puis vérifier sur un autre support.";
}
export function analyse(p:Paper){
 const rows=p.items.map((item,i)=>({item,mark:p.marks[i],reason:flag(item,p.marks[i]),i}));
 const usable=rows.filter(r=>!r.reason);
 return {rows,usable:usable.length,hits:usable.filter(r=>r.mark.correct).length,
  errors:usable.filter(r=>!r.mark.correct),alerts:rows.filter(r=>r.reason)};
}
export function selectPapers(all:Paper[],mode:"first"|"last"){
 const map=new Map<string,Paper>();
 const sorted=[...all].sort((a,b)=>a.date.localeCompare(b.date)||a.id.localeCompare(b.id));
 for(const p of sorted){
   const key=JSON.stringify([p.learner,p.exercise,p.items]);
   if(mode==="last"||!map.has(key))map.set(key,p);
 }
 return [...map.values()].sort((a,b)=>b.date.localeCompare(a.date));
}
export function statsFor(p:Paper,papers:Paper[]){
 const cohort=papers.filter(x=>x.exercise===p.exercise&&JSON.stringify(x.items)===JSON.stringify(p.items));
 const indices=p.items.map((_,i)=>i).filter(i=>cohort.every(x=>!flag(x.items[i],x.marks[i])));
 // Descriptive results only. Legacy homework does not record help usage.
 const report=quizReport(indices.map(i=>({choices:p.items[i].options,correct:p.items[i].bonne_reponse})),
   cohort.map(x=>({learnerKey:x.learner,order:Date.parse(x.date),completed:true,preview:false,incident:false,assisted:false,
   answers:indices.map(i=>x.marks[i].reponse_eleve||null)})));
 return new Map(indices.map((i,k)=>[i,report[k]]));
}
