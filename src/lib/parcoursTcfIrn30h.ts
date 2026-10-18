/**
 * Lot 3 — Modèle duplicable « TCF IRN 30 h ».
 * 10 séances × 180 min = 1 800 min (30 h), 5 semaines × 2 séances.
 * Semaine dérivée de l’ordre (pas de calendrier ni dates fictives).
 * Thème de séance = titre + notes.theme (distinct de exercices.theme).
 */

export const TCF_IRN_30H_MODEL_CODE = "tcf_irn_30h" as const;
export const TCF_IRN_30H_TITLE = "TCF IRN 30 h";
export const TCF_IRN_30H_SEANCE_MINUTES = 180;
export const TCF_IRN_30H_SEANCE_COUNT = 10;
export const TCF_IRN_30H_TOTAL_MINUTES = TCF_IRN_30H_SEANCE_COUNT * TCF_IRN_30H_SEANCE_MINUTES; // 1800
export const TCF_IRN_30H_TOTAL_HOURS = TCF_IRN_30H_TOTAL_MINUTES / 60; // 30
export const TCF_IRN_30H_WEEKS = 5;

export type TcfIrn30hSeanceSpec = {
  ordre: number;
  semaine: number;
  theme: string;
  titre: string;
  duree_minutes: number;
  objectif_principal: string;
  competences_cibles: string[];
};

/** Thèmes officiels du modèle, dans l’ordre pédagogique. */
export const TCF_IRN_30H_THEMES = [
  "Se présenter et parler de son quotidien",
  "Famille et relations",
  "Horaires et déplacements",
  "Travail et consignes",
  "Logement et cadre de vie",
  "Santé et rendez-vous",
  "Achats et services",
  "Démarches et demandes d’information",
  "Raconter une expérience et donner son avis",
  "Loisirs et projets avec bilan final",
] as const;

/** Semaine = ceil(ordre / 2) — deux séances par semaine, sans dates. */
export function semaineFromOrdre(ordre: number): number {
  if (!Number.isInteger(ordre) || ordre < 1) {
    throw new Error(`ordre invalide: ${ordre}`);
  }
  return Math.ceil(ordre / 2);
}

export function buildTcfIrn30hSeanceNotes(input: {
  theme: string;
  semaine: number;
}): string {
  return JSON.stringify({
    model_code: TCF_IRN_30H_MODEL_CODE,
    theme: input.theme,
    themes: [input.theme],
    semaine: input.semaine,
  });
}

export function parseParcoursSeanceTheme(notes: string | null | undefined): string | null {
  if (!notes?.trim()) return null;
  try {
    const parsed = JSON.parse(notes) as { theme?: unknown; themes?: unknown };
    if (typeof parsed.theme === "string" && parsed.theme.trim()) return parsed.theme.trim();
    if (Array.isArray(parsed.themes) && typeof parsed.themes[0] === "string") {
      return parsed.themes[0].trim() || null;
    }
  } catch {
    return null;
  }
  return null;
}

export function parseParcoursSeanceSemaine(
  notes: string | null | undefined,
  ordre: number,
): number {
  if (notes?.trim()) {
    try {
      const parsed = JSON.parse(notes) as { semaine?: unknown };
      if (typeof parsed.semaine === "number" && Number.isInteger(parsed.semaine) && parsed.semaine >= 1) {
        return parsed.semaine;
      }
    } catch {
      /* repli ordre */
    }
  }
  return semaineFromOrdre(ordre);
}

function objectifForTheme(theme: string, ordre: number): string {
  if (ordre === 10) {
    return `Mobiliser le lexique et les actes de parole liés à « ${theme} », puis réaliser un bilan final des acquis du parcours.`;
  }
  return `Mobiliser le lexique et les actes de parole liés au thème « ${theme} » dans des situations de communication proches du TCF IRN.`;
}

/** Spécification complète des 10 séances du modèle (données pures, hors base). */
export function buildTcfIrn30hSeanceSpecs(): TcfIrn30hSeanceSpec[] {
  return TCF_IRN_30H_THEMES.map((theme, index) => {
    const ordre = index + 1;
    const semaine = semaineFromOrdre(ordre);
    return {
      ordre,
      semaine,
      theme,
      titre: theme,
      duree_minutes: TCF_IRN_30H_SEANCE_MINUTES,
      objectif_principal: objectifForTheme(theme, ordre),
      competences_cibles: ["CO", "CE", "EO", "EE"],
    };
  });
}

