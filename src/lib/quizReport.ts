type Skill = "CO"|"CE"|"EO"|"EE";

export type QuizAttempt = {
  learnerKey:string;
  order:number;
  completed:boolean;
  assisted:boolean;
  incident:boolean;
  preview:boolean;
  answers: (string|null)[];
};
type Question = {choices: string[]; correct:string};

// Un rapport porte sur une seule version du quiz et sur un seul groupe comparable.
export function quizReport(questions:Question[], attempts:QuizAttempt[], mode:"first"|"last"="first", minimum=20) {
  if(!Number.isInteger(minimum)||minimum<3) throw Error("Seuil statistique invalide");
  if(questions.some(q=>!q.choices.includes(q.correct)||new Set(q.choices).size!==q.choices.length))
    throw Error("Vérifier la clé de correction");
  const selected=new Map<string,QuizAttempt>();
  for(const a of attempts){
    if(!a.completed||a.assisted||a.incident||a.preview||!a.learnerKey||!Number.isFinite(a.order))continue;
    if(a.answers.length!==questions.length||a.answers.some((x,i)=>x!==null&&!questions[i].choices.includes(x)))continue;
    const prev=selected.get(a.learnerKey);
    if(!prev||(mode==="first"?a.order<prev.order:a.order>prev.order))selected.set(a.learnerKey,a);
  }
  const cohort=[...selected.values()];
  const totals=cohort.map(a=>questions.reduce((sum,q,i)=>sum+Number(a.answers[i]===q.correct),0));
  return questions.map((q,i)=>{
    const score=cohort.map(a=>Number(a.answers[i]===q.correct));
    const n=score.length;
    const hits=score.reduce((s,x)=>s+x,0);
    const rest=totals.map((v,k)=>v-score[k]);
    const avg=rest.reduce((s,v)=>s+v,0)/n;
    let covariance=0,xx=0,yy=0;
    for(let k=0;k<n;k++){
      const x=score[k]-hits/n,y=rest[k]-avg;
      covariance+=x*y;
      xx+=x*x;
      yy+=y*y;
    }
    const discriminationPct=n>=minimum && xx>0 && yy>0 ? 100*covariance/Math.sqrt(xx*yy) : null;
    return {
      question:i+1,n,hits,successPct:n?100*hits/n:null,
      omissions:cohort.filter(a=>a.answers[i]===null).length,
      choices:q.choices.map(value=>({value,correct:value===q.correct,count:cohort.filter(a=>a.answers[i]===value).length})),
      discriminationPct,review:discriminationPct!==null && discriminationPct<0,
    };
  });
}

// Proposition CapTCF pour choisir le bloc suivant. Ne délivre aucun niveau.
export function nextBlock(skill:Skill,current:"A1"|"A2"|"B1"|"B2",evidence:QuizAttempt,questions:Question[]){
  if(skill==="EE"||skill==="EO")return {action:"relecture",level:current};
  const items=quizReport(questions,[evidence]);
  if(items.length<5||items.some(x=>x.n!==1||x.omissions))return {action:"recontrôler",level:current};
  const rate=items.reduce((s,x)=>s+x.hits,0)/items.length;
  const levels=["A1","A2","B1","B2"] as const;
  const next=levels[Math.min(3,Math.max(0,levels.indexOf(current)+(rate>=0.8?1:rate<=0.4?-1:0)))];
  return {action:next===current?"confirmer":"explorer",level:next};
}
