import {describe,it,expect,vi} from "vitest";
import {act} from "react";
import {createRoot} from "react-dom/client";
import {classDemo} from "@/lib/classRehearsal";
import {liveEntries,requests} from "@/lib/classMonitor";
import type {LiveEvent} from "@/hooks/useLiveSession";
import {ClassMonitorView} from "@/components/formateur/ClassMonitorView";
Object.assign(globalThis,{IS_REACT_ACT_ENVIRONMENT:true});
describe("Classe de douze",()=>{
 it.each([-1,0,1,2])("ne double jamais le décompte, mode %i",mode=>{
 for(let s=0;s<8;s++){
 const rows=classDemo(s,mode);
 expect(new Set(rows.map(r=>r.id)).size).toBe(12);
 if(mode>=0)expect(rows.every(r=>r.activity===mode)).toBe(true);
 expect(requests(rows,{})).toHaveLength(s<3?0:s<5?1:2);
 }
 });
 it("temporise pendant l’écoute et garde la réussite autonome",()=>{
 expect(classDemo(0)[0].status).toBe("Choix à revoir");
 expect(classDemo(0)[0].messages.join(" ")).not.toContain("Busca");
 expect(classDemo(1)[0].messages.join(" ")).toContain("Busca");
 expect(classDemo(2)[0].score).toBe("1/2");
 expect(classDemo(2)[0].status).toBe("Réussi avec IA");
 expect(classDemo(2)[5].score).toBe("—");
 expect(classDemo(3)[5].status).toBe("Blocage possible");
 expect(classDemo(3)[6].request?.reason).toContain("× 3");
 expect(classDemo(6)[6].activity).toBe(2);
 });
 it("écarte les accusés de réception et sépare les interventions",()=>{
 const event:LiveEvent={session_id:"s",eleve_id:"a",created_at:new Date().toISOString(),event_type:"aide_demandee",id:"ack",payload:{intervention_acknowled:true},priorite_score:null,type_erreur_id:null};
 const feed={states:new Map(),library:[{id:"iv",titre:"Indice",contenu_texte:"Regarde la date"}]};
 const output=liveEntries(["a","b"],id=>id,[event,{...event,id:"iv1",event_type:"intervention_recue",payload:{intervention_id:"iv",auto_dispatch:true}},{...event,id:"call",eleve_id:"b",payload:{}}],[],[],feed,[]);
 expect(requests(output,{}).map(x=>x.id)).toEqual(["b"]);
 expect(output[0].messages.join("")).toContain("Regarde la date");
 expect(output[1].messages).toEqual([]);
 const shared=(source:string,model:string)=>liveEntries(["a"],id=>id,[{...event,id:"q",payload:{companion_s01:true,source,model,question:"Pourquoi ?",explication:"Une cause."}}],[],[],feed,[])[0];
 expect(shared("faq","").aid).toBe("Compagnon · FAQ");
 expect(shared("ia","").aid).toBe("Compagnon · Sans IA");
 expect(shared("ia","test").messages.join(" ")).toContain("Une cause.");
 });
 it("affiche les huit étapes, conserve le volet et permet le relais",async()=>{
 vi.useFakeTimers();
 const el=document.createElement("div"),root=createRoot(el);
 Object.assign(HTMLDialogElement.prototype,{showModal(){this.open=true},close(){this.open=false}});
 const click=async(label:string)=>{const b=Array.from(document.querySelectorAll("button")).find(x=>x.textContent?.includes(label));expect(b).toBeTruthy();await act(async()=>b!.click())};
 try{
 await act(async()=>root.render(<ClassMonitorView/>));
 await click("Visite guidée");
 for(let i=1;i<=7;i++){await act(async()=>vi.advanceTimersByTime(7500));
 if(i===5){expect(document.querySelector("aside")?.textContent).toContain("Noa");expect(document.querySelector("nav")?.textContent).toContain("À aider 2")}}
 await click("Noa");await click("Je prends le relais");await click("Marquer comme résolu");
 expect(document.querySelectorAll("tbody tr")).toHaveLength(1);
 await click("Début");
 expect(document.querySelector("nav")?.textContent).toContain("À aider 0");
 }finally{await act(async()=>root.unmount());vi.useRealTimers()}
 });
});
