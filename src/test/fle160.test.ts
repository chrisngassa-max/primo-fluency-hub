import {describe,it,expect} from "vitest";
import {levels,resources,resourceFor,activity} from "@/lib/fle160";
import {prescribe,eligible} from "@/lib/prescription";
import {planFor} from "@/lib/sessionQuiz";
describe("Banque FLE intégrée",()=>{
 it("160 activités complètes sur les 4 axes et les 10 séances",()=>{
  expect(resources.size).toBe(160);
  for(let n=0;n<10;n++)for(const level of levels)for(const skill of ["CO","CE","EE","EO"]){
   const row=resourceFor(n,level,skill)!;
   expect(row.qwen).toBeInstanceOf(Array);
   expect(row.gemma).toBeInstanceOf(Array);
   const ex=activity(row);
   expect(eligible({...ex,id:row.id,point_a_maitriser_id:"point",validation_status:"approved_human"})).toBe(true);
   const q=ex.contenu.items[0];
   if(q.options){
    const support=ex.contenu.script_audio??ex.contenu.texte!;
    expect(support.includes(q.explication!.split("« ")[1].split(" »")[0])).toBe(true);
    expect(q.options.filter(s=>s===q.bonne_reponse)).toHaveLength(1);
   }else expect(q.bonne_reponse).toBeUndefined();
  }
 });
 it("A2 et B1 retrouvent leurs niveaux de travail même sans banque distante",()=>{
  const a=planFor({niveau_co:"A1",niveau_eo:"A1",niveau_ce:"A2",niveau_ee:"A2"},"A2");
  const b=planFor({niveau_co:"B1",niveau_eo:"B1",niveau_ce:"B1",niveau_ee:"A2"},"B1");
  for(const plan of [a,b]){
   const rows=prescribe(plan,[],[],true);
   for(const [n,row] of rows.entries()){
    expect(row.choices.map(x=>x.resource?.id)).toEqual(plan.priorities.map(c=>resourceFor(n,plan===a?"A1":"A2",c)?.id));
   }
   expect(prescribe(plan,[],rows[0].choices.map(x=>x.exercise.titre),true)[0].choices).toHaveLength(0);
  }
 });
});
