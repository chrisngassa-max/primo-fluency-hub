/**
 * Lot 4 — Propositions de devoirs entre deux séances (5 / 10 / 15 min).
 * Durée via computeExerciseDuration (existant) — jamais déduite du seul titre.
 * Propositions ≠ attribution ; le formateur peut forcer une attribution.
 */
import { computeExerciseDuration } from "../../supabase/functions/_shared/exercise-duration";
import type { LearnerBilanLine, LearnerSessionBilanView } from "@/lib/sessionLearnerBilan";
import type { ParcoursPrioriteCompetence } from "@/lib/parcoursPriorites";

export const HOMEWORK_DURATION_BUCKETS = [5, 10, 15] as const;
export type HomeworkDurationBucket = (typeof HOMEWORK_DURATION_BUCKETS)[number];

export type ProposalLifecycleStatus =
  | "proposee"
  | "choisie"
  | "commencee"
  | "terminee"
  | "retiree";

export type ExerciseDurationCandidate = {
  exerciseId: string;
  titre: string;
  competence: string;
  format?: string | null;
  metadata?: { code?: string } | null;
  contenu?: {
    items?: unknown[];
    script_audio?: string;
    texte?: string;
  } | null;
  nombre_ecoutes_max?: number | null;
  /** Si déjà calculé / persisté (time_limit_seconds). */
  timeLimitSeconds?: number | null;
};

export type DurationClassification =
  | {
    reliable: true;
    seconds: number;
    minutesRounded: number;
    bucket: HomeworkDurationBucket;
  }
  | {
    reliable: false;
    reason: string;
    seconds: number | null;
  };

/** Tolérance ±2 min autour de 5 / 10 / 15 pour classer un créneau. */
const BUCKET_TOLERANCE_MIN = 2;

export function classifyHomeworkDurationSeconds(seconds: number | null | undefined): DurationClassification {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 20) {
    return {
      reliable: false,
      reason: "Durée absente ou non fiable — exercice exclu des lots 5 / 10 / 15 min.",
      seconds: seconds ?? null,
    };
  }
  const minutesRounded = Math.max(1, Math.round(seconds / 60));
  for (const bucket of HOMEWORK_DURATION_BUCKETS) {
    if (Math.abs(minutesRounded - bucket) <= BUCKET_TOLERANCE_MIN) {
      return { reliable: true, seconds, minutesRounded, bucket };
    }
  }
  return {
    reliable: false,
    reason: `Durée estimée ${minutesRounded} min hors créneaux 5 / 10 / 15 (±${BUCKET_TOLERANCE_MIN} min).`,
    seconds,
  };
}

export function resolveExerciseDuration(candidate: ExerciseDurationCandidate): DurationClassification {
  const fromMeta = candidate.timeLimitSeconds;
  if (typeof fromMeta === "number" && Number.isFinite(fromMeta) && fromMeta >= 20) {
    return classifyHomeworkDurationSeconds(fromMeta);
  }
  const items = Array.isArray(candidate.contenu?.items) ? candidate.contenu!.items! : [];
  const hasContent =
    items.length > 0
    || (typeof candidate.contenu?.script_audio === "string" && candidate.contenu.script_audio.trim().length > 0)
    || (typeof candidate.contenu?.texte === "string" && candidate.contenu.texte.trim().length > 0)
    || Boolean(candidate.metadata?.code);
  // Titre seul ou défaut générique par compétence (ex. EO=150s) : non fiable pour un lot 5/10/15.
  if (!hasContent) {
    return {
      reliable: false,
      reason: "Contenu insuffisant pour calculer la durée (titre seul ou défaut générique ignoré).",
      seconds: null,
    };
  }
  const seconds = computeExerciseDuration({
    competence: candidate.competence,
    format: candidate.format ?? undefined,
    metadata: candidate.metadata,
    contenu: candidate.contenu,
    nombre_ecoutes_max: candidate.nombre_ecoutes_max,
  });
  return classifyHomeworkDurationSeconds(seconds);
}

export type HomeworkProposalDraft = {
  exerciseId: string;
  titre: string;
  competence: string;
  bucket: HomeworkDurationBucket;
  durationMinutes: number;
  durationSeconds: number;
  motif: string;
  certainty: "fondee" | "indicative";
  linkedToPriority: boolean;
  linkedToObservation: boolean;
};

/**
 * Construit des propositions à partir des difficultés observées + priorités.
 * - Sans priorité validée ni résultat exploitable → pas de recommandation « certaine ».
 * - N’oblige pas à produire un devoir par créneau 5/10/15.
 * - Exclut les exercices à durée non fiable.
 */
