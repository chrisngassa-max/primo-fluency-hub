import { describe, expect, it } from "vitest";
import { buildLearnerSessionBilan, resultKindLabel } from "@/lib/sessionLearnerBilan";
import {
  applyStudentHomeworkChoices,
  buildHomeworkProposalDrafts,
  canStudentAccessProposal,
  classifyHomeworkDurationSeconds,
  resolveExerciseDuration,
  resolveProposalLifecycle,
  sumSelectedDurationMinutes,
} from "@/lib/sessionHomeworkProposals";
import { PRESENTED_HINT_KIND } from "../../supabase/functions/_shared/assistant-pedagogique/help-trace";
import type { PrioriteValidee } from "@/lib/parcoursPriorites";

const LEARNER_A = "10000000-0000-4000-8000-000000000001";
const LEARNER_B = "10000000-0000-4000-8000-000000000002";
const SESSION = "20000000-0000-4000-8000-000000000001";
const EX_CO = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeee0001";
const EX_EE = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeee0002";
const EX_CE = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeee0003";
const ATTEMPT_A = "40000000-0000-4000-8000-000000000001";

const hintOk = { schema: "lot3_v1" as const, logged: true as const, presented: false };

const priorityCO: PrioriteValidee = {
  state: "validee",
  parcoursId: "p1",
  eleveId: LEARNER_A,
  competencePrincipale: "CO",
  competenceSecondaire: "CE",
  objectifPrincipal: "Identifier l’information principale d’un message oral court.",
  objectifSecondaire: "Repérer une information explicite dans un texte court.",
  niveauDepart: "A2",
  niveauVise: "B1",
  validatedAt: "2026-10-01T10:00:00.000Z",
  validatedBy: "formateur",
};

function catalog() {
  return [
    {
      exerciseId: EX_CO,
      titre: "CO oral court",
      competence: "CO",
      contenu: {
        items: [{ id: "1" }, { id: "2" }, { id: "3" }, { id: "4" }, { id: "5" }],
        script_audio: "bonjour ".repeat(40),
      },
      nombre_ecoutes_max: 2,
      // ~5 min slot via time limit explicite fiable
      timeLimitSeconds: 5 * 60,
    },
    {
      exerciseId: EX_CE,
      titre: "CE texte",
      competence: "CE",
      contenu: { items: [{ id: "1" }], texte: "mot ".repeat(80) },
      timeLimitSeconds: 10 * 60,
    },
    {
      exerciseId: EX_EE,
      titre: "EE production",
      competence: "EE",
      contenu: { items: [] },
      timeLimitSeconds: 15 * 60,
    },
    {
      exerciseId: "bad-duration",
      titre: "Sans durée",
      competence: "EO",
      // titre seul — contenu insuffisant et pas de time limit
      contenu: null,
      timeLimitSeconds: null,
    },
  ];
}

