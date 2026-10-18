import { describe, expect, it } from "vitest";
import { routeExercises } from "@/services/ExerciseRouter";
import {
  applyGroupProgressSignalToPriorite,
  applyPrioriteModification,
  canManageParcoursPriorite,
  isObservableObjective,
  prioriteStateLabel,
  resolvePrioriteState,
  ROUTER_FALLBACK_SANS_PRIORITE,
  suggestPrioritesFromPositioning,
  suggestRevisionFromSessionObservations,
  validatePrioriteInput,
  type PrioriteValidee,
} from "@/lib/parcoursPriorites";

const PARCOURS = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeee0001";
const FORMATEUR = "10000000-0000-4000-8000-000000000099";
const LEARNER_A = "10000000-0000-4000-8000-000000000001";
const LEARNER_B = "10000000-0000-4000-8000-000000000002";
const STRANGER = "10000000-0000-4000-8000-000000000003";

function validated(
  eleveId: string,
  principale: "CO" | "CE" | "EO" | "EE",
  secondaire: "CO" | "CE" | "EO" | "EE" | null = null,
): PrioriteValidee {
  return {
    state: "validee",
    id: `prio-${eleveId}`,
    parcoursId: PARCOURS,
    eleveId,
    competencePrincipale: principale,
    competenceSecondaire: secondaire,
    objectifPrincipal: "Identifier et reformuler l’information principale d’un message oral court.",
    objectifSecondaire: secondaire
      ? "Repérer dans un texte court une information explicite et la reformuler par écrit."
      : null,
    niveauDepart: "A2",
    niveauVise: "B1",
    validatedAt: "2026-10-01T10:00:00.000Z",
    validatedBy: FORMATEUR,
  };
}

