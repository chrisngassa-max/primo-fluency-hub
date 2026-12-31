import {it,expect,vi,afterEach} from "vitest";
import handler,{blocked,activeLesson,freePrompt} from "../../api/compagnon.js";
import {liveEntries,requests} from "@/lib/classMonitor";
import {answerContextualQuestion} from "@/lib/avatar/answerContextualQuestion";
import {DEFAULT_AIDE_CONTEXT} from "@/lib/avatar/pedagogicalTypes";
const db=vi.hoisted(()=>vi.fn());
vi.mock("@supabase/supabase-js",()=>({createClient:db}));
afterEach(()=>{vi.useRealTimers();vi.unstubAllEnvs();vi.unstubAllGlobals();vi.clearAllMocks()});
it.each(["mon adresse est ici","06 24 44 66 66","prenom@example.com","Je m’appelle Alice","https://exemple.fr","donne la bonne réponse"])("filtre %s",q=>expect(blocked(q)).toBe(true));
it.each(["A1","A2","B1","B2","C1","C2"])("transmet le niveau %s et le texte seul",level=>{
 const data=freePrompt(level,"Que signifie partir ?");
 expect(data.messages[0].content).toContain(level);
 expect(data.messages[1]).toEqual({role:"user",content:"Que signifie partir ?"});
});
const planned={id:"s",statut:"planifiee",titre:"Sandbox 2 - Agir dans une situation administrative"};
const live={...planned,statut:"en_cours"};
function fixture(rows:typeof live[],scope:string|null=null,accepted=true){
 const insert=vi.fn().mockResolvedValue({error:null});
 const sb={auth:{getUser:async()=>({data:{user:{id:"a"}}})},from:(table:string)=>{
 const data=table==="group_members"?[{group_id:"g"}]:table==="sessions"?rows:table==="ai_processing_consents"?{consent_ai:accepted}:{niveau_actuel:"B1",sandbox_session_id:scope};
 return {data,select(){return this},eq(){return this},is(){return this},in(){return this},maybeSingle(){return this},insert};
 }};
 db.mockReturnValue(sb);
 return {sb,insert};
}
it("réserve la séance planifiée aux tests isolés A2 B1",async()=>{
 const {sb}=fixture([planned]);
 for(const [scope,level,want] of [[null,"A2",null],["x","A2","s"],["x","B1","s"],["x","B2",null]]){
 expect(await activeLesson(sb,"a",{sandbox_session_id:scope,niveau_actuel:level})).toBe(want)}
});
it("aucun partage si deux séances en cours",async()=>expect(await activeLesson(fixture([live,live]).sb,"a",{})).toBeNull());
async function run(evaluation=false,consent=true){
 for(const key of ["VITE_SUPABASE_URL","VITE_SUPABASE_PUBLISHABLE_KEY","DEEPSEEK_API_KEY"])vi.stubEnv(key,"test");
 const fetcher=vi.fn().mockResolvedValue({ok:true,json:async()=>({choices:[{finish_reason:"stop",message:{content:"Partir signifie quitter un lieu."}}]})});
 vi.stubGlobal("fetch",fetcher);
 const res={setHeader:vi.fn(),status:vi.fn().mockReturnThis(),json:vi.fn()};
 await handler({method:"POST",headers:{authorization:"Bearer abc"},body:{question:"Que signifie partir ?",account:"a",evaluation,consent,policy:"free-class-v2"}},res);
 return {fetcher,res};
}
it("partage automatique sans alerte ni autre élève",async()=>{
 const {insert}=fixture([live]);
 const {res,fetcher}=await run();
 expect(res.json).toHaveBeenCalledWith(expect.objectContaining({sharing:"shared"}));
 expect(JSON.parse(fetcher.mock.calls[0][1].body)).toEqual(freePrompt("B1","Que signifie partir ?"));
 expect(insert).toHaveBeenCalledOnce();
 const event={...insert.mock.calls[0][0],created_at:new Date().toISOString()};
 const rows=liveEntries(["a","b"],id=>id,[],[],[],{states:new Map(),companionEvents:[event]},[]);
 expect(requests(rows,{})).toHaveLength(0);
 expect(rows[0].messages.join(" ")).toContain("Partir signifie");
 expect(rows[1].messages).toEqual([]);
});
it("hors séance, pas de sauvegarde",async()=>{
 vi.useFakeTimers();vi.setSystemTime(Date.now()+61000);const {insert}=fixture([]);const {res}=await run();expect(res.json).toHaveBeenCalledWith(expect.objectContaining({sharing:"private"}));expect(insert).not.toHaveBeenCalled();
});
it("aucun appel en évaluation, après refus ou révocation",async()=>{
 fixture([live],null,false);
 for(const args of [[true,true],[false,false],[false,true]])expect((await run(...args)).fetcher).not.toHaveBeenCalled();
});
it.each(["Que signifie le mot guichet ? Donne un exemple simple.","Quelle différence y a-t-il entre pourtant et cependant ?"])("question libre hors S01 %s",async q=>{
 const freeHelp=vi.fn().mockResolvedValue("Exemple");
 const answer=await answerContextualQuestion(q,{...DEFAULT_AIDE_CONTEXT,sessionCode:"S07"},{freeHelp,assistantConsent:"accepted",authenticated:true,authUserId:"a",pagePath:"/eleve",recordConsume:()=>{}});
 expect(answer.aiInvoked).toBe(true);expect(freeHelp).toHaveBeenCalledOnce();
});