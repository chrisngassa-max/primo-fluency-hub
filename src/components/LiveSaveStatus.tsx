import type {useLiveAttemptSync} from "@/hooks/useLiveAttemptSync";

export function LiveSaveStatus({sync}:{sync:ReturnType<typeof useLiveAttemptSync>}){
 if(sync.status==="idle")return null;
 return <div role="status" className="my-2 text-sm text-muted-foreground">
  {sync.status==="saved"?"Réponses enregistrées en direct · exercice à remettre":sync.status==="pending"?"Enregistrement en cours…":
   <span className="text-amber-800 dark:text-amber-300">Enregistrement en direct non confirmé. Nouvel essai automatique. <button type="button" className="underline" onClick={()=>void sync.syncNow()}>Réessayer</button></span>}
 </div>
}
