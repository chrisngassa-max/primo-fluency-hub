import { useMemo, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { BookOpen, Loader2 } from "lucide-react";
import { buildLearnerSessionBilan } from "@/lib/sessionLearnerBilan";
import {
  buildHomeworkProposalDrafts,
  lifecycleLabel,
  resolveProposalLifecycle,
  type ExerciseDurationCandidate,
} from "@/lib/sessionHomeworkProposals";
import {
  fetchSessionHomeworkProposals,
  fetchValidatedParcoursPriority,
  publishSessionHomeworkProposals,
} from "@/lib/lot4DataAccess";
import type { SessionAttemptInput, SessionExerciseRef } from "@/lib/sessionIndividualBilan";
import {
  PRESENTED_HINT_KIND,
  type HelpLiveEvent,
} from "../../../supabase/functions/_shared/assistant-pedagogique/help-trace";
import { structuredExerciseMetadata } from "@/lib/exerciseMetadata";

type Props = {
  sessionId: string;
  groupId: string | null;
};

export function SessionHomeworkChoicesPanel({ sessionId, groupId }: Props) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [publishing, setPublishing] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ["formateur-session-hw-choices", sessionId, groupId],
    queryFn: async () => {
      if (!groupId || !user) return null;

      const { data: members } = await supabase
        .from("group_members")
        .select("eleve_id, profile:profiles(prenom, nom)")
        .eq("group_id", groupId);
      const learnerIds = (members ?? []).map((m) => m.eleve_id);

      const { data: seRows } = await supabase
        .from("session_exercices")
        .select("exercice_id, exercice:exercices(id, titre, competence, contenu, format, metadata, nombre_ecoutes_max)")
        .eq("session_id", sessionId);

      const exercises: SessionExerciseRef[] = [];
      const catalog: ExerciseDurationCandidate[] = [];
      for (const row of seRows ?? []) {
        const ex = row.exercice as {
          id?: string;
          titre?: string;
          competence?: string;
          contenu?: ExerciseDurationCandidate["contenu"];
          format?: string;
          metadata?: { code?: string } | null;
          nombre_ecoutes_max?: number | null;
        } | null;
        if (!ex?.id || !ex.competence) continue;
        exercises.push({ exerciseId: ex.id, competence: ex.competence, contenu: ex.contenu });
        const meta = structuredExerciseMetadata({
          metadata: ex.metadata,
          contenu: (ex.contenu ?? {}) as Record<string, unknown>,
          nombre_ecoutes_max: ex.nombre_ecoutes_max,
        });
        catalog.push({
          exerciseId: ex.id,
          titre: ex.titre || "Exercice",
          competence: ex.competence,
          format: ex.format,
          metadata: ex.metadata,
          contenu: ex.contenu,
          nombre_ecoutes_max: ex.nombre_ecoutes_max,
          timeLimitSeconds: meta.duree_limite_secondes,
        });
      }

      const exerciseIds = exercises.map((e) => e.exerciseId);
      let attempts: SessionAttemptInput[] = [];
      if (learnerIds.length && exerciseIds.length) {
        const { data: attemptRows } = await supabase
          .from("exercise_attempts")
          .select("id, learner_id, exercise_id, status, score_normalized, item_results, completed_at")
          .in("learner_id", learnerIds)
          .in("exercise_id", exerciseIds)
          .eq("status", "completed");
        attempts = (attemptRows ?? []).map((row) => ({
          id: row.id,
          learnerId: row.learner_id as string,
          exerciseId: row.exercise_id as string,
          status: row.status,
          scoreNormalized: typeof row.score_normalized === "number" ? row.score_normalized : null,
          itemResults: row.item_results as SessionAttemptInput["itemResults"],
          completedAt: row.completed_at,
        }));
      }

      const { data: liveRows } = await supabase
        .from("session_live_events")
        .select("session_id, eleve_id, event_type, payload")
        .eq("session_id", sessionId)
        .eq("event_type", "aide_demandee")
        .in("eleve_id", learnerIds.length ? learnerIds : ["00000000-0000-0000-0000-000000000000"]);

      const helpEvents: HelpLiveEvent[] = (liveRows ?? [])
        .filter((row) => (row.payload as { kind?: string } | null)?.kind === PRESENTED_HINT_KIND)
        .map((row) => ({
          event_type: "aide_demandee" as const,
          session_id: row.session_id,
          eleve_id: row.eleve_id as string,
          payload: row.payload as HelpLiveEvent["payload"],
        }));

      const { data: ps } = await supabase
        .from("parcours_seances")
        .select("parcours_id")
        .eq("session_id", sessionId)
        .maybeSingle();
      const parcoursId = ps?.parcours_id ?? null;

      const published = await fetchSessionHomeworkProposals({ sessionId });

      const perLearner = [];
      for (const m of members ?? []) {
        const prio = await fetchValidatedParcoursPriority({
          parcoursId,
          eleveId: m.eleve_id,
        });
        const bilan = buildLearnerSessionBilan({
          eleveId: m.eleve_id,
          sessionId,
          exercises,
          attempts: attempts.filter((a) => a.learnerId === m.eleve_id),
          helpEvents: helpEvents.filter((h) => h.eleve_id === m.eleve_id),
          validatedPriority: prio.priority,
        });
        const drafts = buildHomeworkProposalDrafts({ bilan, catalog });
        const profile = m.profile as { prenom?: string; nom?: string } | null;
        const name = `${profile?.prenom ?? ""} ${profile?.nom ?? ""}`.trim() || "Élève";
        const ownPublished = published.rows.filter((r) => r.eleve_id === m.eleve_id);
        perLearner.push({
          eleveId: m.eleve_id,
          name,
          bilan,
          drafts,
          recommendationMode: drafts.recommendationMode,
          message: drafts.message,
          published: ownPublished,
          prioritySchema: prio.schema,
        });
      }

      return { perLearner, catalog, parcoursId, publishedSchema: published.schema };
    },
    enabled: !!sessionId && !!groupId && !!user,
  });

  const totals = useMemo(() => {
    const rows = data?.perLearner ?? [];
    return {
      learners: rows.length,
      withDrafts: rows.filter((r) => r.drafts.drafts.length > 0).length,
      published: rows.reduce((s, r) => s + r.published.length, 0),
    };
  }, [data]);

  const publishAll = async () => {
    if (!user || !data) return;
    setPublishing(true);
    try {
      const rows = data.perLearner.flatMap((learner) =>
        learner.drafts.drafts.map((d) => ({
          session_id: sessionId,
          parcours_id: data.parcoursId,
          eleve_id: learner.eleveId,
          formateur_id: user.id,
          exercice_id: d.exerciseId,
          competence: d.competence,
          duration_bucket_min: d.bucket,
          duration_seconds: d.durationSeconds,
          duration_minutes_display: d.durationMinutes,
          motif: d.motif,
          certainty: d.certainty,
        })),
      );
      const result = await publishSessionHomeworkProposals(rows);
      if (!result.ok) {
        if ("schemaMissing" in result && result.schemaMissing) {
          toast.error("Migration Lot 4 requise", { description: result.reason });
          return;
        }
        throw new Error("error" in result ? result.error : "Erreur");
      }
      toast.success("Propositions publiées", {
        description: `${rows.length} proposition(s) — non attribuées tant que l’élève n’a pas choisi.`,
      });
      qc.invalidateQueries({ queryKey: ["formateur-session-hw-choices", sessionId] });
    } catch (e: unknown) {
      toast.error("Publication impossible", {
        description: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setPublishing(false);
    }
  };

  if (!groupId) return null;

  return (
    <Card className="print:hidden">
      <CardHeader>
        <CardTitle className="text-lg flex items-center gap-2">
          <BookOpen className="h-5 w-5" />Devoirs proposés (choix élève)
        </CardTitle>
        <CardDescription>
          Propositions 5 / 10 / 15 min selon observations et priorités validées. Distinct de l’avancement groupe.
          L’élève choisit avant attribution (sauf remplacement formateur via Mes devoirs).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading && (
          <p className="text-sm text-muted-foreground flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" />Analyse des bilans…
          </p>
        )}
        {data && !data.publishedSchema.available && (
          <p className="text-xs text-amber-700 dark:text-amber-400">{data.publishedSchema.reason}</p>
        )}
        {data && (
          <>
            <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
              <span>{totals.learners} élève(s)</span>
              <span>·</span>
              <span>{totals.withDrafts} avec propositions calculées</span>
              <span>·</span>
              <span>{totals.published} déjà publiée(s)</span>
            </div>
            <Button onClick={publishAll} disabled={publishing || !data.publishedSchema.available}>
              {publishing && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              Publier les propositions (sans attribuer)
            </Button>
            <div className="space-y-2 max-h-80 overflow-y-auto">
              {data.perLearner.map((learner) => (
                <div key={learner.eleveId} className="rounded-md border px-3 py-2 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-medium">{learner.name}</span>
                    <Badge variant="outline" className="text-[10px]">
                      {learner.recommendationMode}
                    </Badge>
                    {learner.bilan.prioriteMissing && (
                      <Badge variant="secondary" className="text-[10px]">Priorité manquante</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">{learner.message}</p>
                  <div className="flex flex-wrap gap-1">
                    {learner.drafts.drafts.map((d) => (
                      <Badge key={d.exerciseId} variant="secondary" className="text-[10px] font-normal">
                        {d.competence} · ~{d.durationMinutes} min · {d.bucket}′
                      </Badge>
                    ))}
                    {learner.published.map((p) => (
                      <Badge key={p.id} className="text-[10px] font-normal">
                        {lifecycleLabel(resolveProposalLifecycle({ proposalStatus: p.statut }))}
                        {" · "}{p.competence}
                      </Badge>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