describe("Lot 4 — bilan élève et choix de devoirs", () => {
  it("différencie les propositions selon priorités et résultats individuels", () => {
    const bilanA = buildLearnerSessionBilan({
      eleveId: LEARNER_A,
      sessionId: SESSION,
      exercises: [
        { exerciseId: EX_CO, competence: "CO", contenu: { items: [{}] } },
        { exerciseId: EX_EE, competence: "EE", contenu: { items: [{}] } },
      ],
      attempts: [
        {
          id: ATTEMPT_A,
          learnerId: LEARNER_A,
          exerciseId: EX_CO,
          status: "completed",
          scoreNormalized: 45,
          itemResults: { 0: { hint_used: false, hint_trace: hintOk } },
        },
      ],
      helpEvents: [],
      validatedPriority: priorityCO,
    });
    const bilanB = buildLearnerSessionBilan({
      eleveId: LEARNER_B,
      sessionId: SESSION,
      exercises: [
        { exerciseId: EX_CO, competence: "CO", contenu: { items: [{}] } },
        { exerciseId: EX_EE, competence: "EE", contenu: { items: [{}] } },
      ],
      attempts: [
        {
          id: "att-b",
          learnerId: LEARNER_B,
          exerciseId: EX_EE,
          status: "completed",
          scoreNormalized: 40,
          itemResults: { 0: { hint_used: false, hint_trace: hintOk } },
        },
      ],
      helpEvents: [],
      validatedPriority: {
        ...priorityCO,
        eleveId: LEARNER_B,
        competencePrincipale: "EE",
        competenceSecondaire: null,
      },
    });

    const propA = buildHomeworkProposalDrafts({ bilan: bilanA, catalog: catalog() });
    const propB = buildHomeworkProposalDrafts({ bilan: bilanB, catalog: catalog() });
    expect(propA.recommendationMode).toBe("fondee");
    expect(propB.recommendationMode).toBe("fondee");
    expect(propA.drafts.some((d) => d.competence === "CO")).toBe(true);
    expect(propB.drafts.some((d) => d.competence === "EE")).toBe(true);
    expect(propA.drafts.map((d) => d.exerciseId).sort()).not.toEqual(
      propB.drafts.map((d) => d.exerciseId).sort(),
    );
  });

  it("sans priorité validée ni résultat exploitable : pas de recommandation certaine", () => {
    const bilan = buildLearnerSessionBilan({
      eleveId: LEARNER_A,
      sessionId: SESSION,
      exercises: [{ exerciseId: EX_CO, competence: "CO" }],
      attempts: [],
      helpEvents: [],
      validatedPriority: null,
    });
    expect(bilan.prioriteMissing).toBe(true);
    expect(bilan.prioriteStateLabel).toMatch(/non renseign/i);
    const props = buildHomeworkProposalDrafts({ bilan, catalog: catalog() });
    expect(props.recommendationMode).toBe("aucune");
    expect(props.drafts).toHaveLength(0);
    expect(props.message).toMatch(/pas de recommandation.*certaine/i);
  });

  it("distingue réussite autonome, avec aide et absence de tentative", () => {
    const bilan = buildLearnerSessionBilan({
      eleveId: LEARNER_A,
      sessionId: SESSION,
      exercises: [
        { exerciseId: EX_CO, competence: "CO", contenu: { items: [{}] } },
        { exerciseId: EX_CE, competence: "CE", contenu: { items: [{}] } },
        { exerciseId: EX_EE, competence: "EE", contenu: { items: [{}] } },
      ],
      attempts: [
        {
          id: "att-auto",
          learnerId: LEARNER_A,
          exerciseId: EX_CO,
          status: "completed",
          scoreNormalized: 90,
          itemResults: { 0: { hint_used: false, hint_trace: hintOk } },
        },
        {
          id: "att-aide",
          learnerId: LEARNER_A,
          exerciseId: EX_CE,
          status: "completed",
          scoreNormalized: 88,
          itemResults: {
            0: {
              hint_used: true,
              hint_trace: { schema: "lot3_v1", logged: true, presented: true, origin: "banque" },
            },
          },
        },
      ],
      helpEvents: [
        {
          event_type: "aide_demandee",
          session_id: SESSION,
          eleve_id: LEARNER_A,
          payload: {
            kind: PRESENTED_HINT_KIND,
            exercice_id: EX_CE,
            item_id: "item_01",
            tentative_id: "att-aide",
            devoir_id: null,
            sous_competence: null,
            mode: "entrainement",
            niveau: "A2",
            aide_type: "indice",
            origine: "banque",
            contenu_version: "sha256:" + "a".repeat(64),
            niveau_aide: 1,
            presented_at: "2026-10-09T12:00:00.000Z",
          },
        },
      ],
      validatedPriority: priorityCO,
    });
    const co = bilan.lines.find((l) => l.competence === "CO")!;
    const ce = bilan.lines.find((l) => l.competence === "CE")!;
    const ee = bilan.lines.find((l) => l.competence === "EE")!;
    expect(co.resultKind).toBe("reussite_autonome");
    expect(resultKindLabel(co.resultKind)).toMatch(/autonome/i);
    expect(ce.resultKind).toBe("reussite_avec_aide");
    expect(ce.feedbackATravailler).toMatch(/avec aide/i);
    expect(ce.feedbackATravailler).not.toMatch(/réussite autonome$/i);
    expect(ee.resultKind).toBe("non_observe");
    expect(ee.feedbackATravailler).toMatch(/pas un échec/i);
    expect(co.scoreUnit).toBe("% sur l’activité");
  });

  it("le temps affiché repose sur le calcul de durée existant (pas le titre)", () => {
    expect(classifyHomeworkDurationSeconds(5 * 60).reliable).toBe(true);
    if (classifyHomeworkDurationSeconds(5 * 60).reliable) {
      expect(classifyHomeworkDurationSeconds(5 * 60).bucket).toBe(5);
    }
    const fromContent = resolveExerciseDuration({
      exerciseId: "x",
      titre: "ne-pas-utiliser-ce-titre-pour-la-duree-15min",
      competence: "CE",
      contenu: { items: [{}, {}], texte: "mot ".repeat(100) },
      timeLimitSeconds: 10 * 60,
    });
    expect(fromContent.reliable).toBe(true);
    if (fromContent.reliable) expect(fromContent.bucket).toBe(10);

    const unreliable = resolveExerciseDuration({
      exerciseId: "y",
      titre: "Exercice 15 minutes magique",
      competence: "EO",
      contenu: null,
      timeLimitSeconds: null,
    });
    expect(unreliable.reliable).toBe(false);

    const bilan = buildLearnerSessionBilan({
      eleveId: LEARNER_A,
      sessionId: SESSION,
      exercises: [{ exerciseId: EX_CO, competence: "CO", contenu: { items: [{}] } }],
      attempts: [
        {
          id: ATTEMPT_A,
          learnerId: LEARNER_A,
          exerciseId: EX_CO,
          status: "completed",
          scoreNormalized: 50,
          itemResults: { 0: { hint_used: false, hint_trace: hintOk } },
        },
      ],
      helpEvents: [],
      validatedPriority: priorityCO,
    });
    const props = buildHomeworkProposalDrafts({ bilan, catalog: catalog() });
    expect(props.excluded.some((e) => e.exerciseId === "bad-duration")).toBe(true);
    expect(props.drafts.every((d) => [5, 10, 15].includes(d.bucket))).toBe(true);
    expect(sumSelectedDurationMinutes(props.drafts.slice(0, 2))).toBe(
      props.drafts.slice(0, 2).reduce((s, d) => s + d.durationMinutes, 0),
    );
  });

  it("l’élève peut choisir et reprendre sans créer de doublons", () => {
    const first = applyStudentHomeworkChoices({
      existingChosenExerciseIds: [],
      newlySelectedExerciseIds: [EX_CO, EX_CE, EX_CO],
    });
    expect(first.duplicatesInSelection).toContain(EX_CO);
    expect(first.toCreate.sort()).toEqual([EX_CE, EX_CO].sort());

    const second = applyStudentHomeworkChoices({
      existingChosenExerciseIds: [EX_CO],
      newlySelectedExerciseIds: [EX_CO, EX_EE],
    });
    expect(second.alreadyChosen).toEqual([EX_CO]);
    expect(second.toCreate).toEqual([EX_EE]);

    expect(resolveProposalLifecycle({
      proposalStatus: "choisie",
      devoirStatut: "en_attente",
      hasInProgressResult: true,
    })).toBe("commencee");
    expect(resolveProposalLifecycle({
      proposalStatus: "choisie",
      devoirStatut: "fait",
    })).toBe("terminee");
  });

  it("un élève ne peut pas accéder aux devoirs / propositions d’un autre", () => {
    expect(canStudentAccessProposal({
      viewerEleveId: LEARNER_A,
      proposalEleveId: LEARNER_A,
    })).toBe(true);
    expect(canStudentAccessProposal({
      viewerEleveId: LEARNER_A,
      proposalEleveId: LEARNER_B,
    })).toBe(false);
  });

  it("ne casse pas le parcours devoirs existant (statuts legacy mappés)", () => {
    expect(resolveProposalLifecycle({
      proposalStatus: "proposee",
    })).toBe("proposee");
    expect(resolveProposalLifecycle({
      proposalStatus: "choisie",
      devoirStatut: "en_attente",
      hasInProgressResult: false,
    })).toBe("choisie");
    expect(resolveProposalLifecycle({
      proposalStatus: "choisie",
      devoirStatut: "expire",
      hasInProgressResult: false,
    })).toBe("choisie");
    expect(resolveProposalLifecycle({
      proposalStatus: "retiree",
      devoirStatut: "en_attente",
    })).toBe("retiree");
  });
});
