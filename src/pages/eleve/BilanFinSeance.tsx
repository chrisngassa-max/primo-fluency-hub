import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { toast } from "sonner";
import { ArrowLeft, BookOpen, Clock, Loader2, Target } from "lucide-react";
import {
  buildLearnerSessionBilan,
  resultKindLabel,
} from "@/lib/sessionLearnerBilan";
import {
  canStudentAccessProposal,
  lifecycleLabel,
  resolveProposalLifecycle,
  sumSelectedDurationMinutes,
} from "@/lib/sessionHomeworkProposals";
import {
  chooseSessionHomeworkProposals,
  fetchSessionHomeworkProposals,
  fetchValidatedParcoursPriority,
} from "@/lib/lot4DataAccess";
import type { SessionAttemptInput, SessionExerciseRef } from "@/lib/sessionIndividualBilan";
import {
  PRESENTED_HINT_KIND,
  type HelpLiveEvent,
} from "../../../supabase/functions/_shared/assistant-pedagogique/help-trace";
import { cn } from "@/lib/utils";

const BilanFinSeance = () => {
  const { sessionId } = useParams<{ sessionId: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [choosing, setChoosing] = useState(false);

  const { data, isLoading, error } = useQuery({
    queryKey: ["eleve-bilan-fin-seance", sessionId, user?.id],
    queryFn: async () => {
      if (!sessionId || !user) throw new Error("Session ou élève manquant");

      const { data: session, error: sErr } = await supabase
        .from("sessions")
        .select("id, titre, statut, group_id, formateur_id")
        .eq("id", sessionId)
        .single();
      if (sErr) throw sErr;

      const { data: membership } = await supabase
        .from("group_members")
        .select("eleve_id")
        .eq("group_id", session.group_id!)
        .eq("eleve_id", user.id)
        .maybeSingle();
      if (!membership) throw new Error("Accès refusé à cette séance");

      const { data: seRows, error: seErr } = await supabase
        .from("session_exercices")
        .select("exercice_id, exercice:exercices(id, titre, competence, contenu, format, metadata, nombre_ecoutes_max)")
        .eq("session_id", sessionId);
      if (seErr) throw seErr;

      const exercises: SessionExerciseRef[] = [];
      for (const row of seRows ?? []) {
        const ex = row.exercice as {
          id?: string;
          competence?: string;
          contenu?: unknown;
        } | null;
        if (!ex?.id || !ex.competence) continue;
        exercises.push({ exerciseId: ex.id, competence: ex.competence, contenu: ex.contenu });
      }
      const exerciseIds = exercises.map((e) => e.exerciseId);

      let attempts: SessionAttemptInput[] = [];
      if (exerciseIds.length) {
        const { data: attemptRows, error: aErr } = await supabase
          .from("exercise_attempts")
          .select("id, learner_id, exercise_id, status, score_normalized, item_results, completed_at")
          .eq("learner_id", user.id)
          .in("exercise_id", exerciseIds)
          .eq("status", "completed");
        if (aErr) throw aErr;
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
        .eq("eleve_id", user.id)
        .eq("event_type", "aide_demandee");
      const helpEvents: HelpLiveEvent[] = (liveRows ?? [])
        .filter((row) => (row.payload as { kind?: string } | null)?.kind === PRESENTED_HINT_KIND)
        .map((row) => ({
          event_type: "aide_demandee" as const,
          session_id: row.session_id,
          eleve_id: row.eleve_id as string,
          payload: row.payload as HelpLiveEvent["payload"],
        }));

      let parcoursId: string | null = null;
      const { data: ps } = await supabase
        .from("parcours_seances")
        .select("parcours_id")
        .eq("session_id", sessionId)
        .maybeSingle();
      parcoursId = ps?.parcours_id ?? null;

      const priorityResult = await fetchValidatedParcoursPriority({
        parcoursId,
        eleveId: user.id,
      });

      const bilan = buildLearnerSessionBilan({
        eleveId: user.id,
        sessionId,
        exercises,
        attempts,
        helpEvents,
        validatedPriority: priorityResult.priority,
      });

      const proposalsResult = await fetchSessionHomeworkProposals({
        sessionId,
        eleveId: user.id,
      });

      // Filtre défense en profondeur
      const ownProposals = proposalsResult.rows.filter((p) =>
        canStudentAccessProposal({ viewerEleveId: user.id, proposalEleveId: p.eleve_id }),
      );

      const devoirIds = ownProposals.map((p) => p.devoir_id).filter(Boolean) as string[];
      let devoirById = new Map<string, { statut: string }>();
      let resultDevoirIds = new Set<string>();
      if (devoirIds.length) {
        const { data: devoirs } = await supabase
          .from("devoirs")
          .select("id, statut")
          .eq("eleve_id", user.id)
          .in("id", devoirIds);
        devoirById = new Map((devoirs ?? []).map((d) => [d.id, { statut: d.statut }]));
        const { data: res } = await supabase
          .from("resultats")
          .select("devoir_id")
          .eq("eleve_id", user.id)
          .in("devoir_id", devoirIds);
        resultDevoirIds = new Set((res ?? []).map((r) => r.devoir_id).filter(Boolean) as string[]);
      }

      const { data: exMeta } = exerciseIds.length
        ? await supabase.from("exercices").select("id, titre").in("id", exerciseIds)
        : { data: [] as Array<{ id: string; titre: string }> };
      const titreById = new Map((exMeta ?? []).map((e) => [e.id, e.titre]));

      return {
        session,
        bilan,
        prioritySchema: priorityResult.schema,
        proposalsSchema: proposalsResult.schema,
        proposals: ownProposals.map((p) => {
          const lifecycle = resolveProposalLifecycle({
            proposalStatus: p.statut,
            devoirStatut: p.devoir_id ? devoirById.get(p.devoir_id)?.statut : null,
            hasInProgressResult: p.devoir_id ? resultDevoirIds.has(p.devoir_id) : false,
          });
          return {
            ...p,
            titre: titreById.get(p.exercice_id) ?? "Exercice",
            lifecycle,
          };
        }),
      };
    },
    enabled: !!sessionId && !!user,
  });

  const selectable = useMemo(
    () => (data?.proposals ?? []).filter((p) => p.lifecycle === "proposee"),
    [data?.proposals],
  );

  const selectedMinutes = useMemo(() => {
    const rows = selectable.filter((p) => selected.has(p.id));
    return sumSelectedDurationMinutes(
      rows.map((p) => ({ durationMinutes: p.duration_minutes_display })),
    );
  }, [selectable, selected]);

  const toggle = (id: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleChoose = async () => {
    if (!sessionId || selected.size === 0) return;
    setChoosing(true);
    try {
      const result = await chooseSessionHomeworkProposals({
        sessionId,
        proposalIds: Array.from(selected),
      });
      if (!result.ok) throw new Error(result.error);
      toast.success("Devoirs enregistrés", {
        description: "Tu peux les reprendre depuis Mes devoirs.",
      });
      setSelected(new Set());
      qc.invalidateQueries({ queryKey: ["eleve-bilan-fin-seance", sessionId, user?.id] });
      qc.invalidateQueries({ queryKey: ["eleve-devoirs"] });
    } catch (e: unknown) {
      toast.error("Choix impossible", {
        description: e instanceof Error ? e.message : String(e),
      });
    } finally {
      setChoosing(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-2xl mx-auto p-4">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="max-w-2xl mx-auto p-4 space-y-3">
        <Button variant="ghost" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4 mr-2" />Retour
        </Button>
        <p className="text-sm text-destructive">
          {error instanceof Error ? error.message : "Impossible de charger le bilan."}
        </p>
      </div>
    );
  }

  const { bilan, session, proposals, prioritySchema, proposalsSchema } = data;

  return (
    <div className="space-y-5 max-w-2xl mx-auto p-4 pb-16">
      <div className="flex items-center gap-2">
        <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-xl font-bold">Bilan de séance</h1>
          <p className="text-sm text-muted-foreground">{session.titre}</p>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <Target className="h-4 w-4" />Tes résultats
          </CardTitle>
          <CardDescription>{bilan.resumeCourt}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {!prioritySchema.available && (
            <p className="text-xs text-amber-700 dark:text-amber-400">{prioritySchema.reason}</p>
          )}
          {bilan.prioriteMissing ? (
            <Badge variant="secondary">Priorité de parcours manquante — non inventée</Badge>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              <Badge>Priorité {bilan.competencePrincipale}</Badge>
              {bilan.competenceSecondaire && (
                <Badge variant="outline">Secondaire {bilan.competenceSecondaire}</Badge>
              )}
            </div>
          )}

          {bilan.lines.map((line) => (
            <div
              key={line.competence}
              className={cn(
                "rounded-md border px-3 py-2 space-y-1",
                line.isPriorityPrincipale && "border-primary/40",
              )}
            >
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm font-medium">{line.competence}</span>
                <Badge variant="outline" className="text-[10px]">
                  {resultKindLabel(line.resultKind)}
                </Badge>
                <Badge variant="secondary" className="text-[10px]">{line.autonomyLabel}</Badge>
                {line.scorePercent != null && (
                  <Badge variant="outline" className="text-[10px]">
                    {line.scorePercent} {line.scoreUnit}
                  </Badge>
                )}
                {line.isPriorityPrincipale && (
                  <Badge className="text-[10px]">Prioritaire</Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">{line.feedbackAcquis}</p>
              <p className="text-xs">{line.feedbackATravailler}</p>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <BookOpen className="h-4 w-4" />Devoirs proposés
          </CardTitle>
          <CardDescription>
            Choisis une ou plusieurs activités (5, 10 ou 15 min estimées). Rien n’est attribué tant que tu n’as pas confirmé,
            sauf action du formateur.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {!proposalsSchema.available && (
            <p className="text-xs text-amber-700 dark:text-amber-400">{proposalsSchema.reason}</p>
          )}
          {proposalsSchema.available && proposals.length === 0 && (
            <p className="text-sm text-muted-foreground">
              Aucune proposition pour l’instant. Ton formateur peut en publier après la séance.
            </p>
          )}
          {proposals.map((p) => {
            const canSelect = p.lifecycle === "proposee";
            return (
              <label
                key={p.id}
                className={cn(
                  "flex gap-3 rounded-md border px-3 py-2",
                  canSelect ? "cursor-pointer hover:bg-muted/40" : "opacity-90",
                )}
              >
                {canSelect ? (
                  <Checkbox
                    checked={selected.has(p.id)}
                    onCheckedChange={() => toggle(p.id)}
                    className="mt-1"
                  />
                ) : (
                  <div className="w-4" />
                )}
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-medium truncate">{p.titre}</span>
                    <Badge variant="outline" className="text-[10px]">{p.competence}</Badge>
                    <Badge variant="secondary" className="text-[10px] gap-1">
                      <Clock className="h-3 w-3" />
                      ~{p.duration_minutes_display} min ({p.duration_bucket_min} min)
                    </Badge>
                    <Badge className="text-[10px]">{lifecycleLabel(p.lifecycle)}</Badge>
                    {p.certainty === "indicative" && (
                      <Badge variant="outline" className="text-[10px]">Indicative</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">{p.motif}</p>
                  {(p.lifecycle === "choisie" || p.lifecycle === "commencee") && p.devoir_id && (
                    <Button
                      size="sm"
                      variant="link"
                      className="h-auto p-0 text-xs"
                      onClick={() => navigate(`/eleve/devoirs/${p.devoir_id}`)}
                    >
                      Reprendre ce devoir
                    </Button>
                  )}
                </div>
              </label>
            );
          })}

          {selectable.length > 0 && (
            <div className="space-y-2 pt-2 border-t">
              <p className="text-sm">
                Temps total estimé de ton choix :{" "}
                <span className="font-semibold">{selectedMinutes} min</span>
              </p>
              <Button
                className="w-full"
                disabled={selected.size === 0 || choosing}
                onClick={handleChoose}
              >
                {choosing && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                Confirmer mon choix ({selected.size})
              </Button>
            </div>
          )}

          <Button variant="outline" className="w-full" onClick={() => navigate("/eleve/devoirs")}>
            Voir tous mes devoirs
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};

export default BilanFinSeance;
