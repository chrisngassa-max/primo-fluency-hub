/** Browser validation is advisory; the RPC independently validates the same body. */
export const HELP_CONTRACT = 'assistant-help-v1' as const;
export const NO_HELP = 'Cette aide pédagogique n’a pas encore été validée par votre professeur.';
export type HelpAction = 'hint'|'instruction'|'objective'|'common_errors'|'explanation';
export interface HelpBody {
 student_objective:string; simplified_instruction:string; audio_rules:{max_listens:number|null};
 items:Array<{item_id:string; hints:Array<{level:number;text:string}>; common_errors:string[]; explanation:string; forbidden_reveals:string[]}>;
}
export interface HelpPack {
 id:string; exercise_id:string; revision:number; contract_version:typeof HELP_CONTRACT;
 status:'draft'|'validated'|'archived'; body:HelpBody; exercise_content_version:string;
 source_id:string|null; facts_hash:string|null; created_by:string; validated_by:string|null;
 created_at:string; updated_at:string; validated_at:string|null; archived_at:string|null; stale?:boolean;
}
export interface HelpIssue {path:string; code:'invalid_help_body'|'help_leak'; message:string}
const obj=(v:unknown):Record<string,unknown>=>v && typeof v==='object' && !Array.isArray(v)?v as Record<string,unknown>:{};
const norm=(t:string)=>t.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const tokens=(t:string)=>norm(t).split(/[^a-z0-9]+/);
export function exerciseItems(exercise:unknown):Record<string,unknown>[] {
 const e=obj(exercise), content=obj(e.contenu);
 return Array.isArray(content.items)&&content.items.length ? content.items.map((x,i)=>({...obj(x),id:obj(x).id||`item-${i+1}`}))
 :[{id:'exercise',instruction:e.consigne,justification:content.correction}];
}
export function emptyHelpBody(ids:string[],audio:HelpBody['audio_rules']):HelpBody {
 return {student_objective:'',simplified_instruction:'',audio_rules:audio,items:ids.map(item_id=>({item_id,
  hints:[1,2,3].map(level=>({level,text:''})),common_errors:[''],explanation:'',forbidden_reveals:[]}))};
}
export function validateHelpBody(value:unknown,exercise:unknown):HelpIssue[] {
 const issues:HelpIssue[]=[]; const b=obj(value), targets=exerciseItems(exercise);
 const invalid=(path:string)=>issues.push({path,code:'invalid_help_body',message:'Complétez ce champ et respectez le format attendu.'});
 const exact=(v:unknown,keys:string[],path:string)=>{
  if(JSON.stringify(Object.keys(obj(v)).sort())!==JSON.stringify([...keys].sort())) invalid(path);
 };
 const text=(v:unknown,max:number,path:string)=>{if(typeof v!=='string'||!v.trim()||v.length>max)invalid(path);};
 const leak=(v:unknown,target:Record<string,unknown>,forbidden:unknown,path:string)=>{
  if(typeof v!=='string')return;
  const n=norm(v), answer=target.bonne_reponse??target.answer;
  const choices=Array.isArray(target.choices)?target.choices.map(obj):Array.isArray(target.options)?target.options.map((o,i)=>{
   const text=typeof o==='string'?o:String(obj(o).text??obj(o).label??'');
   return {text,is_correct:answer==null||text===String(answer)||String(i)===String(answer)||String(i+1)===String(answer)};
  }):[];
  const wrong=norm(choices.filter(c=>c.is_correct!==true).map(c=>c.text).join(' '));
  const instruction=norm(String(target.instruction||'')); const justification=norm(String(target.justification||''));
  const discriminants=choices.filter(c=>c.is_correct===true).flatMap(c=>tokens(String(c.text||'')))
   .filter(t=>t.length>=2&&!wrong.includes(t)&&!instruction.includes(t)&&!['de','la','le','un','une','en','au','aux','du','des','les','et','ou','il','ne','se','ce','sa','son','ses','qui','que','est','par','sur','avec','dans','pour','plus','moins','cette','elle','vous','nous','sont','etre','faire'].includes(t));
  const bad=/(bonne reponse|reponse correcte|la reponse est|elimin|ecart|option\s+[a-d1-9]|reponse\s+[a-d1-9](?:\W|$)|choisis\s+la|coche\s+la)/.test(n)
   ||(justification&&(n.includes(justification)||(n.length>20&&justification.includes(n))))
   ||(Array.isArray(forbidden)&&forbidden.some(f=>typeof f==='string'&&f.length>0&&n.includes(norm(f))))
   ||discriminants.some(t=>tokens(n).includes(t))
   ||choices.some(c=>c.is_correct===true&&typeof c.text==='string'&&c.text.length>0&&n.includes(norm(c.text)))
   ||[target.bonne_reponse,target.answer].some(a=>a!=null&&String(a).length>0&&n.includes(norm(String(a))));
  if(bad)issues.push({path,code:'help_leak',message:'Ce texte risque de révéler la réponse, une option ou la justification. Reformulez sans ce détail.'});
 };
 exact(value,['student_objective','simplified_instruction','audio_rules','items'],'body');
 text(b.student_objective,500,'student_objective');text(b.simplified_instruction,1000,'simplified_instruction');
 exact(b.audio_rules,['max_listens'],'audio_rules');
 const max=obj(b.audio_rules).max_listens;
 if(max!==null&&(!Number.isInteger(max)||Number(max)<1))invalid('audio_rules');
 if(!Array.isArray(b.items)||b.items.length!==targets.length||b.items.length<1||b.items.length>100){invalid('items');return issues;}
 b.items.forEach((value,index)=>{
  const i=obj(value),path=`items.${index}`,target=targets[index]??{};
  exact(i,['item_id','hints','common_errors','explanation','forbidden_reveals'],path);
  text(i.item_id,200,`${path}.item_id`);if(i.item_id!==target.id)invalid(`${path}.item_id`);
  text(i.explanation,2000,`${path}.explanation`);
  if(!Array.isArray(i.forbidden_reveals)||i.forbidden_reveals.length>50)invalid(`${path}.forbidden_reveals`);
  else i.forbidden_reveals.forEach(v=>text(v,200,`${path}.forbidden_reveals`));
  if(!Array.isArray(i.hints)||i.hints.length!==3)invalid(`${path}.hints`);
  else i.hints.forEach((v,j)=>{const h=obj(v);exact(h,['level','text'],`${path}.hints.${j}`);
   if(h.level!==j+1)invalid(`${path}.hints.${j}`);text(h.text,220,`${path}.hints.${j}`);leak(h.text,target,i.forbidden_reveals,`${path}.hints.${j}`);});
  if(!Array.isArray(i.common_errors)||!i.common_errors.length||i.common_errors.length>10)invalid(`${path}.common_errors`);
  else i.common_errors.forEach(v=>{text(v,300,`${path}.common_errors`);leak(v,target,i.forbidden_reveals,`${path}.common_errors`);});
  leak(b.student_objective,target,i.forbidden_reveals,'student_objective');leak(b.simplified_instruction,target,i.forbidden_reveals,'simplified_instruction');
 });
 return issues;
}
