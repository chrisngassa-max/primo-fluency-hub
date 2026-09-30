// Browser-only local fixture. Vite's test alias prevents importing the real client.
import {emptyHelpBody,type HelpPack} from '../functions/_shared/assistant-help/contract';
const body=emptyHelpBody(['q1'],{max_listens:2});
body.student_objective='Repérer une information.';body.simplified_instruction='Compare les propositions.';
body.items[0].hints.forEach((h,i)=>h.text=['Repère le passage utile.','Compare les informations.','Vérifie ton choix.'][i]);
body.items[0].common_errors=['Ne confonds pas les personnes.'];body.items[0].explanation='Explication de la fixture locale.';
let pack={id:'local-pack',exercise_id:'local-exercise',revision:1,status:'draft',body,stale:false} as HelpPack;
export const helpApi={
 read:async()=>({packs:[structuredClone(pack)],audio_rules:{max_listens:2},items:[{item_id:'q1'}]}),
 save:async(_id:string,b:typeof body)=>{pack={...pack,body:structuredClone(b),status:'draft'};return structuredClone(pack);},
 validate:async()=>{pack={...pack,status:'validated'};return structuredClone(pack);},
 archive:async()=>{pack={...pack,status:'archived'};return structuredClone(pack);},
};
