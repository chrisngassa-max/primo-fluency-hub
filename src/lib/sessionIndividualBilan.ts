/**
 * Bilan individuel de séance — Lot 1 (finalisation).
 *
 * Observables par élève : tentatives complétées + traces d’aide.
 * Aucune règle pédagogique validée ne mappe ici un pourcentage vers un
 * statut définitif de `student_competency_status` : le profil compétence
 * reste inchangé jusqu’à validation explicite du responsable pédagogique.
 */
import {
  classifyAttemptAutonomy,
  PRESENTED_HINT_KIND,
  type AutonomyStatus,
  type HelpLiveEvent,
} from "../../supabase/functions/_shared/assistant-pedagogique/help-trace";
import { exerciseAllowsUnloggedClientHint } from "@/lib/formateur/trainerHelpOverview";

export const BILAN_COMPETENCES = ["CO", "CE", "EE", "EO", "Structures"] as const;
export type BilanCompetence = (typeof BILAN_COMPETENCES)[number];

export type SessionExerciseRef = {
  exerciseId: string;
  competence: string;
  /** Contenu exercice — pour détecter un indice client non journalisé. */
  contenu?: unknown;
};

export type SessionAttemptInput = {
  id: string;
  learnerId: string;
  exerciseId: string;
  status: string | null;
  scoreNormalized: number | null;
  itemResults: Record<string, unknown> | unknown[] | null | undefined;
  completedAt?: string | null;
};

/**
 * Observation de séance (affichage / preuve), pas un statut de profil.
 * `observed` = au moins une tentative completed sur la compétence.
 * `measurable` = score numérique exploitable présent sur la tentative retenue.
 */
export type LearnerCompetenceObservation = {
  eleveId: string;
  competence: BilanCompetence;
  observed: boolean;
  measurable: boolean;
  autonomy: AutonomyStatus | null;
  scorePercent: number | null;
  attemptCount: number;
  latestAttemptId: string | null;
};

function isBilanCompetence(value: string): value is BilanCompetence {
  return (BILAN_COMPETENCES as readonly string[]).includes(value);
}

/** Retient la tentative la plus récente (completed_at), sinon la dernière de la liste. */
export function selectLatestAttempt(
  attempts: SessionAttemptInput[],
): SessionAttemptInput | null {
  if (!attempts.length) return null;
  return attempts.reduce((best, cur) => {
    const bestTs = best.completedAt ? Date.parse(best.completedAt) : NaN;
    const curTs = cur.completedAt ? Date.parse(cur.completedAt) : NaN;
    if (Number.isFinite(curTs) && Number.isFinite(bestTs)) {
      return curTs >= bestTs ? cur : best;
    }
    if (Number.isFinite(curTs) && !Number.isFinite(bestTs)) return cur;
    return best;
  });
}

/**
 * Aucune écriture automatique du profil compétence depuis le bilan de séance :
 * pas de seuil % → statut validé pour ce flux.
 */
export function competencyProfileWritesFromObservations(
  _observations: LearnerCompetenceObservation[],
): Array<{ eleve_id: string; competence: BilanCompetence; statut: string }> {
  return [];
}

export function computeLearnerCompetenceObservation(input: {
  eleveId: string;
  competence: BilanCompetence;
  exercises: SessionExerciseRef[];
  attempts: SessionAttemptInput[];
  helpEvents: HelpLiveEvent[];
}): LearnerCompetenceObservation {
  const exerciseIds = new Set(
    input.exercises
      .filter((e) => e.competence === input.competence)
      .map((e) => e.exerciseId),
  );
  const contenuByExercise = new Map(
    input.exercises.map((e) => [e.exerciseId, e.contenu] as const),
  );

  const ownAttempts = input.attempts.filter(
    (a) =>
      a.learnerId === input.eleveId
      && exerciseIds.has(a.exerciseId)
      && a.status === "completed",
  );

  if (!ownAttempts.length) {
    return {
      eleveId: input.eleveId,
      competence: input.competence,
      observed: false,
      measurable: false,
      autonomy: null,
      scorePercent: null,
      attemptCount: 0,
      latestAttemptId: null,
    };
  }

  const latest = selectLatestAttempt(ownAttempts)!;
  const ownHelp = input.helpEvents.filter(
    (e) =>
      e.eleve_id === input.eleveId
      && e.payload.kind === PRESENTED_HINT_KIND
      && exerciseIds.has(e.payload.exercice_id),
  );

  const autonomy = classifyAttemptAutonomy({
    learnerId: input.eleveId,
    attemptId: latest.id,
    itemResults: latest.itemResults,
    helpEvents: ownHelp,
    unloggedClientHintPossible: exerciseAllowsUnloggedClientHint(
      contenuByExercise.get(latest.exerciseId),
    ),
  }).status;

  const scorePercent =
    typeof latest.scoreNormalized === "number" ? latest.scoreNormalized : null;
  const measurable = scorePercent !== null;

  return {
    eleveId: input.eleveId,
    competence: input.competence,
    observed: true,
    measurable,
    autonomy,
    scorePercent,
    attemptCount: ownAttempts.length,
    latestAttemptId: latest.id,
  };
}

/** Observables pour tous les élèves × compétences présentes dans la séance. */
export function computeSessionIndividualBilans(input: {
  learnerIds: string[];
  exercises: SessionExerciseRef[];
  attempts: SessionAttemptInput[];
  helpEvents: HelpLiveEvent[];
}): LearnerCompetenceObservation[] {
  const rows: LearnerCompetenceObservation[] = [];
  for (const eleveId of input.learnerIds) {
    for (const competence of BILAN_COMPETENCES) {
      if (!input.exercises.some((e) => e.competence === competence)) continue;
      rows.push(
        computeLearnerCompetenceObservation({
          eleveId,
          competence,
          exercises: input.exercises,
          attempts: input.attempts,
          helpEvents: input.helpEvents,
        }),
      );
    }
  }
  return rows;
}

export function parseSessionExerciseCompetence(raw: unknown): BilanCompetence | null {
  return typeof raw === "string" && isBilanCompetence(raw) ? raw : null;
}

export function autonomyLabel(autonomy: AutonomyStatus | null, observed: boolean): string {
  if (!observed) return "Non observé";
  if (autonomy === "aidee") return "Avec aide";
  if (autonomy === "autonome") return "Autonome";
  if (autonomy === "non_mesurable") return "Non mesurable";
  return "Non mesurable";
}

/** Avancement groupe = part d’exercices cochés par compétence (pas un statut acquis). */
export function computeGroupExerciseProgress(input: {
  competences: readonly BilanCompetence[];
  exercises: Array<{ competence: string | null | undefined; checked: boolean }>;
}): Record<BilanCompetence, { total: number; checked: number; percent: number }> {
  const out = {} as Record<BilanCompetence, { total: number; checked: number; percent: number }>;
  for (const comp of input.competences) {
    const forComp = input.exercises.filter((e) => e.competence === comp);
    const total = forComp.length;
    const checked = forComp.filter((e) => e.checked).length;
    out[comp] = {
      total,
      checked,
      percent: total === 0 ? 0 : Math.round((checked / total) * 100),
    };
  }
  return out;
}
