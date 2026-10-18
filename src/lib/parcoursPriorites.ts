/**
 * Lot 2 — Priorités pédagogiques individuelles (élève × parcours).
 *
 * Suggestions : dérivées du positionnement (taux / niveaux relatifs), jamais
 * présentées comme décision tant que le formateur n’a pas validé.
 * Les priorités validées sont stables ; un signal collectif d’avancement
 * ne les modifie pas.
 */

export const PARCOURS_PRIORITE_COMPETENCES = ["CO", "CE", "EO", "EE"] as const;
export type ParcoursPrioriteCompetence = (typeof PARCOURS_PRIORITE_COMPETENCES)[number];

export type PrioriteValidationState = "non_renseignee" | "proposition" | "validee";

export type PositioningSnapshot = {
  eleveId: string;
  niveauDepart?: string | null;
  niveauVise?: string | null;
  niveauCo?: string | null;
  niveauCe?: string | null;
  niveauEe?: string | null;
  niveauEo?: string | null;
  tauxCo?: number | null;
  tauxCe?: number | null;
  tauxEe?: number | null;
  tauxEo?: number | null;
};

export type PrioriteSuggestion = {
  state: "proposition";
  competencePrincipale: ParcoursPrioriteCompetence;
  competenceSecondaire: ParcoursPrioriteCompetence | null;
  objectifPrincipal: string;
  objectifSecondaire: string | null;
  niveauDepart: string | null;
  niveauVise: string | null;
  raisons: string[];
  /** Données brutes motivant la proposition (affichage formateur). */
  preuves: Array<{ competence: ParcoursPrioriteCompetence; taux: number | null; niveau: string | null }>;
};

export type PrioriteValidee = {
  state: "validee";
  id?: string;
  parcoursId: string;
  eleveId: string;
  competencePrincipale: ParcoursPrioriteCompetence;
  competenceSecondaire: ParcoursPrioriteCompetence | null;
  objectifPrincipal: string;
  objectifSecondaire: string | null;
  niveauDepart: string | null;
  niveauVise: string | null;
  validatedAt: string;
  validatedBy: string;
};

export type PrioriteHistoriqueEntry = {
  competencePrincipale: ParcoursPrioriteCompetence;
  competenceSecondaire: ParcoursPrioriteCompetence | null;
  objectifPrincipal: string;
  objectifSecondaire: string | null;
  niveauDepart: string | null;
  niveauVise: string | null;
  validatedAt: string;
  validatedBy: string;
  archivedAt: string;
  archivedBy: string;
  motifModification: string | null;
};

const OBJECTIFS_OBSERVABLES: Record<ParcoursPrioriteCompetence, (niveau: string | null) => string> = {
  CO: (n) =>
    `Identifier et reformuler l’information principale d’un message oral court${n ? ` (niveau ${n})` : ""} en justifiant sa réponse par un indice audible.`,
  CE: (n) =>
    `Repérer dans un texte court${n ? ` adapté au niveau ${n}` : ""} une information explicite et une information implicite, puis les reformuler par écrit.`,
  EO: (n) =>
    `Produire à l’oral une prise de parole structurée${n ? ` (niveau ${n})` : ""} d’au moins 30 secondes avec début, développement et clôture.`,
  EE: (n) =>
    `Rédiger un message écrit cohérent${n ? ` (niveau ${n})` : ""} de longueur minimale attendue, avec enchaînement clair des idées et correction ciblée des accords.`,
};

