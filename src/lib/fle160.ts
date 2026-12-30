import rows from "./fle160.json";
import type {Exercise} from "./prescription";
export type Resource = typeof rows[number];
export const levels=["A1","A2","B1","B2"];
export const resources=new Map(rows.map(x=>[x.id,x]));
export function resourceFor(n:number,level:string,skill:string){
 return resources.get("S"+String(n+1).padStart(2,"0")+"-"+level+"-"+skill);
}
export function activity(row:Resource):Exercise{
 const [,level,skill]=row.id.split("-");
 return {titre:row.id+" · "+row.topic,competence:skill as Exercise["competence"],niveau_vise:level,
  format:skill==="EO"?"production_orale":skill==="EE"?"production_ecrite":"qcm",
  difficulte:levels.indexOf(level)+1,contenu:row.contenu,consigne:row.consigne,point_a_maitriser_id:""};
}
export function flagged(row:Resource){
 return row.qwen.length+row.gemma.length>0;
}