export function buildHomeworkProposalDrafts(input: {
  bilan: LearnerSessionBilanView;
  catalog: ExerciseDurationCandidate[];
  maxProposals?: number;
}): {
  drafts: HomeworkProposalDraft[];
  excluded: Array<{ exerciseId: string; reason: string }>;
  recommendationMode: "fondee" | "indicative" | "aucune";
  message: string;
} {
  const maxProposals = input.maxProposals ?? 6;
  const excluded: Array<{ exerciseId: string; reason: string }> = [];
  // Pas de seuil inventé : on cible les observations avec aide / non mesurables
  // et les priorités validées non observées — jamais un % → échec implicite.
  const observedWeak = input.bilan.lines.filter(
    (l) =>
      l.observed
      && (l.resultKind === "reussite_avec_aide"
        || l.resultKind === "resultat_non_mesurable"
        || l.resultKind === "tentative_avec_score"),
  );
  const priorityUnobserved = input.bilan.lines.filter(
    (l) => (l.isPriorityPrincipale || l.isPrioritySecondaire) && !l.observed,
  );
  const priorityTargets = [
    input.bilan.competencePrincipale,
    input.bilan.competenceSecondaire,
  ].filter((c): c is ParcoursPrioriteCompetence => !!c);

  const hasPriority = !input.bilan.prioriteMissing;
  const hasExploitable = input.bilan.lines.some((l) => l.observed && l.measurable);

  let recommendationMode: "fondee" | "indicative" | "aucune";
  let message: string;
  if (!hasPriority && !hasExploitable) {
    recommendationMode = "aucune";
    message =
      "Aucune priorité validée et aucun résultat exploitable : pas de recommandation présentée comme certaine.";
  } else if (!hasPriority) {
    recommendationMode = "indicative";
    message =
      "Priorité de parcours manquante : propositions indicatives fondées uniquement sur tes tentatives — à confirmer.";
  } else if (!hasExploitable) {
    recommendationMode = "indicative";
    message =
      "Priorité validée mais aucune tentative exploitable : propositions indicatives sur l’axe prioritaire — non certaines.";
  } else {
    recommendationMode = "fondee";
    message = "Propositions fondées sur tes résultats de séance et tes priorités validées.";
  }

  if (recommendationMode === "aucune") {
    return { drafts: [], excluded, recommendationMode, message };
  }

  const targetCompetences = new Set<string>();
  for (const line of observedWeak) targetCompetences.add(line.competence);
  for (const line of priorityUnobserved) targetCompetences.add(line.competence);
  for (const c of priorityTargets) targetCompetences.add(c);
  if (targetCompetences.size === 0 && hasPriority && principaleOrFirst(input.bilan)) {
    targetCompetences.add(principaleOrFirst(input.bilan)!);
  }

  const drafts: HomeworkProposalDraft[] = [];
  const usedExercises = new Set<string>();

  const ranked = [...input.catalog].sort((a, b) => {
    const aPri = scoreCatalogRelevance(a, targetCompetences, observedWeak, priorityTargets);
    const bPri = scoreCatalogRelevance(b, targetCompetences, observedWeak, priorityTargets);
    return bPri - aPri;
  });

  // Signale d’abord les durées non fiables du catalogue (même hors cible).
  for (const ex of ranked) {
    const durationProbe = resolveExerciseDuration(ex);
    if (!durationProbe.reliable) {
      excluded.push({ exerciseId: ex.exerciseId, reason: durationProbe.reason });
    }
  }

  for (const ex of ranked) {
    if (drafts.length >= maxProposals) break;
    if (!targetCompetences.has(ex.competence) && recommendationMode === "fondee") {
      // En mode fondé, rester sur les compétences ciblées.
      if (targetCompetences.size > 0) continue;
    }
    const duration = resolveExerciseDuration(ex);
    if (!duration.reliable) {
      continue;
    }
    // Éviter de forcer un exercice par créneau : on accepte plusieurs dans le même bucket
    // mais on ne crée pas artificiellement les 3 buckets s’il n’y a pas assez de matière.
    if (usedExercises.has(ex.exerciseId)) continue;
    usedExercises.add(ex.exerciseId);

    const linkedToPriority = priorityTargets.includes(ex.competence as ParcoursPrioriteCompetence);
    const linkedToObservation = observedWeak.some((l) => l.competence === ex.competence);
    drafts.push({
      exerciseId: ex.exerciseId,
      titre: ex.titre,
      competence: ex.competence,
      bucket: duration.bucket,
      durationMinutes: duration.minutesRounded,
      durationSeconds: duration.seconds,
      motif: buildMotif({ linkedToPriority, linkedToObservation, competence: ex.competence, recommendationMode }),
      certainty: recommendationMode === "fondee" ? "fondee" : "indicative",
      linkedToPriority,
      linkedToObservation,
    });
  }

  if (!drafts.length && recommendationMode !== "aucune") {
    return {
      drafts: [],
      excluded,
      recommendationMode: "indicative",
      message:
        message
        + " Aucun exercice du catalogue n’a une durée fiable classable en 5 / 10 / 15 min.",
    };
  }

  return { drafts, excluded, recommendationMode, message };
}