const VAGUE_OBJECTIVE_PATTERNS = [
  /^am[ée]liorer\b/i,
  /^travailler\b/i,
  /^progresser\b/i,
  /^renforcer\s+l['’]?oral/i,
  /^renforcer\s+l['’]?[ée]crit/i,
];

export function isParcoursPrioriteCompetence(value: unknown): value is ParcoursPrioriteCompetence {
  return typeof value === "string"
    && (PARCOURS_PRIORITE_COMPETENCES as readonly string[]).includes(value);
}

export function isObservableObjective(text: string | null | undefined): boolean {
  const t = (text ?? "").trim();
  if (t.length < 12) return false;
  return !VAGUE_OBJECTIVE_PATTERNS.some((re) => re.test(t));
}

function tauxFor(snapshot: PositioningSnapshot, c: ParcoursPrioriteCompetence): number | null {
  const map = {
    CO: snapshot.tauxCo,
    CE: snapshot.tauxCe,
    EO: snapshot.tauxEo,
    EE: snapshot.tauxEe,
  } as const;
  const v = map[c];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function niveauFor(snapshot: PositioningSnapshot, c: ParcoursPrioriteCompetence): string | null {
  const map = {
    CO: snapshot.niveauCo,
    CE: snapshot.niveauCe,
    EO: snapshot.niveauEo,
    EE: snapshot.niveauEe,
  } as const;
  const v = map[c];
  return typeof v === "string" && v.trim() ? v.trim() : null;
}

/**
 * Suggestion non validée à partir du positionnement relatif.
 * Règle : classer CO/CE/EO/EE par taux de réussite croissant (le plus bas = principale).
 * Sans taux : ordre alphabétique stable + mention « données insuffisantes ».
 * Ne crée aucune écriture en base ; ne prétend pas à un seuil TCF officiel.
 */
export function suggestPrioritesFromPositioning(snapshot: PositioningSnapshot): PrioriteSuggestion {
  const preuves = PARCOURS_PRIORITE_COMPETENCES.map((competence) => ({
    competence,
    taux: tauxFor(snapshot, competence),
    niveau: niveauFor(snapshot, competence),
  }));

  const ranked = [...preuves].sort((a, b) => {
    if (a.taux === null && b.taux === null) return a.competence.localeCompare(b.competence);
    if (a.taux === null) return 1;
    if (b.taux === null) return -1;
    if (a.taux !== b.taux) return a.taux - b.taux;
    return a.competence.localeCompare(b.competence);
  });

  const withRates = ranked.filter((p) => p.taux !== null);
  const principale = (withRates[0] ?? ranked[0]).competence;
  let secondaire: ParcoursPrioriteCompetence | null = null;
  if (withRates.length >= 2) {
    secondaire = withRates[1].competence;
  } else if (ranked.length >= 2 && ranked[1].competence !== principale) {
    // Secondaire proposée seulement s’il existe une autre compétence ; le formateur peut la vider.
    secondaire = ranked.find((p) => p.competence !== principale)?.competence ?? null;
  }

  const raisons: string[] = [];
  const pPreuve = preuves.find((p) => p.competence === principale)!;
  if (pPreuve.taux !== null) {
    raisons.push(
      `Compétence principale proposée : ${principale} — taux de réussite le plus bas parmi CO/CE/EO/EE (${Math.round(pPreuve.taux)}%).`,
    );
  } else {
    raisons.push(
      `Compétence principale proposée : ${principale} — données de taux insuffisantes ; classement de repli (ordre stable), à confirmer.`,
    );
  }
  if (secondaire) {
    const sPreuve = preuves.find((p) => p.competence === secondaire)!;
    if (sPreuve.taux !== null) {
      raisons.push(
        `Compétence secondaire proposée : ${secondaire} (${Math.round(sPreuve.taux)}%) — deuxième axe relatif ; facultative.`,
      );
    } else {
      raisons.push(`Compétence secondaire proposée : ${secondaire} — facultative ; le formateur peut la laisser vide.`);
    }
  } else {
    raisons.push("Aucune secondaire proposée : un seul axe suffit tant que le formateur n’en valide pas un second.");
  }
  raisons.push("Suggestion uniquement — aucune décision pédagogique tant que le formateur n’a pas validé.");

  const niveauDepart = snapshot.niveauDepart?.trim() || pPreuve.niveau || null;
  const niveauVise = snapshot.niveauVise?.trim() || null;

  return {
    state: "proposition",
    competencePrincipale: principale,
    competenceSecondaire: secondaire,
    objectifPrincipal: OBJECTIFS_OBSERVABLES[principale](niveauDepart),
    objectifSecondaire: secondaire ? OBJECTIFS_OBSERVABLES[secondaire](niveauFor(snapshot, secondaire)) : null,
    niveauDepart,
    niveauVise,
    raisons,
    preuves,
  };
}

/** État affiché : validée / proposition (jamais appliquée) / non renseignée. */
export function resolvePrioriteState(input: {
  validated: PrioriteValidee | null | undefined;
  showSuggestion: boolean;
}): PrioriteValidationState {
  if (input.validated) return "validee";
  if (input.showSuggestion) return "proposition";
  return "non_renseignee";
}

export function prioriteStateLabel(state: PrioriteValidationState): string {
  switch (state) {
    case "validee":
      return "Priorités validées";
    case "proposition":
      return "Proposition (non validée)";
    default:
      return "Priorités non renseignées";
  }
}

/**
 * Accès formateur (logique pure pour tests) :
 * propriétaire du parcours + élève membre du groupe du parcours (si group_id).
 */
export function canManageParcoursPriorite(access: {
  formateurId: string | null | undefined;
  parcoursFormateurId: string | null | undefined;
  parcoursGroupId: string | null | undefined;
  eleveId: string;
  groupMemberIds: string[];
}): boolean {
  if (!access.formateurId || !access.parcoursFormateurId) return false;
  if (access.formateurId !== access.parcoursFormateurId) return false;
  if (!access.parcoursGroupId) return false;
  return access.groupMemberIds.includes(access.eleveId);
}

export type UpsertPrioriteInput = {
  parcoursId: string;
  eleveId: string;
  competencePrincipale: ParcoursPrioriteCompetence;
  competenceSecondaire: ParcoursPrioriteCompetence | null;
  objectifPrincipal: string;
  objectifSecondaire: string | null;
  niveauDepart: string | null;
  niveauVise: string | null;
  motifModification?: string | null;
};

export function validatePrioriteInput(input: UpsertPrioriteInput): { ok: true } | { ok: false; error: string } {
  if (!isParcoursPrioriteCompetence(input.competencePrincipale)) {
    return { ok: false, error: "Compétence principale invalide (CO, CE, EO ou EE)." };
  }
  if (
    input.competenceSecondaire !== null
    && !isParcoursPrioriteCompetence(input.competenceSecondaire)
  ) {
    return { ok: false, error: "Compétence secondaire invalide." };
  }
  if (input.competenceSecondaire === input.competencePrincipale) {
    return { ok: false, error: "La secondaire doit différer de la principale." };
  }
  if (!isObservableObjective(input.objectifPrincipal)) {
    return {
      ok: false,
      error: "L’objectif principal doit être observable (éviter « améliorer l’oral / travailler l’écrit »).",
    };
  }
  if (
    input.competenceSecondaire
    && input.objectifSecondaire
    && !isObservableObjective(input.objectifSecondaire)
  ) {
    return { ok: false, error: "L’objectif secondaire doit être observable." };
  }
  return { ok: true };
}

/**
 * Applique une modification : archive l’ancienne valeur puis remplace.
 * Pure — pour tests d’historique ; la persistance passe par l’RPC SQL.
 */
export function applyPrioriteModification(input: {
  current: PrioriteValidee | null;
  next: UpsertPrioriteInput;
  actorId: string;
  atIso: string;
  motif?: string | null;
}): {
  validated: PrioriteValidee;
  historyAppend: PrioriteHistoriqueEntry | null;
} {
  const check = validatePrioriteInput(input.next);
  if (!check.ok) throw new Error(check.error);

  const historyAppend: PrioriteHistoriqueEntry | null = input.current
    ? {
      competencePrincipale: input.current.competencePrincipale,
      competenceSecondaire: input.current.competenceSecondaire,
      objectifPrincipal: input.current.objectifPrincipal,
      objectifSecondaire: input.current.objectifSecondaire,
      niveauDepart: input.current.niveauDepart,
      niveauVise: input.current.niveauVise,
      validatedAt: input.current.validatedAt,
      validatedBy: input.current.validatedBy,
      archivedAt: input.atIso,
      archivedBy: input.actorId,
      motifModification: input.motif ?? null,
    }
    : null;

  return {
    validated: {
      state: "validee",
      id: input.current?.id,
      parcoursId: input.next.parcoursId,
      eleveId: input.next.eleveId,
      competencePrincipale: input.next.competencePrincipale,
      competenceSecondaire: input.next.competenceSecondaire,
      objectifPrincipal: input.next.objectifPrincipal.trim(),
      objectifSecondaire: input.next.objectifSecondaire?.trim() || null,
      niveauDepart: input.next.niveauDepart,
      niveauVise: input.next.niveauVise,
      validatedAt: input.atIso,
      validatedBy: input.actorId,
    },
    historyAppend,
  };
}

/**
 * Un curseur / signal d’avancement collectif ne doit jamais muter les priorités.
 * Retourne la priorité inchangée (identité) pour les tests de non-régression.
 */
export function applyGroupProgressSignalToPriorite(
  validated: PrioriteValidee | null,
  _groupProgressByCompetence: Record<string, number>,
): PrioriteValidee | null {
  return validated;
}

/**
 * Suggestion de révision à partir d’observations de séance — n’écrit pas la priorité.
 */
export function suggestRevisionFromSessionObservations(input: {
  validated: PrioriteValidee | null;
  observedWeakCompetences: ParcoursPrioriteCompetence[];
}): { kind: "aucune" } | { kind: "suggestion_revision"; message: string; competence: ParcoursPrioriteCompetence } {
  if (!input.validated || !input.observedWeakCompetences.length) {
    return { kind: "aucune" };
  }
  const other = input.observedWeakCompetences.find(
    (c) => c !== input.validated!.competencePrincipale,
  );
  if (!other) return { kind: "aucune" };
  return {
    kind: "suggestion_revision",
    competence: other,
    message:
      `Observation de séance : difficultés marquées en ${other}. `
      + `Suggestion de révision éventuelle — la priorité validée (${input.validated.competencePrincipale}) reste inchangée tant que le formateur ne la modifie pas.`,
  };
}

export function mapDbRowToPrioriteValidee(row: {
  id: string;
  parcours_id: string;
  eleve_id: string;
  competence_principale: string;
  competence_secondaire: string | null;
  objectif_principal: string;
  objectif_secondaire: string | null;
  niveau_depart: string | null;
  niveau_vise: string | null;
  validated_at: string;
  validated_by: string;
}): PrioriteValidee | null {
  if (!isParcoursPrioriteCompetence(row.competence_principale)) return null;
  const secondaire = row.competence_secondaire;
  return {
    state: "validee",
    id: row.id,
    parcoursId: row.parcours_id,
    eleveId: row.eleve_id,
    competencePrincipale: row.competence_principale,
    competenceSecondaire: isParcoursPrioriteCompetence(secondaire) ? secondaire : null,
    objectifPrincipal: row.objectif_principal,
    objectifSecondaire: row.objectif_secondaire,
    niveauDepart: row.niveau_depart,
    niveauVise: row.niveau_vise,
    validatedAt: row.validated_at,
    validatedBy: row.validated_by,
  };
}

/** Repli routeur explicite quand aucune priorité validée n’existe. */
export const ROUTER_FALLBACK_SANS_PRIORITE = "fallback_sans_priorite_parcours" as const;
