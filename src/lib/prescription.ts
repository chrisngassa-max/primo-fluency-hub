import {activity,resourceFor,type Resource} from "./fle160";
import {TCF_IRN_30H_THEMES} from "./parcoursTcfIrn30h";
import type {individualPlan} from "./individualPlan";

export type Plan = ReturnType<typeof individualPlan>;
type Skill = Plan["priorities"][number];
type Item = {question:string;options?:string[];bonne_reponse?:string;explication?:string;type_reponse?:string};
type Content = {items:Item[];texte?:string;script_audio?:string;audio?:unknown;metadata?:{source_stale?:boolean;needs_content_review?:boolean}};
export type Exercise = {titre:string;consigne:string;competence:Skill;format:string;niveau_vise:string;difficulte:number;contenu:Content;point_a_maitriser_id:string};
export type Bank = Exercise & {id:string;validation_status:string;theme?:string;points_a_maitriser?:{nom:string}};
export type Choice = {resource?:Resource;exercise:Exercise;source?:string;point:string};
type Scene = [RegExp,string,string,string[],string];
// Message, question explicite, réponse puis distracteurs, mission de production.
const scenes:Scene[] = [
 [/quotidien|routine|presenter|presentation/,"Je m’appelle Lina. Le matin, je travaille à la boulangerie. Je rentre à midi pour déjeuner avec mon fils.","Où travaille Lina ?",["À la boulangerie","À la pharmacie","À la mairie","À la bibliothèque"],"Présentez-vous à votre nouveau groupe et racontez une habitude du matin."],
 [/famille|parent|frere|soeur|cousin/,"Mon frère vient samedi avec ses enfants. Nous nous retrouvons au parc car les enfants aiment jouer dehors.","Où la famille se retrouve-t-elle ?",["Au parc","Au cinéma","À la piscine","Au café"],"Invitez un proche à une sortie en famille. Indiquez le jour et le lieu."],
 [/horaire|train|metro|trajet|deplacement|autobus|\bbus\b/,"Le bus de huit heures est supprimé à cause des travaux. Le prochain départ est à neuf heures, devant la gare.","À quelle heure part le prochain bus ?",["À neuf heures","À sept heures","À huit heures","À dix heures"],"Prévenez votre collègue que votre bus est supprimé. Donnez votre nouvelle heure d’arrivée."],
 [/travail|consigne|bureau|emploi/,"Le bureau est fermé pour travaux. Déposez les documents à l’accueil avant midi. Gardez une copie.","Où faut-il déposer les documents ?",["À l’accueil","Au bureau","À la poste","Au magasin"],"Expliquez à un collègue où déposer un dossier et avant quelle heure."],
 [/logement|appartement|immeuble|loyer/,"L’ascenseur est en panne. Le technicien arrive mardi matin pour le réparer. Merci de libérer le couloir.","Quand le technicien vient-il ?",["Mardi matin","Lundi soir","Mardi soir","Mercredi matin"],"Signalez une panne dans votre logement au propriétaire et proposez un horaire de visite."],
 [/sante|medecin|rendez.vous|cabinet/,"Le médecin est absent lundi. Votre consultation aura lieu jeudi à dix heures. Merci de confirmer par téléphone.","Quel jour avez-vous rendez-vous ?",["Jeudi","Lundi","Mardi","Vendredi"],"Demandez au secrétariat médical de déplacer votre rendez-vous et proposez un autre jour."],
 [/achat|magasin|commande|boutique/,"Votre colis est arrivé au magasin. Pour le retirer, montrez une pièce d’identité car le colis est à votre nom.","Que faut-il montrer ?",["Une pièce d’identité","Un billet de train","Une facture","Une carte bancaire"],"Contactez le magasin pour échanger une veste. Précisez la taille et la couleur souhaitées."],
 [/demarche|mairie|formulaire|inscription/,"Pour inscrire votre enfant, apportez le formulaire à la mairie. Le guichet ferme à midi pour une réunion.","Où faut-il apporter le formulaire ?",["À la mairie","À l’école","À la gare","À la banque"],"Demandez à la mairie comment vous inscrire à un atelier et quels documents apporter."],
 [/experience|avis|opinion/,"Hier, j’ai essayé un cours de danse. J’ai aimé la musique mais le rythme était trop rapide pour moi.","Quelle activité la personne a-t-elle essayée ?",["La danse","La natation","Le théâtre","La peinture"],"Racontez à une amie une activité récente et dites ce que vous avez aimé."],
 [/loisir|projet|vacances|sport/,"Dimanche, la sortie à vélo est annulée car il va pleuvoir. Le club propose une visite au musée à la place.","Quelle activité remplace la sortie à vélo ?",["Une visite au musée","Une promenade","Une séance de cinéma","Un match de tennis"],"Proposez à un ami une activité pour dimanche et une solution en cas de pluie."]
];
export const themes=TCF_IRN_30H_THEMES;
const norm=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
export const titleKey=(s:string)=>norm(s.replace(/^S\d+ · /,""));
const text=(s:unknown):s is string=>typeof s==="string"&&!!s.trim();
export function eligible(x:Bank){
 const c=x.contenu;
 if(!["approved_human","validated_auto"].includes(x.validation_status)||!x.point_a_maitriser_id||
 !text(x.titre)||!text(x.consigne)||c?.audio||c?.metadata?.source_stale||c?.metadata?.needs_content_review||
 !Array.isArray(c?.items)||!c.items.length||!c.items.every(i=>text(i?.question)))return false;
 if(x.competence==="EO"||x.competence==="EE")return x.format===(x.competence==="EO"?"production_orale":"production_ecrite")&&c.items.length===1&&!c.items[0].options?.length;
 return x.format==="qcm"&&(x.competence==="CO"?text(c.script_audio):text(c.texte)&&c.texte.trim().length>=20)&&
 c.items.every(i=>Array.isArray(i.options)&&i.options.length===4&&i.options.every(text)&&new Set(i.options.map(norm)).size===4&&i.options.includes(i.bonne_reponse!)&&text(i.explication));
}
export function adaptation(n:number,skill:Skill,level:string,point:string):Exercise{
 let [,message,question,answers,task]=scenes[n];
 if(skill==="CO"&&n===2){
  question="Pourquoi le premier bus ne part-il pas ?";
  answers=["Il y a des travaux.","Le bus est plein.","Il neige.","Le chauffeur est malade."];
 }
 const production=skill==="EE"||skill==="EO";
 const oral=skill==="EO";
 const extra=level==="A1"?"Utilisez deux phrases simples.":level==="A2"?"Ajoutez une raison et terminez par une question.":"Justifiez votre choix, envisagez une difficulté et proposez une solution.";
 const consigne=production?(oral?"Enregistrez un message vocal. ":"Écrivez un message court. ")+extra:
 (skill==="CO"?"Écoutez le message. ":"Lisez le message. ")+"Choisissez une seule réponse.";
 const offset=(n+(skill==="CO"?1:2))%4;
 const contenu:Content=production?{items:[{question:task,type_reponse:oral?"oral":"texte"}]}:{
 ...(skill==="CO"?{script_audio:message}:{texte:message}),
 items:[{question,options:[...answers.slice(offset),...answers.slice(0,offset)],bonne_reponse:answers[0],explication:"Indice dans le message · "+message}]};
 return {titre:skill+" · "+themes[n],consigne,competence:skill,format:production?(oral?"production_orale":"production_ecrite"):"qcm",niveau_vise:level,difficulte:level==="A1"?1:level==="A2"?2:3,contenu,point_a_maitriser_id:point};
}
export type Objective={id:string;nom:string;skill:string};
export function objectives(n:number,x:Exercise,points:Objective[]){
 const terms=new Set(norm([x.titre,x.contenu.texte,x.contenu.script_audio,...x.contenu.items.map(i=>i.question)].join(" ")).split(/[^a-z]+/).filter(w=>w.length>=5&&!["votre","groupe","message","cours","sujet","personne","comment","heure","quand"].includes(w)));
 const score=(p:Objective)=>{
  const label=norm(p.nom);
  return (scenes[n][0].test(label)?6:0)+label.split(/[^a-z]+/).filter(w=>terms.has(w)).length+
   (x.competence==="EE"&&/email/.test(label)?5:0)+(n===2&&/transport|retard|deplacement|heure/.test(label)?4:0);
 };
 const options=points.filter(p=>p.skill===x.competence).sort((a,b)=>score(b)-score(a)||a.nom.localeCompare(b.nom));
 return {options,initial:options.length&&score(options[0])>0?options[0].id:""};
}
export function prescribe(plan:Plan,bank:Bank[],done:string[],useCurriculum=false){
 const seen=new Set(done.map(titleKey));
 const valid=bank.filter(eligible).sort((a,b)=>a.validation_status.localeCompare(b.validation_status)||a.id.localeCompare(b.id));
 return themes.map((theme,n)=>{
  const choices:Choice[]=[];
  for(const skill of plan.priorities){
   const level=plan.distribution.find(x=>x.competence===skill)?.niveau;
   if(!level)continue;
   const pool=valid.filter(x=>x.competence===skill);
   const related=pool.filter(x=>scenes[n][0].test(norm(x.titre+" "+(x.theme??""))));
   const match=related.find(x=>x.niveau_vise===level&&!seen.has(titleKey(x.titre)));
   const resource=useCurriculum?resourceFor(n,level,skill):undefined;
   if(resource&&match?.validation_status!=="approved_human"){
    const exercise=activity(resource);
    if(!seen.has(titleKey(exercise.titre))){
     seen.add(titleKey(exercise.titre));
     choices.push({exercise,resource,point:skill});
     continue;
    }
   }
   const ref=match??related[0]??pool[0]??bank.find(x=>x.competence===skill&&x.point_a_maitriser_id&&["approved_human","validated_auto"].includes(x.validation_status));
   if(!ref)continue;
   let exercise:Exercise;
   if(match){
    const {titre,consigne,competence,format,niveau_vise,difficulte,contenu,point_a_maitriser_id}=match;
    exercise={titre,consigne,competence,format,niveau_vise,difficulte,contenu,point_a_maitriser_id};
   }else{
    if(!["A1","A2","B1"].includes(level)||(["CO","CE"].includes(skill)&&level!=="A1"))continue;
    exercise=adaptation(n,skill,level,ref.point_a_maitriser_id);
   }
   if(seen.has(titleKey(exercise.titre)))continue;
   seen.add(titleKey(exercise.titre));
   choices.push({exercise:{...exercise,titre:"S"+String(n+1).padStart(2,"0")+" · "+exercise.titre},source:match?.id,point:ref.points_a_maitriser?.nom??skill});
  }
  return {theme,choices};
 });
}