describe("Lot 2 — priorités individuelles élève × parcours", () => {
  it("deux élèves du même groupe peuvent avoir des priorités différentes", () => {
    const a = validated(LEARNER_A, "CO", "CE");
    const b = validated(LEARNER_B, "EE", null);
    expect(a.competencePrincipale).not.toBe(b.competencePrincipale);
    expect(b.competenceSecondaire).toBeNull();

    const recs = routeExercises([
      {
        id: LEARNER_A,
        name: "A",
        validatedPriority: { competencePrincipale: a.competencePrincipale },
        results: [{ competence: "EE", score: 20 }],
      },
      {
        id: LEARNER_B,
        name: "B",
        validatedPriority: { competencePrincipale: b.competencePrincipale },
        results: [{ competence: "CO", score: 20 }],
      },
    ]);
    expect(recs.find((r) => r.eleveId === LEARNER_A)?.competence).toBe("CO");
    expect(recs.find((r) => r.eleveId === LEARNER_B)?.competence).toBe("EE");
  });

  it("validation, modification et historique conservent les valeurs antérieures", () => {
    const first = applyPrioriteModification({
      current: null,
      next: {
        parcoursId: PARCOURS,
        eleveId: LEARNER_A,
        competencePrincipale: "CO",
        competenceSecondaire: "CE",
        objectifPrincipal: "Identifier et reformuler l’information principale d’un message oral.",
        objectifSecondaire: "Repérer une information explicite dans un texte court et la reformuler.",
        niveauDepart: "A2",
        niveauVise: "B1",
      },
      actorId: FORMATEUR,
      atIso: "2026-10-01T10:00:00.000Z",
    });
    expect(first.historyAppend).toBeNull();
    expect(first.validated.competencePrincipale).toBe("CO");

    const second = applyPrioriteModification({
      current: first.validated,
      next: {
        parcoursId: PARCOURS,
        eleveId: LEARNER_A,
        competencePrincipale: "EO",
        competenceSecondaire: null,
        objectifPrincipal: "Produire à l’oral une prise de parole structurée d’au moins 30 secondes.",
        objectifSecondaire: null,
        niveauDepart: "A2",
        niveauVise: "B1",
      },
      actorId: FORMATEUR,
      atIso: "2026-10-09T12:00:00.000Z",
      motif: "Réorientation formateur",
    });
    expect(second.historyAppend?.competencePrincipale).toBe("CO");
    expect(second.historyAppend?.competenceSecondaire).toBe("CE");
    expect(second.historyAppend?.motifModification).toBe("Réorientation formateur");
    expect(second.validated.competencePrincipale).toBe("EO");
    expect(second.validated.competenceSecondaire).toBeNull();
  });

  it("accepte une secondaire laissée vide", () => {
    const check = validatePrioriteInput({
      parcoursId: PARCOURS,
      eleveId: LEARNER_A,
      competencePrincipale: "CE",
      competenceSecondaire: null,
      objectifPrincipal: "Repérer dans un texte court une information explicite et une implicite.",
      objectifSecondaire: null,
      niveauDepart: "A1",
      niveauVise: "A2",
    });
    expect(check.ok).toBe(true);
    const suggestion = suggestPrioritesFromPositioning({
      eleveId: LEARNER_A,
      tauxCo: 80,
      tauxCe: 40,
      tauxEo: 70,
      tauxEe: 75,
    });
    // Formateur peut vider la secondaire même si proposée
    expect(suggestion.competenceSecondaire).not.toBeNull();
    const emptied = applyPrioriteModification({
      current: null,
      next: {
        parcoursId: PARCOURS,
        eleveId: LEARNER_A,
        competencePrincipale: suggestion.competencePrincipale,
        competenceSecondaire: null,
        objectifPrincipal: suggestion.objectifPrincipal,
        objectifSecondaire: null,
        niveauDepart: "A1",
        niveauVise: "A2",
      },
      actorId: FORMATEUR,
      atIso: "2026-10-09T12:00:00.000Z",
    });
    expect(emptied.validated.competenceSecondaire).toBeNull();
  });

  it("affiche une proposition sans validation et ne l’applique pas au routeur", () => {
    const suggestion = suggestPrioritesFromPositioning({
      eleveId: LEARNER_A,
      tauxCo: 30,
      tauxCe: 90,
      tauxEo: 80,
      tauxEe: 85,
      niveauCo: "A1",
      niveauDepart: "A1",
      niveauVise: "B1",
    });
    expect(suggestion.state).toBe("proposition");
    expect(suggestion.competencePrincipale).toBe("CO");
    expect(suggestion.raisons.some((r) => /Suggestion uniquement/i.test(r))).toBe(true);
    expect(resolvePrioriteState({ validated: null, showSuggestion: true })).toBe("proposition");
    expect(prioriteStateLabel("proposition")).toMatch(/non validée/i);

    // Sans validation → routeur en repli, pas la proposition
    const [rec] = routeExercises([
      {
        id: LEARNER_A,
        name: "A",
        validatedPriority: null,
        results: [{ competence: "EE", score: 10 }],
      },
    ]);
    expect(rec.competenceSource).toBe(ROUTER_FALLBACK_SANS_PRIORITE);
    expect(rec.competence).toBe("EE");
    expect(rec.motif).toContain(ROUTER_FALLBACK_SANS_PRIORITE);
  });

  it("garde la priorité stable malgré un signal collectif d’avancement différent", () => {
    const prio = validated(LEARNER_A, "EO", "CE");
    const after = applyGroupProgressSignalToPriorite(prio, { CO: 100, CE: 100, EO: 0, EE: 100 });
    expect(after).toEqual(prio);
    expect(after?.competencePrincipale).toBe("EO");

    const [rec] = routeExercises([
      {
        id: LEARNER_A,
        name: "A",
        validatedPriority: {
          competencePrincipale: prio.competencePrincipale,
          competenceSecondaire: prio.competenceSecondaire,
        },
        // Scores récents faibles ailleurs — ne doivent pas écraser la priorité validée
        results: [
          { competence: "CO", score: 15 },
          { competence: "CE", score: 20 },
        ],
      },
    ], { competencesCibles: ["CO", "CE"] });
    expect(rec.competence).toBe("EO");
    expect(rec.competenceSource).toBe("priorite_validee");
  });

  it("parcours ancien sans priorité : repli explicite, sans inventer de valeur", () => {
    expect(resolvePrioriteState({ validated: null, showSuggestion: false })).toBe("non_renseignee");
    const [rec] = routeExercises([{ id: LEARNER_A, name: "A" }]);
    expect(rec.competenceSource).toBe(ROUTER_FALLBACK_SANS_PRIORITE);
    expect(rec.motif).toContain(ROUTER_FALLBACK_SANS_PRIORITE);
  });

  it("interdit l’accès à un parcours non autorisé", () => {
    expect(
      canManageParcoursPriorite({
        formateurId: FORMATEUR,
        parcoursFormateurId: FORMATEUR,
        parcoursGroupId: "group-1",
        eleveId: LEARNER_A,
        groupMemberIds: [LEARNER_A, LEARNER_B],
      }),
    ).toBe(true);

    expect(
      canManageParcoursPriorite({
        formateurId: STRANGER,
        parcoursFormateurId: FORMATEUR,
        parcoursGroupId: "group-1",
        eleveId: LEARNER_A,
        groupMemberIds: [LEARNER_A],
      }),
    ).toBe(false);

    expect(
      canManageParcoursPriorite({
        formateurId: FORMATEUR,
        parcoursFormateurId: FORMATEUR,
        parcoursGroupId: "group-1",
        eleveId: STRANGER,
        groupMemberIds: [LEARNER_A, LEARNER_B],
      }),
    ).toBe(false);
  });

  it("refuse les objectifs vagues et propose des objectifs observables", () => {
    expect(isObservableObjective("améliorer l’oral")).toBe(false);
    expect(isObservableObjective("travailler l’écrit")).toBe(false);
    const suggestion = suggestPrioritesFromPositioning({
      eleveId: LEARNER_A,
      tauxEo: 25,
      tauxCo: 80,
      tauxCe: 70,
      tauxEe: 75,
    });
    expect(isObservableObjective(suggestion.objectifPrincipal)).toBe(true);
  });

  it("les observations de séance suggèrent une révision sans changer la priorité", () => {
    const prio = validated(LEARNER_A, "CO");
    const rev = suggestRevisionFromSessionObservations({
      validated: prio,
      observedWeakCompetences: ["EE"],
    });
    expect(rev.kind).toBe("suggestion_revision");
    if (rev.kind === "suggestion_revision") {
      expect(rev.competence).toBe("EE");
      expect(rev.message).toMatch(/reste inchangée/);
    }
    expect(prio.competencePrincipale).toBe("CO");
  });
});