export function assertTcfIrn30hModelIntegrity(seances: TcfIrn30hSeanceSpec[]): void {
  if (seances.length !== TCF_IRN_30H_SEANCE_COUNT) {
    throw new Error(`Attendu ${TCF_IRN_30H_SEANCE_COUNT} séances, reçu ${seances.length}`);
  }
  const total = seances.reduce((sum, s) => sum + s.duree_minutes, 0);
  if (total !== TCF_IRN_30H_TOTAL_MINUTES) {
    throw new Error(`Total minutes attendu ${TCF_IRN_30H_TOTAL_MINUTES}, reçu ${total}`);
  }
  for (let i = 0; i < seances.length; i++) {
    const s = seances[i];
    if (s.ordre !== i + 1) throw new Error(`Ordre incorrect à l’index ${i}`);
    if (s.theme !== TCF_IRN_30H_THEMES[i]) throw new Error(`Thème incorrect à l’ordre ${s.ordre}`);
    if (s.duree_minutes !== TCF_IRN_30H_SEANCE_MINUTES) {
      throw new Error(`Durée incorrecte à l’ordre ${s.ordre}`);
    }
    if (s.semaine !== semaineFromOrdre(s.ordre)) {
      throw new Error(`Semaine incorrecte à l’ordre ${s.ordre}`);
    }
  }
  const weeks = new Set(seances.map((s) => s.semaine));
  if (weeks.size !== TCF_IRN_30H_WEEKS) {
    throw new Error(`Attendu ${TCF_IRN_30H_WEEKS} semaines, reçu ${weeks.size}`);
  }
  for (let w = 1; w <= TCF_IRN_30H_WEEKS; w++) {
    const inWeek = seances.filter((s) => s.semaine === w);
    if (inWeek.length !== 2) throw new Error(`Semaine ${w} doit contenir 2 séances`);
  }
}

export type ParcoursSeanceRowLike = {
  ordre: number;
  titre: string;
  objectif_principal: string | null;
  competences_cibles: string[];
  duree_minutes: number;
  nb_exercices_suggeres?: number;
  exercices_total?: number | null;
  notes?: string | null;
  statut?: string;
  session_id?: string | null;
};

export type ParcoursRowLike = {
  id: string;
  titre: string;
  description: string | null;
  niveau_depart: string;
  niveau_cible: string;
  heures_totales_prevues: number;
  nb_seances_prevues: number;
  variante_plan?: string | null;
  type_demarche?: string | null;
  is_template: boolean;
  group_id?: string | null;
  statut?: string;
};

/** Lignes à insérer pour matérialiser le modèle (sans id, sans session liée). */
export function buildTcfIrn30hParcoursSeanceInserts(parcoursId: string): Array<{
  parcours_id: string;
  ordre: number;
  titre: string;
  objectif_principal: string;
  competences_cibles: string[];
  duree_minutes: number;
  nb_exercices_suggeres: number;
  exercices_total: number;
  statut: string;
  notes: string;
}> {
  return buildTcfIrn30hSeanceSpecs().map((s) => ({
    parcours_id: parcoursId,
    ordre: s.ordre,
    titre: s.titre,
    objectif_principal: s.objectif_principal,
    competences_cibles: s.competences_cibles,
    duree_minutes: s.duree_minutes,
    nb_exercices_suggeres: 0,
    exercices_total: 0,
    statut: "prevu",
    notes: buildTcfIrn30hSeanceNotes({ theme: s.theme, semaine: s.semaine }),
  }));
}

export function buildTcfIrn30hParcoursInsert(formateurId: string, options?: {
  groupId?: string | null;
  asTemplate?: boolean;
  niveauDepart?: string;
  niveauCible?: string;
}): {
  formateur_id: string;
  group_id: string | null;
  titre: string;
  description: string;
  niveau_depart: string;
  niveau_cible: string;
  heures_totales_prevues: number;
  nb_seances_prevues: number;
  is_template: boolean;
  statut: string;
  type_demarche: string;
  variante_plan: string;
} {
  const asTemplate = options?.asTemplate ?? true;
  return {
    formateur_id: formateurId,
    group_id: asTemplate ? null : (options?.groupId ?? null),
    titre: TCF_IRN_30H_TITLE,
    description:
      `Modèle ${TCF_IRN_30H_MODEL_CODE} : 10 séances de 3 h (30 h), 5 semaines × 2 séances. `
      + "Activités à sélectionner par le formateur. Les priorités individuelles (Lot 2) se définissent après attribution à un groupe.",
    niveau_depart: options?.niveauDepart ?? "A1",
    niveau_cible: options?.niveauCible ?? "A2",
    heures_totales_prevues: TCF_IRN_30H_TOTAL_HOURS,
    nb_seances_prevues: TCF_IRN_30H_SEANCE_COUNT,
    is_template: asTemplate,
    statut: asTemplate ? "template" : "brouillon",
    type_demarche: "titre_sejour",
    // Compatible contrainte actuelle enrichi|civique — code modèle dans description + notes séances.
    variante_plan: "enrichi",
  };
}

