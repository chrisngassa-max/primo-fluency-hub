import { supabase } from "@/integrations/supabase/client";

export async function askFree(account:string, question:string) {
  const {data:{session}}=await supabase.auth.getSession();
  if(!session||session.user.id!==account)throw Error("Compte à vérifier.");
  const response=await fetch("/api/compagnon",{
    method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},
    body:JSON.stringify({policy:"free-class-v2",account,question,consent:true,evaluation:false}),
    signal:AbortSignal.timeout(25000)
  });
  const result=await response.json();
  if(!response.ok||!result.text) throw Error(response.status===422?"Reformule sans information personnelle ni demande de corrigé.":
    response.status===403?"Accord IA du compte à vérifier.":response.status===429?"Limite atteinte, réessaie plus tard.":"DeepSeek indisponible.");
  const notice=result.sharing==="shared"?"Échange enregistré et partagé avec ton formateur.":
    result.sharing==="private"?"Aucun partage avec le formateur.":"Partage avec ton formateur non confirmé.";
  return {text:String(result.text),notice:"DeepSeek Flash · "+notice+" "+result.cost};
}
