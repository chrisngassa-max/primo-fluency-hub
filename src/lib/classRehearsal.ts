import type {LiveEvent} from "@/hooks/useLiveSession";
import {signals,type Observation} from "./liveSignals";
import {latestCall,type Entry} from "./classMonitor";

export const visit:[number,string,string][]=[
 [0,"","Lina choisit un lieu au lieu d’une cause. Le compagnon donne un indice."],
 [0,"Lina","Lina demande la consigne en espagnol."],
 [0,"Lina","Lina réussit avec l’aide. Son score initial ne change pas."],
 [1,"","Noa répète la même erreur et demande le formateur."],
 [3,"Noa","Trois confusions entre lieu et heure. Lis la correction de Noa."],
 [3,"Noa","Karim appelle. Son problème audio apparaît pendant la lecture."],
 [2,"","Le bilan reprend la difficulté de Noa et les priorités d’Eva et Jade."],
 [3,"","À toi de prendre le relais. Sélectionne un prénom."]
];
const profiles:[string,string,string,string,string][]=[
 ["Lina","A2","Annonce du bus","Pourquoi le bus est-il retardé ?","Devant la gare."],
 ["Sami","A2","À la gare","D’où part le bus ?","Devant la gare."],
 ["Inès","B1","Au guichet","Que doit présenter la cliente ?","Son billet."],
 ["Adam","A1","Horaires","Quand ouvre la mairie ?","À huit heures."],
 ["Mei","B2","Changement de vol","Pourquoi le vol est-il annulé ?","Brouillard."],
 ["Karim","A2","À l’aéroport","Quelle porte est annoncée ?",""],
 ["Noa","B1","Horaires","À quelle heure commence le cours ?","En salle deux."],
 ["Malik","B1","Le rendez-vous","À quelle heure ouvre le bureau ?","Au premier étage."],
 ["Sara","A1","Le départ","Quel jour part le train ?","Mardi."],
 ["Ilan","B2","Correspondance","Quel train faut-il prendre ?","Le direct."],
 ["Eva","B1","Itinéraire","Où faut-il changer ?","À la gare."],
 ["Jade","A2","Les annonces","Où attend le taxi ?","À la sortie."]
];
export function classDemo(step:number,mode=-1):Entry[]{
 const now=1800000000000+step*30000;
 const events:LiveEvent[]=[];
 function emit(who:string,event_type:LiveEvent["event_type"],idx=0){
  events.push({id:who+event_type+idx,session_id:"demo",eleve_id:who,event_type,created_at:new Date(1800000000000+90000-2+idx).toISOString(),
  type_erreur_id:event_type==="reponse_incorrecte"?"CONSIGNE_NC":null,priorite_score:null,payload:{exercice_id:"horaires",item_idx:idx}});
 }
 if(step>=3){for(let j=0;j<3;j++)emit("Noa","reponse_incorrecte",j);emit("Noa","aide_demandee")}
 if(step>=5)emit("Karim","aide_demandee");
 const rows:Observation[]=[{learner:"Lina",title:"Annonce du bus",key:"bus",values:[step>=2?"Des travaux.":"Devant la gare."],
 questions:[{question:profiles[0][3],options:["Des travaux.","Devant la gare."],bonne_reponse:"Des travaux."}],changed:now-5000,opened:now-6000,seen:now}];
 if(step>=3)rows.push({learner:"Karim",title:"À l’aéroport",key:"vol",values:[""],questions:[],changed:now-90000,opened:now-90000,seen:now});
 const flags=signals(rows,events,now,90);
 return profiles.map(([name,level,subject,q,a],i)=>{
 const activity=mode>=0?mode:i===6&&step>=6?2:i<6?0:i<10?1:2;
 const total=activity===0?5:4;
 const done=i===5?0:i===6?(step>=3?3:1):i===0?2:Math.min(total,[2,3,2,1,3,0,1,4,1,2,4,4][i]+Math.floor(step/2));
 const errors=i===6?done:i===0||i===7||activity===2&&i>9?1:0;
 const r:Entry={id:name,name,level,subject,activity,total,done,score:done?(done-errors)+"/"+done:"—",
 aid:"Sans aide",status:"Autonome",tone:"normal",messages:[q,a?"Élève · "+a:"Réponse en attente"]};
 const mine=flags.filter(x=>x.learner===name);
 if(i===0){
 r.messages.unshift("Q1 · D’où part le bus ? — Devant la gare. ✓");
 r.messages.push("Compagnon · « Pourquoi » demande une cause. Écoute ce qui suit « à cause de ».");
 if(step>=1)r.messages.push("Lina · Je ne comprends pas. En espagnol ?","Consigne · Busca la causa del retraso, no el lugar. Escucha otra vez.");
 if(step>=2)r.messages.push("Lina · Des travaux.","Compagnon · Oui, les travaux expliquent le retard.");
 r.aid=step===0?"Indice donné":step===1?"Consigne · ES":"Nouvel essai réussi";
 r.status=mine.some(x=>x.kind==="wrong")?"Choix à revoir":"Réussi avec IA";r.tone=step>=2?"info":"warn";
 }
 if(i===5){
 r.aid=step>=5?"Vérification audio":"—";r.status=mine.some(x=>x.kind==="slow")?"Blocage possible":"Écoute en cours";
 r.tone=step>=3?"warn":"info";
 if(step>=3)r.messages.push("90 s sans réponse après la fin de l’écoute. Vérifier la connexion.");
 if(step>=5)r.messages.push("Compagnon · Entends-tu le son ? Vérifie ton casque.","Karim · Toujours rien. Je demande de l’aide.");
 }
 if(i===6){
 r.aid="Indice donné";r.status="Aide en cours";r.tone="warn";
 r.messages.push("Compagnon · « En salle deux » indique un lieu. Cherche un horaire.");
 if(mine.some(x=>x.kind==="repeat")){
 r.aid=activity===2?"Lieu ou heure":"Exemple et correction";
 r.messages.push("Compagnon · Dans « à huit heures au café », l’heure est huit heures, le lieu est le café.","Noa · Au premier étage. / Dans le hall.","Correction · Le cours commence à neuf heures. Tu as donné un lieu à trois questions sur l’heure.","Noa · Je voudrais revoir ça avec le formateur.");
 if(activity===2)r.messages.push("À revoir · distinguer lieu et heure.");
 }}
 if(i===7){r.aid="Correction lue";r.status="Réussi avec IA";r.tone="info";
 r.messages.push("Compagnon · Tu as trouvé l’étage. Écoute le mot qui indique une heure.","Malik · À midi.","Compagnon · Exact. Midi indique une heure.")}
 if(i>=10&&activity===2){r.status="Bilan remis";r.aid=i===10?"Itinéraire":"Écoute rapide";r.messages.push("Compagnon · À revoir la prochaine fois : "+r.aid.toLowerCase()+".")}
 const call=latestCall(events.filter(e=>e.eleve_id===name));
 if(call){r.request={id:call.id,reason:i===5?"Son inaudible":mine.some(x=>x.kind==="repeat")?"Lieu / heure × 3":"Appel direct",priority:0};r.tone="help";r.status="Appel direct"}
 return r;
 });
}
