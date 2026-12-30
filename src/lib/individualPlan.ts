type Skill = "CO"|"CE"|"EO"|"EE";

const levels = ["A1","A2","B1","B2","C1","C2"] as const;
type Level = typeof levels[number];
type Row = {competence: Skill; niveau: string | null};
export type Observation = Row & {
  situation: string;
  aide: boolean;
  incident: boolean;
  validee: boolean;
};
function level(raw?: string | null): Level | null {
  return levels.find(x=>x===raw?.trim().toUpperCase()) ?? null;
}

// Une seule preuve par situation. Les désaccords appellent une nouvelle observation.
export function independentProfile(observations: Observation[]): Row[] {
  return (["CO","CE","EO","EE"] as const).map(competence=>{
    const usable = observations.filter(o=>o.competence===competence && o.validee &&
      !o.aide && !o.incident && o.situation.trim() && level(o.niveau));
    const distinct = new Set(usable.map(o=>o.situation.trim()));
    const observed = new Set(usable.map(o=>level(o.niveau)));
    return {competence, niveau: distinct.size>=2 && observed.size===1 ? level(usable[0].niveau) : null};
  });
}

export function individualPlan(rows: Row[], target?:string|null) {
  const goal = level(target);
  const skills = (["CO","CE","EO","EE"] as const).map(competence=>{
    const matches=rows.filter(r=>r.competence===competence);
    const niveau=matches.length===1 ? level(matches[0].niveau) : null;
    const gap=goal && niveau ? levels.indexOf(goal)-levels.indexOf(niveau) : null;
    return {competence,niveau,gap};
  });
  const missing=skills.filter(x=>!x.niveau).map(x=>x.competence);
  const ranking=skills.filter(x=>x.gap!==null).sort((a,b)=>b.gap!-a.gap!);
  const below=ranking.filter(x=>x.gap!>0);
  const tie=below.length>2 && below[1].gap===below[2].gap;
  const ready=!!goal && !missing.length && !tie;
  const priorities=ready ? below.slice(0,2).map(x=>x.competence) : [];
  const distribution=skills.map(({competence,niveau})=>{
    const i=priorities.indexOf(competence);
    const minutes=!priorities.length ? null : i<0 ? 5 : priorities.length===1 ? 30 :
      below[0].gap===below[1].gap ? 17.5 : i===0 ? 20 : 15;
    return {competence,niveau,minutes};
  });
  const guidance=missing.length ? "À vérifier en autonomie · "+missing.join(", ") :
    !goal ? "Préciser le niveau visé." : tie ? "Plusieurs axes à égalité. Choix du formateur nécessaire." :
    !below.length ? "Objectif observé dans les quatre compétences. Prévoir un contrôle de maintien." :
    "Écarts à la cible "+goal+" · "+below.map(x=>x.competence+" "+x.niveau).join(", ");
  return {goal,distribution,priorities,missing,guidance,checkpoints:[1,5,10],ready};
}

// Adaptateur serveur à fournir ultérieurement. Aucune identité ni production brute.
export type ReviewProvider = {
  review(input: {goal:Level; profile:Row[]}): Promise<{commentaire:string}>;
};
export async function requestReview(plan:ReturnType<typeof individualPlan>, provider?:ReviewProvider) {
  if (!provider || !plan.goal || plan.missing.length) return null;
  const profile=plan.distribution.map(({competence,niveau})=>({competence,niveau}));
  const reply=await provider.review({goal:plan.goal,profile});
  return typeof reply?.commentaire==="string" ? reply.commentaire.trim().slice(0,1200) : null;
}
