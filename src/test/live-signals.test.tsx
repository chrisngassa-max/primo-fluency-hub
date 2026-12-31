import {describe,it,expect,vi} from "vitest";
import {act} from "react";
import {createRoot} from "react-dom/client";
import {observe,rehearsal,signals,type Attempt} from "@/lib/liveSignals";
import type {LiveEvent} from "@/hooks/useLiveSession";
import {Playback} from "@/components/formateur/LiveSignals";
vi.mock("@/integrations/supabase/client",()=>({supabase:{}}));
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
const now=1800000000000;
const job={id:"j",eleve_id:"a",exercice_id:"x",statut:"en_cours"};
const q={question:"À quelle heure ?",options:["10h","Midi"],bonne_reponse:"10h"};
const ex={id:"x",titre:"essai",items:[q,q]};
const change=(v:string):Attempt=>({source_app:"primo-live:j",learner_id:"a",exercise_id:"x",status:"in_progress",item_results:{items:[{idx:0,reponse:v},{idx:1}]}});
const event:LiveEvent={session_id:"s",eleve_id:"a",id:"e",event_type:"exercice_demarre",created_at:new Date(now).toISOString(),payload:{exercice_id:"x"},type_erreur_id:null,priorite_score:null};
describe("Suivi sans écriture",()=>{
 it("détecte le blocage avant la première réponse et suspend si le flux est ancien",()=>{
 const a=observe([], [job],[],[ex],[event],now+90000);
 expect(signals(a,[],now+90000,90)[0].kind).toBe("slow");
 expect(signals(a,[],now+110000,90)).toEqual([]);
 });
 it("efface une réponse provisoire rectifiée, ignore copies anciennes et remises",()=>{
 const a=observe([], [job],[change("Midi")],[ex],[],now);
 expect(signals(a,[],now,90)).toEqual([]);
 const b=observe([], [job],[change("Midi")],[ex],[event],now);
 expect(signals(b,[],now,90)[0].kind).toBe("wrong");
 expect(signals(observe(b,[job],[change("10h")],[ex],[event],now+3000),[],now+3000,90)).toEqual([]);
 expect(observe(b,[job],[{...change("Midi"),status:"completed"}],[ex],[event],now)).toEqual([]);
 });
 it("écarte un corrigé incohérent et les réponses d’un autre élève",()=>{
 const bad={...ex,items:[{...q,bonne_reponse:"aucune"},q]};
 expect(signals(observe([], [job],[change("Midi")],[bad],[event],now),[],now,90)).toEqual([]);
 expect(signals(observe([], [job],[{...change("Midi"),learner_id:"b"}],[ex],[event],now),[],now,90)).toEqual([]);
 });
 it("ne confond pas répétition, relecture du même choix et erreur hors délai",()=>{
 const err={...event,event_type:"reponse_incorrecte" as const,type_erreur_id:"GRAM_ACCORD",payload:{exercice_id:"x",item_idx:1}};
 expect(signals([],[err,err,err],now,90)[0].kind).toBe("corrected");
 expect(signals([],[err],now+600000,90)).toEqual([]);
 expect(signals([],[{...err,event_type:"erreur_repetee"}],now,90)[0].kind).toBe("repeat");
 });
 it.each([60,90,120,180])("rejoue deux élèves à %i secondes",limit=>{
 const kinds=(t:number)=>rehearsal(t,limit).alerts.map(e=>e.kind);
 expect(kinds(0)).toEqual([]);
 expect(kinds(30)).toEqual(["wrong"]);
 expect(kinds(limit)).not.toContain("slow");
 expect(kinds(limit+10)).toContain("slow");
 expect(kinds(limit+50)).toEqual(["repeat","slow"]);
 expect(rehearsal(limit+90,limit).students[0].status).toBe("Travaille sur Q3");
 expect(kinds(limit+110)).toEqual(["repeat"]);
 });
 it("anime les réponses, accepte la pause et le retour sans accès Supabase",async()=>{
 vi.useFakeTimers();
 const el=document.createElement("div"),root=createRoot(el);
 try{
 await act(async()=>root.render(<Playback limit={90}/>));
 const click=async(label:string)=>act(async()=>Array.from(el.querySelectorAll("button")).find(x=>x.textContent===label)!.click());
 for(let i=0;i<3;i++)await act(async()=>vi.advanceTimersByTimeAsync(1000));
 expect(el.textContent).toContain("Mauvaise réponse provisoire");
 await click("Pause");const before=el.textContent;
 await act(async()=>vi.advanceTimersByTimeAsync(5000));
 expect(el.textContent).toBe(before);
 await click("Répétition");expect(el.textContent).toContain("Erreur répétée");
 await click("Début");expect(el.textContent).not.toContain("Erreur répétée");
 }finally{await act(async()=>root.unmount());vi.useRealTimers()}
 });
});