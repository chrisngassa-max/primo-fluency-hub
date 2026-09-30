import { LOUISE_HINTS_V1 } from '../assistant-pedagogique/banks/louise-hints-v1.ts';
import { HELP_CONTRACT } from './contract.ts';

/** Partial legacy approval, never cast to a complete validated HelpPack. */
export function adaptLouise() {
 const ids=[...new Set(LOUISE_HINTS_V1.map(e=>e.exercise_id))];
 return ids.map(exercise_id=>({contract_version:HELP_CONTRACT,exercise_id,
  source_id:LOUISE_HINTS_V1.find(e=>e.exercise_id===exercise_id)!.source_id,
  facts_hash:LOUISE_HINTS_V1.find(e=>e.exercise_id===exercise_id)!.facts_hash,
  student_objective:null,simplified_instruction:null,audio_rules:null,
  items:LOUISE_HINTS_V1.filter(e=>e.exercise_id===exercise_id).map(e=>({
   item_id:e.item_id,hints:e.hints.map(h=>({level:h.ordinal,text:h.text})),common_errors:null,explanation:null,
   validation:{status:e.review_status,validator:e.validator,validated_at:e.validated_at,scope:'hints_only' as const},
  })),
 }));
}
