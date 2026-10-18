/**
 * Lot 4 — Bilan de fin de séance côté élève.
 * Réutilise les observations Lot 1 et les priorités validées Lot 2.
 * Aucun barème /10, aucun seuil inventé, aucun statut de profil écrit.
 */
import {
  autonomyLabel,
  computeLearnerCompetenceObservation,
  type LearnerCompetenceObservation,
  type SessionAttemptInput,
  type SessionExerciseRef,
} from "@/lib/sessionIndividualBilan";
import type { HelpLiveEvent } from "../../supabase/functions/_shared/assistant-pedagogique/help-trace";
import {
  type ParcoursPrioriteCompetence,
  type PrioriteValidee,
  prioriteStateLabel,
  resolvePrioriteState,
} from "@/lib/parcoursPriorites";

export type LearnerBilanResultKind =
  | "reussite_autonome"
  | "reussite_avec_aide"
  | "resultat_non_mesurable"
  | "tentative_avec_score"
  | "non_observe";

export type LearnerBilanLine = {
  competence: string;
  isPriorityPrincipale: boolean;
  isPrioritySecondaire: boolean;
  observed: boolean;
  measurable: boolean;
  resultKind: LearnerBilanResultKind;
  /** Score brut si disponible — unité toujours « % sur l’activité », jamais un niveau TCF. */
  scorePercent: number | null;
  scoreUnit: "% sur l’activité" | null;
  autonomyLabel: string;
  feedbackAcquis: string;
  feedbackATravailler: string;
};

export type LearnerSessionBilanView = {
  eleveId: string;
  sessionId: string;
  prioriteState: "non_renseignee" | "proposition" | "validee";
  prioriteStateLabel: string;
  prioriteMissing: boolean;
  competencePrincipale: ParcoursPrioriteCompetence | null;
  competenceSecondaire: ParcoursPrioriteCompetence | null;
  lines: LearnerBilanLine[];
  /** Texte court global — pas une décision de niveau. */
  resumeCourt: string;
};

function classifyResultKind(obs: LearnerCompetenceObservation): LearnerBilanResultKind {
  if (!obs.observed) return "non_observe";
  if (!obs.measurable || obs.autonomy === "non_mesurable") return "resultat_non_mesurable";
  if (obs.autonomy === "aidee") return "reussite_avec_aide";
  if (obs.autonomy === "autonome") return "reussite_autonome";
  return "tentative_avec_score";
}

function feedbackFor(obs: LearnerCompetenceObservation, kind: LearnerBilanResultKind): {
  feedbackAcquis: string;
  feedbackATravailler: string;
} {
  if (kind === "non_observe") {
    return {
      feedbackAcquis: "Aucune tentative observée sur cette compétence dans la séance.",
      feedbackATravailler: "Compétence non observée — ce n’est pas un échec.",
    };
  }
  if (kind === "resultat_non_mesurable") {
    return {
      feedbackAcquis: "Une activité a été réalisée, mais le résultat n’est pas mesurable de façon fiable.",
      feedbackATravailler: "Reprendre l’activité avec un format permettant un retour exploitable.",
    };
  }
  if (kind === "reussite_avec_aide") {
    return {
      feedbackAcquis: "Tu as progressé sur l’activité en t’appuyant sur une aide.",
      feedbackATravailler: "Réussite avec aide — à consolider en autonomie, sans la confondre avec une réussite autonome.",
    };
  }
  if (kind === "reussite_autonome") {
    return {
      feedbackAcquis: "Tu as mené l’activité en autonomie.",
      feedbackATravailler: "Continuer à stabiliser ces acquis sur des tâches proches.",
    };
  }
  return {
    feedbackAcquis: obs.scorePercent != null
      ? `Résultat enregistré : ${obs.scorePercent} % sur l’activité.`
      : "Résultat enregistré sur l’activité.",
    feedbackATravailler: "Identifier les items encore fragiles pour la séance suivante.",
  };
}

