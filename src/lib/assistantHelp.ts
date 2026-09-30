import {supabase} from '@/integrations/supabase/client';
import type {HelpBody,HelpPack} from '../../supabase/functions/_shared/assistant-help/contract';
export interface HelpReview {packs:HelpPack[];items:{item_id:string}[];audio_rules:HelpBody['audio_rules']}
type Rpc=(name:string,args:Record<string,unknown>)=>PromiseLike<{data:unknown;error:{message:string;details?:string}|null}>;
async function call<T>(name:string,args:Record<string,unknown>):Promise<T> {
 const {data,error}=await (supabase.rpc as unknown as Rpc)(name,args);
 if(error)throw Object.assign(new Error(error.message),{field:error.details});
 return data as T;
}
export const helpApi={
 read:(exerciseId:string)=>call<HelpReview>('assistant_help_read',{p_exercise_id:exerciseId}),
 save:(exerciseId:string,body:HelpBody,packId:string|null)=>call<HelpPack>('assistant_help_save_draft',{p_exercise_id:exerciseId,p_body:body,p_pack_id:packId}),
 validate:(exerciseId:string,packId:string)=>call<HelpPack>('assistant_help_validate',{p_exercise_id:exerciseId,p_pack_id:packId}),
 archive:(exerciseId:string,packId:string)=>call<HelpPack>('assistant_help_archive',{p_exercise_id:exerciseId,p_pack_id:packId}),
};
