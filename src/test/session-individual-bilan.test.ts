import { describe, expect, it } from "vitest";
import {
  autonomyLabel,
  competencyProfileWritesFromObservations,
  computeGroupExerciseProgress,
  computeLearnerCompetenceObservation,
  computeSessionIndividualBilans,
  selectLatestAttempt,
} from "@/lib/sessionIndividualBilan";
import {
  PRESENTED_HINT_KIND,
  type HelpLiveEvent,
} from "../../supabase/functions/_shared/assistant-pedagogique/help-trace";

const LEARNER_A = "10000000-0000-4000-8000-000000000001";
const LEARNER_B = "10000000-0000-4000-8000-000000000002";
const EX_CO = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeee0001";
const ATTEMPT_A = "40000000-0000-4000-8000-000000000001";
const ATTEMPT_B = "40000000-0000-4000-8000-000000000002";
const ATTEMPT_A2 = "40000000-0000-4000-8000-000000000003";
const SESSION = "20000000-0000-4000-8000-000000000001";

const exercises = [
  { exerciseId: EX_CO, competence: "CO", contenu: { items: [{ id: "item_01" }] } },
];

const hintTraceComplete = {
  schema: "lot3_v1",
  logged: true,
  presented: false,
};

function helpEvent(eleveId: string, attemptId: string): HelpLiveEvent {
  return {
    event_type: "aide_demandee",
    session_id: SESSION,
    eleve_id: eleveId,
    payload: {
      kind: PRESENTED_HINT_KIND,
      exercice_id: EX_CO,
      item_id: "item_01",
      tentative_id: attemptId,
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
  };
}

describe("Lot 1 — bilan individuel de séance (observations, sans profil auto)", () => {
  it("deux élèves avec des scores différents obtiennent des observations différentes", () => {
    const bilans = computeSessionIndividualBilans({
      learnerIds: [LEARNER_A, LEARNER_B],
      exercises,
      attempts: [
        {
          id: ATTEMPT_A,
          learnerId: LEARNER_A,
          exerciseId: EX_CO,
          status: "completed",
          scoreNormalized: 90,
          itemResults: { 0: { hint_used: false, hint_trace: hintTraceComplete } },
          completedAt: "2026-10-09T10:00:00.000Z",
        },
        {
          id: ATTEMPT_B,
          learnerId: LEARNER_B,
          exerciseId: EX_CO,
          status: "completed",
          scoreNormalized: 40,
          itemResults: { 0: { hint_used: false, hint_trace: hintTraceComplete } },
          completedAt: "2026-10-09T10:00:00.000Z",
        },
      ],
      helpEvents: [],
    });
    const a = bilans.find((b) => b.eleveId === LEARNER_A && b.competence === "CO")!;
    const b = bilans.find((b) => b.eleveId === LEARNER_B && b.competence === "CO")!;
    expect(a.observed).toBe(true);
    expect(b.observed).toBe(true);
    expect(a.scorePercent).toBe(90);
    expect(b.scorePercent).toBe(40);
    expect(a.scorePercent).not.toBe(b.scorePercent);
    expect(competencyProfileWritesFromObservations(bilans)).toHaveLength(0);
  });

  it("un élève sans tentative reste non observé (pas d’échec inventé)", () => {
    const bilan = computeLearnerCompetenceObservation({
      eleveId: LEARNER_A,
      competence: "CO",
      exercises,
      attempts: [
        {
          id: ATTEMPT_B,
          learnerId: LEARNER_B,
          exerciseId: EX_CO,
          status: "completed",
          scoreNormalized: 95,
          itemResults: { 0: { hint_used: false, hint_trace: hintTraceComplete } },
        },
      ],
      helpEvents: [],
    });
    expect(bilan.observed).toBe(false);
    expect(bilan.measurable).toBe(false);
    expect(bilan.scorePercent).toBeNull();
    expect(bilan.attemptCount).toBe(0);
    expect(autonomyLabel(bilan.autonomy, bilan.observed)).toBe("Non observé");
    expect(competencyProfileWritesFromObservations([bilan])).toHaveLength(0);
  });

  it("l’aide utilisée par un élève n’affecte pas le bilan des autres", () => {
    const bilans = computeSessionIndividualBilans({
      learnerIds: [LEARNER_A, LEARNER_B],
      exercises,
      attempts: [
        {
          id: ATTEMPT_A,
          learnerId: LEARNER_A,
          exerciseId: EX_CO,
          status: "completed",
          scoreNormalized: 92,
          itemResults: {
            0: {
              hint_used: true,
              hint_trace: { schema: "lot3_v1", logged: true, presented: true, origin: "banque" },
            },
          },
        },
        {
          id: ATTEMPT_B,
          learnerId: LEARNER_B,
          exerciseId: EX_CO,
          status: "completed",
          scoreNormalized: 92,
          itemResults: { 0: { hint_used: false, hint_trace: hintTraceComplete } },
        },
      ],
      helpEvents: [helpEvent(LEARNER_A, ATTEMPT_A)],
    });
    const a = bilans.find((b) => b.eleveId === LEARNER_A)!;
    const b = bilans.find((b) => b.eleveId === LEARNER_B)!;
    expect(a.autonomy).toBe("aidee");
    expect(b.autonomy).toBe("autonome");
    expect(a.autonomy).not.toBe(b.autonomy);
  });

  it("un exercice coché « traité » sans tentative ne modifie pas le profil compétence", () => {
    const bilan = computeLearnerCompetenceObservation({
      eleveId: LEARNER_A,
      competence: "CO",
      exercises,
      attempts: [],
      helpEvents: [],
    });
    expect(bilan.observed).toBe(false);
    // Même avec des cases « traité » côté UI, aucune écriture de profil.
    expect(competencyProfileWritesFromObservations([bilan])).toEqual([]);
  });

  it("en cas de tentatives multiples, retient la plus récente (completed_at)", () => {
    const latest = selectLatestAttempt([
      {
        id: ATTEMPT_A,
        learnerId: LEARNER_A,
        exerciseId: EX_CO,
        status: "completed",
        scoreNormalized: 50,
        itemResults: {},
        completedAt: "2026-10-09T09:00:00.000Z",
      },
      {
        id: ATTEMPT_A2,
        learnerId: LEARNER_A,
        exerciseId: EX_CO,
        status: "completed",
        scoreNormalized: 88,
        itemResults: { 0: { hint_used: false, hint_trace: hintTraceComplete } },
        completedAt: "2026-10-09T11:00:00.000Z",
      },
    ]);
    expect(latest?.id).toBe(ATTEMPT_A2);

    const obs = computeLearnerCompetenceObservation({
      eleveId: LEARNER_A,
      competence: "CO",
      exercises,
      attempts: [
        {
          id: ATTEMPT_A,
          learnerId: LEARNER_A,
          exerciseId: EX_CO,
          status: "completed",
          scoreNormalized: 50,
          itemResults: { 0: { hint_used: false, hint_trace: hintTraceComplete } },
          completedAt: "2026-10-09T09:00:00.000Z",
        },
        {
          id: ATTEMPT_A2,
          learnerId: LEARNER_A,
          exerciseId: EX_CO,
          status: "completed",
          scoreNormalized: 88,
          itemResults: { 0: { hint_used: false, hint_trace: hintTraceComplete } },
          completedAt: "2026-10-09T11:00:00.000Z",
        },
      ],
      helpEvents: [],
    });
    expect(obs.attemptCount).toBe(2);
    expect(obs.scorePercent).toBe(88);
    expect(obs.latestAttemptId).toBe(ATTEMPT_A2);
  });

  it("une tentative sans score exploitable reste non mesurable (pas d’échec inventé)", () => {
    const obs = computeLearnerCompetenceObservation({
      eleveId: LEARNER_A,
      competence: "CO",
      exercises,
      attempts: [
        {
          id: ATTEMPT_A,
          learnerId: LEARNER_A,
          exerciseId: EX_CO,
          status: "completed",
          scoreNormalized: null,
          itemResults: { 0: { hint_used: false, hint_trace: hintTraceComplete } },
        },
      ],
      helpEvents: [],
    });
    expect(obs.observed).toBe(true);
    expect(obs.measurable).toBe(false);
    expect(obs.scorePercent).toBeNull();
    expect(competencyProfileWritesFromObservations([obs])).toHaveLength(0);
  });

  it("l’avancement groupe compte les exercices cochés, pas un statut de compétence", () => {
    const progress = computeGroupExerciseProgress({
      competences: ["CO", "CE", "EE", "EO", "Structures"],
      exercises: [
        { competence: "CO", checked: true },
        { competence: "CO", checked: false },
        { competence: "CE", checked: true },
      ],
    });
    expect(progress.CO).toEqual({ total: 2, checked: 1, percent: 50 });
    expect(progress.CE).toEqual({ total: 1, checked: 1, percent: 100 });
    expect(progress.EE.total).toBe(0);
  });
});