/**
 * Construit le bilan élève. Les priorités absentes sont signalées, jamais inventées.
 * Les scores ne sont pas transformés en niveau TCF ni en statut de compétence.
 */
export function buildLearnerSessionBilan(input: {
  eleveId: string;
  sessionId: string;
  exercises: SessionExerciseRef[];
  attempts: SessionAttemptInput[];
  helpEvents: HelpLiveEvent[];
  validatedPriority: PrioriteValidee | null;
}): LearnerSessionBilanView {
  const prioriteState = resolvePrioriteState({
    validated: input.validatedPriority,
    showSuggestion: false,
  });
  const prioriteMissing = prioriteState !== "validee";
  const principale = input.validatedPriority?.competencePrincipale ?? null;
  const secondaire = input.validatedPriority?.competenceSecondaire ?? null;

  const competences = new Set<string>();
  for (const ex of input.exercises) {
    if (ex.competence) competences.add(ex.competence);
  }
  if (principale) competences.add(principale);
  if (secondaire) competences.add(secondaire);

  const lines: LearnerBilanLine[] = [];
  for (const competence of ["CO", "CE", "EO", "EE", "Structures"] as const) {
    if (!competences.has(competence)) continue;
    const obs = computeLearnerCompetenceObservation({
      eleveId: input.eleveId,
      competence,
      exercises: input.exercises,
      attempts: input.attempts,
      helpEvents: input.helpEvents,
    });
    const kind = classifyResultKind(obs);
    const fb = feedbackFor(obs, kind);
    lines.push({
      competence,
      isPriorityPrincipale: principale === competence,
      isPrioritySecondaire: secondaire === competence,
      observed: obs.observed,
      measurable: obs.measurable,
      resultKind: kind,
      scorePercent: obs.scorePercent,
      scoreUnit: obs.scorePercent != null ? "% sur l’activité" : null,
      autonomyLabel: autonomyLabel(obs.autonomy, obs.observed),
      feedbackAcquis: fb.feedbackAcquis,
      feedbackATravailler: fb.feedbackATravailler,
    });
  }

  const observed = lines.filter((l) => l.observed);
  const withAide = observed.filter((l) => l.resultKind === "reussite_avec_aide");
  const autonome = observed.filter((l) => l.resultKind === "reussite_autonome");
  const nonObsPrioritaires = lines.filter(
    (l) => (l.isPriorityPrincipale || l.isPrioritySecondaire) && !l.observed,
  );

  let resumeCourt: string;
  if (prioriteMissing) {
    resumeCourt =
      "Priorité de parcours non validée : le bilan s’appuie uniquement sur tes tentatives de séance. "
      + "Aucune priorité n’est inventée.";
  } else if (!observed.length) {
    resumeCourt =
      "Aucune tentative exploitable n’a été observée pour toi dans cette séance. "
      + "Les compétences non observées ne sont pas des échecs.";
  } else {
    resumeCourt =
      `${observed.length} compétence(s) observée(s)`
      + (autonome.length ? ` · ${autonome.length} en autonomie` : "")
      + (withAide.length ? ` · ${withAide.length} avec aide` : "")
      + (nonObsPrioritaires.length
        ? ` · priorité non observée : ${nonObsPrioritaires.map((l) => l.competence).join(", ")}`
        : "")
      + ".";
  }

  return {
    eleveId: input.eleveId,
    sessionId: input.sessionId,
    prioriteState,
    prioriteStateLabel: prioriteStateLabel(prioriteState),
    prioriteMissing,
    competencePrincipale: principale,
    competenceSecondaire: secondaire,
    lines,
    resumeCourt,
  };
}

export function resultKindLabel(kind: LearnerBilanResultKind): string {
  switch (kind) {
    case "reussite_autonome":
      return "Réussite autonome";
    case "reussite_avec_aide":
      return "Réussite avec aide";
    case "resultat_non_mesurable":
      return "Résultat non mesurable";
    case "tentative_avec_score":
      return "Résultat d’activité";
    case "non_observe":
      return "Non observé";
  }
}
