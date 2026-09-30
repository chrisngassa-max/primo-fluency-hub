import {useEffect,useId,useRef,useState} from 'react';
import {Button} from '@/components/ui/button';
import {helpApi} from '@/lib/assistantHelp';
import {emptyHelpBody,validateHelpBody,type HelpBody,type HelpPack,type HelpIssue} from '../../../supabase/functions/_shared/assistant-help/contract';

const button='min-h-11 h-auto whitespace-normal focus-visible:ring-2 focus-visible:ring-ring';
const input='w-full min-w-0 rounded-md border bg-background p-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';
type Exercise={id?:string;contenu?:Record<string,unknown>|null;consigne?:string};

export default function AssistantHelpEditor({exercise}:{exercise:Exercise}) {
 const prefix=useId(),root=useRef<HTMLElement>(null);
 const [packs,setPacks]=useState<HelpPack[]>([]),[pack,setPack]=useState<HelpPack|null>(null);
 const [body,setBody]=useState<HelpBody|null>(null),[busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
 const [issues,setIssues]=useState<HelpIssue[]>([]),[message,setMessage]=useState(''),[dirty,setDirty]=useState(false);
 const [confirmArchive,setConfirmArchive]=useState(false),[preview,setPreview]=useState(false);
 const [editingRevision,setEditingRevision]=useState(false);
 const [currentItems,setCurrentItems]=useState<string[]>([]),[currentAudio,setCurrentAudio]=useState<HelpBody['audio_rules']>({max_listens:null});
 const epoch=useRef(0);
 useEffect(()=>{
  const current=++epoch.current;setLoading(true);setBusy(false);setBody(null);setPack(null);setIssues([]);setPreview(false);setMessage('');setDirty(false);setConfirmArchive(false);setEditingRevision(false);
  if(!exercise.id){setLoading(false);return;}
  helpApi.read(exercise.id).then(r=>{
   if(current!==epoch.current)return;
   setPacks(r.packs);setPack(r.packs[0]??null);
   setCurrentItems(r.items.map(i=>i.item_id));setCurrentAudio(r.audio_rules);
   setBody(r.packs[0]?.body??emptyHelpBody(r.items.map(i=>i.item_id),r.audio_rules));
  }).catch(()=>{if(current===epoch.current)setMessage('La fiche est indisponible. Vérifiez que le service d’aide est disponible.');})
   .finally(()=>{if(current===epoch.current)setLoading(false);});
  return ()=>{epoch.current++;};
 },[exercise.id]);
 const locked=!editingRevision&&(pack?.status==='validated'||pack?.status==='archived');
 const select=(p:HelpPack)=>{setPack(p);setBody(p.body);setIssues([]);setDirty(false);setConfirmArchive(false);setEditingRevision(false);};
 const update=(change:(b:HelpBody)=>void)=>{if(!body)return;const next=structuredClone(body);change(next);setBody(next);setDirty(true);setIssues([]);setMessage('');};
 async function action(kind:'save'|'validate'|'archive'|'revision') {
  if(!body||!exercise.id||busy)return;
  if(kind==='revision'){
   const next=emptyHelpBody(currentItems,currentAudio);next.student_objective=body.student_objective;next.simplified_instruction=body.simplified_instruction;
   next.items=next.items.map(i=>structuredClone(body.items.find(old=>old.item_id===i.item_id)??i));
   setBody(next);setEditingRevision(true);setDirty(true);setIssues([]);setMessage('Nouvelle révision à compléter et enregistrer. La fiche validée reste intacte.');return;
  }
  const toSave=kind==='save'?{...body,audio_rules:currentAudio}:body;
  if(kind==='save'||kind==='validate'){
   const found=validateHelpBody(toSave,exercise);setIssues(found);
   if(found.length){setMessage('Corrigez les champs signalés.');
    // Focus after React has associated the message with its field.
    setTimeout(()=>root.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),0);return;}
  }
  const current=epoch.current;setBusy(true);setMessage('');
  try {
   const saved=kind==='validate'&&pack?await helpApi.validate(exercise.id,pack.id)
    :kind==='archive'&&pack?await helpApi.archive(exercise.id,pack.id)
    :await helpApi.save(exercise.id,toSave,pack?.id??null);
   if(current!==epoch.current)return;
   setPack(saved);setBody(saved.body);setDirty(false);setConfirmArchive(false);setEditingRevision(false);
   setPacks(prev=>[saved,...prev.filter(p=>p.id!==saved.id).map(p=>kind==='validate'&&p.status==='validated'?{...p,status:'archived' as const}:p)]);
   setMessage(kind==='validate'?'Révision validée.':kind==='archive'?'Fiche archivée.':'Brouillon enregistré. La validation reste une action séparée.');
  } catch(err){
   if(current!==epoch.current)return;
   const error=err as Error&{field?:string};
   if(['invalid_help_body','help_leak'].includes(error.message))setIssues([{path:error.field||'body',code:error.message as HelpIssue['code'],message:'Ce champ est refusé par le contrôle serveur. Vérifiez le format et les risques de révélation.'}]);
   setMessage(error.message==='help_stale'?'L’exercice a changé. Enregistrez une nouvelle révision avant validation.':'Opération refusée. Vérifiez les champs, vos droits et la version de l’exercice.');
  } finally {if(current===epoch.current)setBusy(false);}
 }
 const field=(path:string,label:string,value:string,onChange:(v:string)=>void,max:number)=>{
  const id=`${prefix}-${path}`,error=issues.find(i=>i.path===path||path.startsWith(i.path+'.'));
  return <div className="min-w-0 space-y-1" key={path}><label className="block text-sm font-medium" htmlFor={id}>{label}</label>
   <textarea id={id} className={input} rows={2} maxLength={max} value={value} disabled={busy||locked}
    aria-invalid={!!error} aria-describedby={error?`${id}-error`:undefined} onChange={e=>onChange(e.target.value)}/>
   {error&&<p id={`${id}-error`} className="text-sm text-destructive">{error.message}</p>}</div>;
 };
 return <section ref={root} aria-label="Aide de l’assistant" aria-busy={loading||busy} className="min-w-0 space-y-4 rounded-lg border p-4 break-words">
  <h3 className="font-semibold">Aide de l’assistant</h3>
  {loading?<p role="status">Chargement de la fiche…</p>:<>
   <p>Statut : {editingRevision?'brouillon non enregistré':pack?.stale?'obsolète':pack?({draft:'brouillon',validated:'validée',archived:'archivée'}[pack.status]):'aucune fiche'}</p>
   <p className="text-sm text-muted-foreground">La fiche concerne le contenu enregistré de l’exercice. Ne donnez ni la réponse, ni une option à éliminer, ni la justification dans une aide avant remise.</p>
   {packs.length>1&&<div><label htmlFor={`${prefix}-revision`}>Révision à relire</label><select className={input} id={`${prefix}-revision`} value={pack?.id} disabled={busy||dirty}
    onChange={e=>{const selected=packs.find(p=>p.id===e.target.value);if(selected)select(selected);}}>{packs.map(p=><option key={p.id} value={p.id}>Révision {p.revision} — {p.status}</option>)}</select></div>}
   {body&&<>
    {field('student_objective','Objectif élève',body.student_objective,v=>update(b=>{b.student_objective=v;}),500)}
    {field('simplified_instruction','Consigne simplifiée',body.simplified_instruction,v=>update(b=>{b.simplified_instruction=v;}),1000)}
    <p className="text-sm">Règles audio : {currentAudio.max_listens===null?'aucune écoute supplémentaire accordée par l’assistant':`${currentAudio.max_listens} écoutes au maximum selon le lecteur`}. Aucun replay supplémentaire en évaluation.</p>
    {body.items.map((item,i)=><fieldset key={item.item_id} className="min-w-0 space-y-3 rounded border p-3"><legend className="px-1 font-medium">Question {i+1} — {item.item_id}</legend>
     {item.hints.map((h,j)=>field(`items.${i}.hints.${j}`,`Indice ${j+1} — ${item.item_id}`,h.text,v=>update(b=>{b.items[i].hints[j].text=v;}),220))}
     {field(`items.${i}.common_errors`,`Erreurs fréquentes — ${item.item_id}`,item.common_errors.join('\n'),v=>update(b=>{b.items[i].common_errors=v.split('\n');}),3000)}
     {field(`items.${i}.explanation`,`Explication après remise — ${item.item_id}`,item.explanation,v=>update(b=>{b.items[i].explanation=v;}),2000)}
     {field(`items.${i}.forbidden_reveals`,`Éléments interdits à révéler — ${item.item_id}`,item.forbidden_reveals.join('\n'),v=>update(b=>{b.items[i].forbidden_reveals=v?v.split('\n'):[];}),10000)}
    </fieldset>)}
    <div className="flex flex-wrap gap-2">
     {!locked&&<Button type="button" className={button} disabled={busy} onClick={()=>void action('save')}>{busy?'Opération en cours…':'Enregistrer le brouillon'}</Button>}
     {pack?.status==='draft'&&<Button type="button" className={button} disabled={busy||dirty||pack.stale} onClick={()=>void action('validate')}>Valider cette révision</Button>}
     {locked&&<Button type="button" className={button} disabled={busy} onClick={()=>void action('revision')}>Créer une nouvelle révision</Button>}
     <Button type="button" className={button} variant="outline" disabled={busy} onClick={()=>setPreview(v=>!v)}>Prévisualiser l’expérience élève</Button>
     {pack&&!editingRevision&&pack.status!=='archived'&&<Button type="button" className={button} variant="outline" disabled={busy} onClick={()=>setConfirmArchive(true)}>Archiver</Button>}
    </div>
    {dirty&&<p className="text-sm">Modifications non enregistrées. Enregistrez avant de valider ou de changer de révision.</p>}
    {confirmArchive&&<div role="group" aria-label="Confirmer l’archivage" className="space-y-2"><p>Cette fiche ne sera plus proposée aux élèves. Confirmer l’archivage ?</p><div className="flex flex-wrap gap-2">
     <Button type="button" className={button} disabled={busy} onClick={()=>void action('archive')}>Confirmer l’archivage</Button>
     <Button type="button" className={button} variant="outline" onClick={()=>setConfirmArchive(false)}>Annuler</Button></div></div>}
    {preview&&<HelpPreview key={`${pack?.id}-${JSON.stringify(body)}`} body={body}/>}
   </>}
  </>}
  <p role="status" aria-live="polite" className="text-sm">{message}</p>
 </section>;
}