/**
 * Duplication pure : nouveau parcours indépendant.
 * - copie thèmes (notes) et durées
 * - ne lie pas session_id
 * - ne copie jamais group_id ni priorités Lot 2 (attachées eleve×parcours source)
 */
export function buildDuplicatedParcoursPayload(input: {
  source: ParcoursRowLike;
  seances: ParcoursSeanceRowLike[];
  formateurId: string;
  titreSuffix?: string;
}): {
  parcours: {
    formateur_id: string;
    group_id: null;
    titre: string;
    description: string | null;
    niveau_depart: string;
    niveau_cible: string;
    heures_totales_prevues: number;
    nb_seances_prevues: number;
    variante_plan: string;
    type_demarche: string | null;
    is_template: false;
    statut: "brouillon";
  };
  seances: Array<{
    ordre: number;
    titre: string;
    objectif_principal: string | null;
    competences_cibles: string[];
    duree_minutes: number;
    nb_exercices_suggeres: number;
    exercices_total: number;
    statut: "prevu";
    notes: string | null;
  }>;
  /** Garantie Lot 2 : aucune priorité n’est incluse dans la copie. */
  prioritesCopiees: [];
  sourceParcoursId: string;
} {
  const suffix = input.titreSuffix ?? " (copie)";
  return {
    sourceParcoursId: input.source.id,
    prioritesCopiees: [],
    parcours: {
      formateur_id: input.formateurId,
      group_id: null,
      titre: `${input.source.titre}${suffix}`,
      description: input.source.description,
      niveau_depart: input.source.niveau_depart,
      niveau_cible: input.source.niveau_cible,
      heures_totales_prevues: input.source.heures_totales_prevues,
      nb_seances_prevues: input.source.nb_seances_prevues,
      variante_plan: input.source.variante_plan ?? "enrichi",
      type_demarche: input.source.type_demarche ?? null,
      is_template: false,
      statut: "brouillon",
    },
    seances: [...input.seances]
      .sort((a, b) => a.ordre - b.ordre)
      .map((s) => ({
        ordre: s.ordre,
        titre: s.titre,
        objectif_principal: s.objectif_principal,
        competences_cibles: [...(s.competences_cibles ?? [])],
        duree_minutes: s.duree_minutes,
        nb_exercices_suggeres: s.nb_exercices_suggeres ?? 0,
        exercices_total: s.exercices_total ?? 0,
        statut: "prevu" as const,
        notes: s.notes ?? null,
      })),
  };
}

/** Vérifie qu’une duplication n’altère pas le modèle source ni d’éventuelles priorités. */
export function assertDuplicationPreservesSource(input: {
  sourceBefore: ParcoursRowLike;
  sourceSeancesBefore: ParcoursSeanceRowLike[];
  sourceAfter: ParcoursRowLike;
  sourceSeancesAfter: ParcoursSeanceRowLike[];
  lot2PrioritesBefore: ReadonlyArray<{ parcours_id: string; eleve_id: string }>;
  lot2PrioritesAfter: ReadonlyArray<{ parcours_id: string; eleve_id: string }>;
}): void {
  if (input.sourceBefore.id !== input.sourceAfter.id) {
    throw new Error("L’id du modèle source a changé");
  }
  if (input.sourceBefore.titre !== input.sourceAfter.titre) {
    throw new Error("Le titre du modèle source a été altéré");
  }
  if (input.sourceSeancesBefore.length !== input.sourceSeancesAfter.length) {
    throw new Error("Le nombre de séances du modèle source a changé");
  }
  for (let i = 0; i < input.sourceSeancesBefore.length; i++) {
    const a = input.sourceSeancesBefore[i];
    const b = input.sourceSeancesAfter[i];
    if (a.titre !== b.titre || a.duree_minutes !== b.duree_minutes || a.notes !== b.notes) {
      throw new Error(`Séance source ${a.ordre} altérée après duplication`);
    }
  }
  if (JSON.stringify(input.lot2PrioritesBefore) !== JSON.stringify(input.lot2PrioritesAfter)) {
    throw new Error("Les priorités Lot 2 ont été altérées par la duplication");
  }
}

export function groupSeancesByWeek<T extends { ordre: number; notes?: string | null }>(
  seances: T[],
): Map<number, T[]> {
  const map = new Map<number, T[]>();
  for (const s of [...seances].sort((a, b) => a.ordre - b.ordre)) {
    const week = parseParcoursSeanceSemaine(s.notes, s.ordre);
    const list = map.get(week) ?? [];
    list.push(s);
    map.set(week, list);
  }
  return map;
}
