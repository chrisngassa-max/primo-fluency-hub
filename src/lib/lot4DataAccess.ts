/**
 * Accès données Lot 4 — tolère l’absence des migrations Lot 2/4
 * sans inventer de priorités ni masquer l’erreur par des valeurs fictives.
 */
import { supabase } from "@/integrations/supabase/client";
import { mapDbRowToPrioriteValidee, type PrioriteValidee } from "@/lib/parcoursPriorites";

export type SchemaAvailability =
  | { available: true }
  | { available: false; reason: string };

function isMissingRelationError(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  if (error.code === "42P01" || error.code === "PGRST205") return true;
  const msg = (error.message ?? "").toLowerCase();
  return msg.includes("does not exist") || msg.includes("schema cache");
}

/** Priorité validée Lot 2 — null + motif si table absente ou ligne absente. */
export async function fetchValidatedParcoursPriority(input: {
  parcoursId: string | null;
  eleveId: string;
}): Promise<{ priority: PrioriteValidee | null; schema: SchemaAvailability }> {
  if (!input.parcoursId) {
    return {
      priority: null,
      schema: { available: true },
    };
  }
  const { data, error } = await supabase
    .from("parcours_priorites_individuelles" as never)
    .select("*")
    .eq("parcours_id", input.parcoursId)
    .eq("eleve_id", input.eleveId)
    .maybeSingle();

  if (error) {
    if (isMissingRelationError(error)) {
      return {
        priority: null,
        schema: {
          available: false,
          reason:
            "Table des priorités (Lot 2) absente — migration locale non appliquée. Aucune priorité inventée.",
        },
      };
    }
    throw error;
  }
  if (!data) {
    return { priority: null, schema: { available: true } };
  }
  return {
    priority: mapDbRowToPrioriteValidee(data as Parameters<typeof mapDbRowToPrioriteValidee>[0]),
    schema: { available: true },
  };
}

export type SessionHomeworkProposalRow = {
  id: string;
  session_id: string;
  parcours_id: string | null;
  eleve_id: string;
  formateur_id: string;
  exercice_id: string;
  competence: string;
  duration_bucket_min: number;
  duration_seconds: number;
  duration_minutes_display: number;
  motif: string;
  certainty: "fondee" | "indicative";
  statut: "proposee" | "choisie" | "retiree";
  devoir_id: string | null;
};

export async function fetchSessionHomeworkProposals(input: {
  sessionId: string;
  eleveId?: string;
}): Promise<{ rows: SessionHomeworkProposalRow[]; schema: SchemaAvailability }> {
  let query = supabase
    .from("session_homework_proposals" as never)
    .select("*")
    .eq("session_id", input.sessionId)
    .neq("statut", "retiree");
  if (input.eleveId) {
    query = query.eq("eleve_id", input.eleveId);
  }
  const { data, error } = await query;
  if (error) {
    if (isMissingRelationError(error)) {
      return {
        rows: [],
        schema: {
          available: false,
          reason:
            "Table des propositions de devoirs (Lot 4) absente — migration locale non appliquée.",
        },
      };
    }
    throw error;
  }
  return {
    rows: (data ?? []) as unknown as SessionHomeworkProposalRow[],
    schema: { available: true },
  };
}

export async function publishSessionHomeworkProposals(
  rows: Array<Omit<SessionHomeworkProposalRow, "id" | "devoir_id" | "statut"> & {
    statut?: "proposee";
  }>,
): Promise<{ ok: true } | { ok: false; schemaMissing: true; reason: string } | { ok: false; error: string }> {
  if (!rows.length) return { ok: true };
  const payload = rows.map((r) => ({
    ...r,
    statut: "proposee" as const,
    devoir_id: null,
  }));
  const { error } = await supabase
    .from("session_homework_proposals" as never)
    .upsert(payload as never, { onConflict: "session_id,eleve_id,exercice_id" });
  if (error) {
    if (isMissingRelationError(error)) {
      return {
        ok: false,
        schemaMissing: true,
        reason: "Migration Lot 4 non appliquée — impossible de publier les propositions.",
      };
    }
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function chooseSessionHomeworkProposals(input: {
  sessionId: string;
  proposalIds: string[];
}): Promise<{ ok: true; results: unknown } | { ok: false; error: string }> {
  const { data, error } = await supabase.rpc(
    "choose_session_homework_proposals" as never,
    {
      p_session_id: input.sessionId,
      p_proposal_ids: input.proposalIds,
    } as never,
  );
  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true, results: data };
}
