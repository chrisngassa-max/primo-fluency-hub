import {it,expect,vi} from "vitest";
import handler,{bill,question} from "../../api/compagnon.js";
import {detectPageOrientationKind} from "@/lib/avatar/answerPageOrientation";
import {answerContextualQuestion} from "@/lib/avatar/answerContextualQuestion";
import {DEFAULT_AIDE_CONTEXT} from "@/lib/avatar/pedagogicalTypes";
it("réserve la navigation à la recherche de l’objectif",()=>{
 expect(detectPageOrientationKind("Quel est mon objectif ?")).toBe("objectif");
 expect(detectPageOrientationKind(question("A2").messages[1].content)).toBeNull();
});
it.each(["A2","B1"] as const)("appelle le fournisseur en %s",async niveau=>{
 const generate=vi.fn().mockResolvedValue({text:"Réponse de test",uncertain:false});
 const answer=await answerContextualQuestion(question(niveau).messages[1].content,{...DEFAULT_AIDE_CONTEXT,niveau,sessionCode:"S01"},
 {provider:{id:"edge_test",available:true,generate},authenticated:true,assistantConsent:"accepted",canConsume:()=>true,recordConsume:()=>{}});
 expect(generate).toHaveBeenCalledOnce();expect(answer.aiInvoked).toBe(true);
});
it("calcule le tarif avec et sans cache",()=>{
 const usage={prompt_tokens:120,completion_tokens:65,prompt_cache_hit_tokens:20};
 expect(bill(usage,Date.parse("2026-12-31T09:30Z")/1000)?.usd).toBeCloseTo(0.00010812,10);
 expect(bill(usage,Date.parse("2026-12-31T11:30Z")/1000)?.usd).toBeCloseTo(0.00005406,10);
 expect(bill(null,1)).toBeNull();
});
it("bloque les appels sans consentement et sans session",async()=>{
 const res={setHeader:vi.fn(),status:vi.fn().mockReturnThis(),json:vi.fn()};
 await handler({method:"POST",body:{}},res);expect(res.status).toHaveBeenCalledWith(400);
 await handler({method:"POST",body:{lesson:"S01",consent:true,level:"A2"},headers:{}},res);expect(res.status).toHaveBeenCalledWith(401);
});