function principaleOrFirst(bilan: LearnerSessionBilanView): string | null {
  return bilan.competencePrincipale ?? bilan.lines[0]?.competence ?? null;
}

function scoreCatalogRelevance(
  ex: ExerciseDurationCandidate,
  targets: Set<string>,
  weak: LearnerBilanLine[],
  priorities: ParcoursPrioriteCompetence[],
): number {
  let score = 0;
  if (targets.has(ex.competence)) score += 3;
  if (priorities[0] === ex.competence) score += 4;
  if (priorities[1] === ex.competence) score += 2;
  if (weak.some((w) => w.competence === ex.competence)) score += 3;
  return score;
}

function buildMotif(input: {
  linkedToPriority: boolean;
  linkedToObservation: boolean;
  competence: string;
  recommendationMode: "fondee" | "indicative";
}): string {
  const parts: string[] = [];
  if (input.linkedToPriority) parts.push(`axe prioritaire ${input.competence}`);
  if (input.linkedToObservation) parts.push(`difficulté observée en ${input.competence}`);
  if (!parts.length) parts.push(`entraînement ${input.competence}`);
  if (input.recommendationMode === "indicative") {
    parts.push("proposition indicative (non certaine)");
  }
  return parts.join(" · ");
}

export function sumSelectedDurationMinutes(
  selected: Array<{ durationMinutes: number }>,
): number {
  return selected.reduce((sum, s) => sum + s.durationMinutes, 0);
}

/**
 * Applique un choix élève de façon idempotente (pas de doublon exercice×élève×séance).
 */
export function applyStudentHomeworkChoices(input: {
  existingChosenExerciseIds: string[];
  newlySelectedExerciseIds: string[];
}): { toCreate: string[]; alreadyChosen: string[]; duplicatesInSelection: string[] } {
  const seen = new Set<string>();
  const duplicatesInSelection: string[] = [];
  for (const id of input.newlySelectedExerciseIds) {
    if (seen.has(id)) duplicatesInSelection.push(id);
    seen.add(id);
  }
  const existing = new Set(input.existingChosenExerciseIds);
  const toCreate: string[] = [];
  const alreadyChosen: string[] = [];
  for (const id of seen) {
    if (existing.has(id)) alreadyChosen.push(id);
    else toCreate.push(id);
  }
  return { toCreate, alreadyChosen, duplicatesInSelection };
}

/** Résout le statut affiché à partir proposition + devoir éventuel. */
export function resolveProposalLifecycle(input: {
  proposalStatus: "proposee" | "choisie" | "retiree";
  devoirStatut?: string | null;
  hasInProgressResult?: boolean;
}): ProposalLifecycleStatus {
  if (input.proposalStatus === "retiree") return "retiree";
  if (input.devoirStatut === "fait" || input.devoirStatut === "arrete") return "terminee";
  if (input.devoirStatut === "en_attente" || input.devoirStatut === "expire") {
    return input.hasInProgressResult ? "commencee" : "choisie";
  }
  if (input.proposalStatus === "choisie") {
    return input.hasInProgressResult ? "commencee" : "choisie";
  }
  return "proposee";
}

export function canStudentAccessProposal(input: {
  viewerEleveId: string;
  proposalEleveId: string;
}): boolean {
  return input.viewerEleveId === input.proposalEleveId;
}

export function lifecycleLabel(status: ProposalLifecycleStatus): string {
  switch (status) {
    case "proposee":
      return "Proposé";
    case "choisie":
      return "Choisi";
    case "commencee":
      return "Commencé";
    case "terminee":
      return "Terminé";
    case "retiree":
      return "Retiré";
  }
}
