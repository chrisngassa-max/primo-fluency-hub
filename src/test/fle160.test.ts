import {describe,it,expect} from "vitest";
import {levels,resources,resourceFor,activity} from "@/lib/fle160";
import {prescribe,eligible} from "@/lib/prescription";
import {planFor} from "@/lib/sessionQuiz";
describe("Banque FLE intégrée",()=>{
 it("distingue les décisions initiales des deux nouveaux avis",()=>{
  const checked=[...resources.values()].filter(r=>r.audit);
  expect(checked).toHaveLength(99);
  expect(checked.filter(r=>r.audit?.before)).toHaveLength(52);
  expect(checked.filter(r=>r.audit?.type==="fp")).toHaveLength(41);
  expect(checked.filter(r=>r.audit?.type==="variante")).toHaveLength(6);
  expect(checked.reduce((sum,r)=>sum+r.audit!.gemma.length+r.audit!.qwen.length,0)).toBe(114);
  for(const r of checked){
   expect(r.audit!.why.length).toBeGreaterThan(20);
   expect([...r.qwen,...r.gemma]).not.toContain("OK");
   expect(Boolean(r.audit!.before)).toBe(["charge","clarification"].includes(r.audit!.type));
  }
 });
 it("conserve la clé du train et distingue les tâches écrites de retard",()=>{
  const train=resourceFor(2,"B1","CE")!;
  expect(train.contenu.items[0].bonne_reponse).toBe("Passer avant le début des travaux");
  expect(train.audit?.type).toBe("variante");
  expect(resourceFor(2,"A2","EE")!.contenu.items[0].question).toContain("réunion");
  expect(resourceFor(2,"A1","EE")!.contenu.items[0].question).not.toContain("réunion");
 });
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