function HelpPreview({body}:{body:HelpBody}) {
 const id=useId(),[mode,setMode]=useState('entrainement'),[index,setIndex]=useState(0),[levels,setLevels]=useState<Record<number,number>>({}),[submitted,setSubmitted]=useState(false),[released,setReleased]=useState(false);
 const level=levels[index]??0,item=body.items[index],max=mode==='evaluation'?0:mode==='devoir'?1:3;
 return <div className="min-w-0 space-y-3 rounded border p-3" aria-label="Prévisualisation élève">
  <p className="text-sm font-medium">Simulation locale de la fiche affichée — ne valide ni ne distribue cette fiche.</p>
  <label htmlFor={`${id}-mode`}>Mode du pilote</label><select id={`${id}-mode`} className={input} value={mode} onChange={e=>setMode(e.target.value)}><option value="entrainement">Entraînement</option><option value="devoir">Devoir</option><option value="evaluation">Évaluation</option></select>
  <label htmlFor={`${id}-item`}>Question du pilote</label><select id={`${id}-item`} className={input} value={index} onChange={e=>setIndex(Number(e.target.value))}>{body.items.map((i,n)=><option key={i.item_id} value={n}>{i.item_id}</option>)}</select>
  {mode==='evaluation'?<p>Aide technique et navigation seulement.</p>:<><p>{body.student_objective}</p><p>{body.simplified_instruction}</p>
   {item.hints.filter(h=>h.level<=Math.min(level,max)).map(h=><p key={h.level}>Indice {h.level} : {h.text}</p>)}</>}
  <Button type="button" className={button} disabled={level>=max} onClick={()=>setLevels(v=>({...v,[index]:level+1}))}>Demander le prochain indice</Button>
  <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={submitted} onChange={e=>setSubmitted(e.target.checked)}/>Remise simulée</label>
  <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={released} onChange={e=>setReleased(e.target.checked)}/>Correction libérée (simulation)</label>
  {mode!=='evaluation'&&submitted&&released?<p>{item.explanation}</p>:<p>Explication indisponible avant remise et libération, ou en évaluation.</p>}
 </div>;
}
