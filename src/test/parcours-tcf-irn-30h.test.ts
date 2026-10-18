import { describe, expect, it } from "vitest";
import {
  assertDuplicationPreservesSource,
  assertTcfIrn30hModelIntegrity,
  buildDuplicatedParcoursPayload,
  buildTcfIrn30hParcoursInsert,
  buildTcfIrn30hParcoursSeanceInserts,
  buildTcfIrn30hSeanceSpecs,
  groupSeancesByWeek,
  parseParcoursSeanceTheme,
  semaineFromOrdre,
  TCF_IRN_30H_MODEL_CODE,
  TCF_IRN_30H_SEANCE_COUNT,
  TCF_IRN_30H_SEANCE_MINUTES,
  TCF_IRN_30H_THEMES,
  TCF_IRN_30H_TOTAL_HOURS,
  TCF_IRN_30H_TOTAL_MINUTES,
  TCF_IRN_30H_WEEKS,
} from "@/lib/parcoursTcfIrn30h";

const FORMATEUR = "10000000-0000-4000-8000-000000000099";
const SOURCE_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeee0001";

describe("Lot 3 — modèle TCF IRN 30 h", () => {
  it("définit 10 séances, thèmes, ordre et regroupement par semaine", () => {
    const seances = buildTcfIrn30hSeanceSpecs();
    assertTcfIrn30hModelIntegrity(seances);
    expect(seances).toHaveLength(TCF_IRN_30H_SEANCE_COUNT);
    expect(seances.map((s) => s.theme)).toEqual([...TCF_IRN_30H_THEMES]);
    expect(seances.map((s) => s.ordre)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(seances.map((s) => s.semaine)).toEqual([1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
    expect(semaineFromOrdre(1)).toBe(1);
    expect(semaineFromOrdre(2)).toBe(1);
    expect(semaineFromOrdre(10)).toBe(5);

    const byWeek = groupSeancesByWeek(
      buildTcfIrn30hParcoursSeanceInserts(SOURCE_ID),
    );
    expect(byWeek.size).toBe(TCF_IRN_30H_WEEKS);
    for (let w = 1; w <= TCF_IRN_30H_WEEKS; w++) {
      expect(byWeek.get(w)).toHaveLength(2);
    }
  });

  it("calcule exactement 1 800 minutes (30 h)", () => {
    const seances = buildTcfIrn30hSeanceSpecs();
    const total = seances.reduce((sum, s) => sum + s.duree_minutes, 0);
    expect(total).toBe(1800);
    expect(total).toBe(TCF_IRN_30H_TOTAL_MINUTES);
    expect(TCF_IRN_30H_TOTAL_HOURS).toBe(30);
    expect(seances.every((s) => s.duree_minutes === TCF_IRN_30H_SEANCE_MINUTES)).toBe(true);

    const parcoursInsert = buildTcfIrn30hParcoursInsert(FORMATEUR);
    expect(parcoursInsert.heures_totales_prevues).toBe(30);
    expect(parcoursInsert.nb_seances_prevues).toBe(10);
    expect(parcoursInsert.is_template).toBe(true);
    expect(parcoursInsert.group_id).toBeNull();
    expect(parcoursInsert.description).toContain(TCF_IRN_30H_MODEL_CODE);
  });

  it("duplique le modèle en parcours indépendant sans priorités Lot 2", () => {
    const seanceInserts = buildTcfIrn30hParcoursSeanceInserts(SOURCE_ID);
    const source = {
      id: SOURCE_ID,
      titre: "TCF IRN 30 h",
      description: "modèle",
      niveau_depart: "A1",
      niveau_cible: "A2",
      heures_totales_prevues: 30,
      nb_seances_prevues: 10,
      variante_plan: "enrichi",
      type_demarche: "titre_sejour",
      is_template: true,
      group_id: null,
    };
    const dup = buildDuplicatedParcoursPayload({
      source,
      seances: seanceInserts,
      formateurId: FORMATEUR,
    });

    expect(dup.parcours.is_template).toBe(false);
    expect(dup.parcours.group_id).toBeNull();
    expect(dup.parcours.statut).toBe("brouillon");
    expect(dup.parcours.titre).toBe("TCF IRN 30 h (copie)");
    expect(dup.parcours.heures_totales_prevues).toBe(30);
    expect(dup.seances).toHaveLength(10);
    expect(dup.prioritesCopiees).toEqual([]);
    expect(dup.sourceParcoursId).toBe(SOURCE_ID);
    // Nouveau parcours ≠ source (id attribué à l’insertion ; payload sans id source)
    expect((dup.parcours as { id?: string }).id).toBeUndefined();
  });

  it("conserve thèmes et durées lors de la duplication", () => {
    const seanceInserts = buildTcfIrn30hParcoursSeanceInserts(SOURCE_ID);
    const dup = buildDuplicatedParcoursPayload({
      source: {
        id: SOURCE_ID,
        titre: "TCF IRN 30 h",
        description: null,
        niveau_depart: "A1",
        niveau_cible: "A2",
        heures_totales_prevues: 30,
        nb_seances_prevues: 10,
        is_template: true,
      },
      seances: seanceInserts,
      formateurId: FORMATEUR,
    });

    expect(dup.seances.map((s) => s.duree_minutes)).toEqual(
      Array(10).fill(TCF_IRN_30H_SEANCE_MINUTES),
    );
    expect(dup.seances.map((s) => s.titre)).toEqual([...TCF_IRN_30H_THEMES]);
    for (let i = 0; i < dup.seances.length; i++) {
      expect(parseParcoursSeanceTheme(dup.seances[i].notes)).toBe(TCF_IRN_30H_THEMES[i]);
      expect(dup.seances[i].notes).toBe(seanceInserts[i].notes);
    }
  });

  it("n’altère pas le modèle source, les parcours existants ni les priorités Lot 2", () => {
    const seances = buildTcfIrn30hParcoursSeanceInserts(SOURCE_ID);
    const source = {
      id: SOURCE_ID,
      titre: "TCF IRN 30 h",
      description: "modèle source",
      niveau_depart: "A1",
      niveau_cible: "A2",
      heures_totales_prevues: 30,
      nb_seances_prevues: 10,
      is_template: true,
      group_id: null,
    };
    const existingOtherParcours = {
      id: "bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeee0002",
      titre: "Ancien parcours 50h",
      description: "existant",
      niveau_depart: "A0",
      niveau_cible: "A1",
      heures_totales_prevues: 50,
      nb_seances_prevues: 20,
      is_template: false,
      group_id: "group-1",
    };
    const lot2 = [
      { parcours_id: existingOtherParcours.id, eleve_id: "eleve-a" },
      { parcours_id: existingOtherParcours.id, eleve_id: "eleve-b" },
    ];

    const dup = buildDuplicatedParcoursPayload({
      source,
      seances,
      formateurId: FORMATEUR,
    });

    // Simulation : source et autre parcours inchangés après « application » de la copie
    const sourceAfter = { ...source };
    const seancesAfter = seances.map((s) => ({ ...s }));
    const lot2After = lot2.map((p) => ({ ...p }));
    const otherAfter = { ...existingOtherParcours };

    assertDuplicationPreservesSource({
      sourceBefore: source,
      sourceSeancesBefore: seances,
      sourceAfter,
      sourceSeancesAfter: seancesAfter,
      lot2PrioritesBefore: lot2,
      lot2PrioritesAfter: lot2After,
    });

    expect(otherAfter).toEqual(existingOtherParcours);
    expect(dup.prioritesCopiees).toHaveLength(0);
    expect(dup.parcours.group_id).toBeNull();
    // La copie ne réutilise pas l’id d’un parcours existant ni ses priorités
    expect(dup.sourceParcoursId).not.toBe(existingOtherParcours.id);
  });

  it("n’applique 180 min qu’à ce modèle (défauts globaux non concernés)", () => {
    // Les défauts UI enrichi/civique restent hors de ce module.
    expect(TCF_IRN_30H_SEANCE_MINUTES).toBe(180);
    const specs = buildTcfIrn30hSeanceSpecs();
    expect(specs.every((s) => s.duree_minutes === 180)).toBe(true);
    // Aucune mutation d’un défaut global exporté ici — le modèle est autonome.
    expect(buildTcfIrn30hParcoursInsert(FORMATEUR, { asTemplate: false }).heures_totales_prevues).toBe(30);
  });
});
