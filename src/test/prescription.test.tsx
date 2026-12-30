import {describe,it,expect,vi} from "vitest";
import {act} from "react";
import {createRoot} from "react-dom/client";
import {QueryClient,QueryClientProvider} from "@tanstack/react-query";
import {adaptation,objectives,prescribe,eligible,type Bank} from "@/lib/prescription";
import {planFor} from "@/lib/sessionQuiz";
import {Selection} from "@/components/formateur/Prescription";
const rpc=vi.hoisted(()=>vi.fn());
vi.mock("@/integrations/supabase/client",()=>({supabase:{rpc}}));
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
const a=planFor({niveau_co:"A1",niveau_eo:"A1",niveau_ce:"A2",niveau_ee:"A2"},"A2");
const b=planFor({niveau_co:"B1",niveau_eo:"B1",niveau_ce:"B1",niveau_ee:"A2"},"B1");
const bank:Bank[]=(["CO","EO","EE","CE"] as const).map(skill=>({...adaptation(0,skill,"A1",skill),id:skill,validation_status:"validated_auto",titre:"Routine "+skill}));
const points=bank.map(x=>({skill:x.competence,id:x.id,nom:"Routine et loisirs"}));
async function reviewSelection(el:HTMLElement){
 for(const select of el.querySelectorAll("select")){
  if(!select.value)await act(async()=>{select.selectedIndex=1;select.dispatchEvent(new Event("change",{bubbles:true}))});
 }
 for(const input of el.querySelectorAll<HTMLInputElement>("input[type=checkbox]")){
  if(input.closest("label")?.textContent?.includes("examiné")&&!input.checked){
   const validate=Array.from(el.querySelectorAll("button")).find(x=>x.textContent==="Valider ma sélection");
   expect(validate?.disabled).toBe(true);
   await act(async()=>input.click());
  }
 }
}
describe("Prescription",()=>{
 it("un objectif de compréhension ne peut pas recevoir une production",()=>{
  expect(objectives(2,bank[1],points).options.map(p=>p.id)).toEqual(["EO"]);
  expect(objectives(2,bank[2],[points[0]]).initial).toBe("");
 });
 it("A2 et B1 sur dix séances",()=>{
  for(const plan of [a,b]){
   const rows=prescribe(plan,bank,[]);
   expect(rows).toHaveLength(10);
   for(const row of rows){
    expect(row.choices.map(x=>x.exercise.competence)).toEqual(plan===a?["CO","EO"]:["EE"]);
    for(const {exercise} of row.choices){
     expect(exercise.niveau_vise).toBe(plan===a?"A1":"A2");
     expect(eligible({...exercise,id:"mock",validation_status:"approved_human"})).toBe(true);
    }
   }
  }
 });
 it("filtre les doublons, les profils incomplets et les contenus invalides",()=>{
  expect(prescribe(a,bank,[])[0].choices[0].source).toBe("CO");
  expect(prescribe(a,bank,["S01 · Routine CO"])[0].choices[0].source).toBeUndefined();
  expect(prescribe(planFor(undefined,"A2"),bank,[]).flatMap(x=>x.choices)).toHaveLength(0);
  expect(eligible({...bank[0],contenu:{...bank[0].contenu,audio:{}}})).toBe(false);
  expect(eligible({...bank[0],validation_status:"draft"})).toBe(false);
 });
 it("objectif obligatoire et modification après validation",async()=>{
  const el=document.createElement("div"),root=createRoot(el);
  const button=(s:string)=>Array.from(el.querySelectorAll("button")).find(x=>x.textContent===s);
  const options=[{skill:"EE",id:"a",nom:"Message bref"},{skill:"EE",id:"b",nom:"Lettre brève"},{skill:"CO",id:"c",nom:"Transports"}];
  await act(async()=>root.render(<QueryClientProvider client={new QueryClient()}><Selection teacher="t" learner="b" session="s" group="g" name="Test" plan={b} bank={bank} done={[]} points={options} errors={["À quelle heure ?"]} exclude={[]}/></QueryClientProvider>));
  const select=el.querySelector("select")!;
  expect(select.options.length).toBe(3);
  const change=async(value:string)=>act(async()=>{select.value=value;select.dispatchEvent(new Event("change",{bubbles:true}))});
  await change("");
  expect(button("Valider ma sélection")!.disabled).toBe(true);
  await change("a");
  await reviewSelection(el);
  await act(async()=>button("Valider ma sélection")!.click());
  expect(button("Attribuer")).toBeDefined();
  await change("b");
  expect(button("Attribuer")).toBeUndefined();
  expect(rpc).not.toHaveBeenCalled();
  await act(async()=>root.unmount());
 });
 it("validation locale réversible, attribution manuelle simulée, même identifiant après incident",async()=>{
  const el=document.createElement("div"),root=createRoot(el);
  const button=(s:string)=>Array.from(el.querySelectorAll("button")).find(x=>x.textContent===s);
  await act(async()=>root.render(<QueryClientProvider client={new QueryClient()}><Selection points={points} teacher="t" learner="a" session="s" group="g" name="Test" plan={a} bank={bank} done={[]} errors={[]} exclude={[]}/></QueryClientProvider>));
  expect(button("Attribuer")).toBeUndefined();
  await reviewSelection(el);
  await act(async()=>button("Valider ma sélection")!.click());
  expect(button("Attribuer")).toBeDefined();
  await act(async()=>button("10")!.click());
  expect(button("Attribuer")).toBeUndefined();
  await reviewSelection(el);
  await act(async()=>button("Valider ma sélection")!.click());
  expect(rpc).not.toHaveBeenCalled();
  rpc.mockResolvedValueOnce({error:true}).mockImplementationOnce((_,p)=>({data:{request_id:p.p_request_id,homework_count:2,exercise_count:2}}));
  await act(async()=>button("Attribuer")!.click());
  await act(async()=>button("Réessayer le même envoi")!.click());
  expect(rpc.mock.calls[0]).toEqual(rpc.mock.calls[1]);
  expect(el.textContent).toContain("attribué(s)");
  await act(async()=>root.unmount());
 });
});
