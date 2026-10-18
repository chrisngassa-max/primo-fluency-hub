import { useState, useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Slider } from "@/components/ui/slider";
import { Label } from "@/components/ui/label";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  CheckCircle2, ArrowRight, ArrowLeft, Printer, Save, BookOpen, Loader2, Sparkles,
  AlertTriangle, Brain, X, ClipboardCheck, Send, Clock, CalendarIcon, Users,
  Pencil, Trash2, Plus, ChevronDown, ChevronUp, Eye, EyeOff, FileUp,
} from "lucide-react";
import { ExternalCsvImportDialog } from "@/components/ExternalCsvImportDialog";
import { SessionStudentOutcomesTable } from "@/components/SessionStudentOutcomesTable";
import OutcomeDevoirsPreviewDialog from "@/components/OutcomeDevoirsPreviewDialog";
import { Input } from "@/components/ui/input";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Accordion, AccordionContent, AccordionItem, AccordionTrigger,
} from "@/components/ui/accordion";
import { cn } from "@/lib/utils";
import { format, addDays } from "date-fns";
import { fr } from "date-fns/locale";
import {
  autonomyLabel,
  BILAN_COMPETENCES,
  computeGroupExerciseProgress,
  computeSessionIndividualBilans,
  parseSessionExerciseCompetence,
  type LearnerCompetenceObservation,
  type SessionAttemptInput,
  type SessionExerciseRef,
} from "@/lib/sessionIndividualBilan";
import {
  PRESENTED_HINT_KIND,
  type HelpLiveEvent,
} from "../../../supabase/functions/_shared/assistant-pedagogique/help-trace";
import { SessionHomeworkChoicesPanel } from "@/components/formateur/SessionHomeworkChoicesPanel";

const COMPETENCES = BILAN_COMPETENCES;

/** Pourcentage d’exercices traités (groupe) — alimente aussi l’adaptation N+1, pas le profil élève. */
interface GroupExerciseProgressScores {
  CO: number; CE: number; EE: number; EO: number; Structures: number;
}

interface BlockedStudent { nom: string; competence: string; }

const SessionBilan = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user } = useAuth();
  const qc = useQueryClient();

  const [checkedIds, setCheckedIds] = useState<Set<string>>(new Set());
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [manualProgressOverride, setManualProgressOverride] = useState(false);

  const [groupProgressScores, setGroupProgressScores] = useState<GroupExerciseProgressScores>({
    CO: 0, CE: 0, EE: 0, EO: 0, Structures: 0,
  });

  // Tronc commun modal state
  const [showTroncCommunModal, setShowTroncCommunModal] = useState(false);
  const [troncCommunSelected, setTroncCommunSelected] = useState<Set<string>>(new Set());
  const [blockedStudents, setBlockedStudents] = useState<BlockedStudent[]>([]);
  const [newBlockedName, setNewBlockedName] = useState("");
  const [newBlockedCompetence, setNewBlockedCompetence] = useState("CO");
  const [bilanNotes, setBilanNotes] = useState("");

  // Adaptation IA
  const [adapting, setAdapting] = useState(false);
  const [adaptationResult, setAdaptationResult] = useState<any>(null);
  const [showAdaptation, setShowAdaptation] = useState(false);

  // Bilan test generation (MAILLON 1)
  const [generatingTest, setGeneratingTest] = useState(false);
  const [generatedTest, setGeneratedTest] = useState<any>(null);
  const [showTestModal, setShowTestModal] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [devoirDeadline, setDevoirDeadline] = useState<Date | undefined>(undefined);
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);
  const [groupMembers, setGroupMembers] = useState<{ eleve_id: string; nom: string; prenom: string; present?: boolean }[]>([]);
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());
  const [editingQuestionIdx, setEditingQuestionIdx] = useState<number | null>(null);

  // CSV import dialog state
  const [csvImportResourceId, setCsvImportResourceId] = useState<string | null>(null);
  const [outcomeDevoirsOpen, setOutcomeDevoirsOpen] = useState(false);

  const { data: formateurParams } = useQuery({
    queryKey: ["formateur-parametres-bilan", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("parametres").select("*").eq("formateur_id", user!.id).maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  const isAutoAdapt = (formateurParams as any)?.auto_adapt ?? false;
  const defaultDeadlineDays = (formateurParams as any)?.delai_devoirs_jours ?? 3;
  const defaultDeadline = addDays(new Date(), defaultDeadlineDays);
  const effectiveDeadline = devoirDeadline || defaultDeadline;
  const minDeadline = addDays(new Date(), 1);

  const { data: session } = useQuery({
    queryKey: ["session-info-bilan", id],
    queryFn: async () => {
      const { data, error } = await supabase.from("sessions").select("*, group:groups(nom, id)").eq("id", id!).single();
      if (error) throw error;
      return data;
    },
    enabled: !!id,
  });

  const { data: sessionExercices, isLoading } = useQuery({
    queryKey: ["session-bilan", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("session_exercices")
        .select("*, exercice:exercices(*)")
        .eq("session_id", id!)
        .order("ordre");
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!id,
  });

  // External resources for this session (for CSV import buttons)
  const { data: externalResourcesList } = useQuery({
    queryKey: ["session-bilan-external-resources", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("external_resources")
        .select("id, title, provider")
        .eq("session_id", id!)
        .order("ordre");
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!id,
  });

  // External resource results for this session
  const { data: externalResultsRows, refetch: refetchExternalResults } = useQuery({
    queryKey: ["session-bilan-external-results", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("external_resource_results")
        .select("*, external_resource:external_resources!inner(id, title, provider, session_id), student:profiles(id, prenom, nom)")
        .eq("external_resource.session_id", id!);
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!id,
  });

  const handleValidateExternalResult = async (resultId: string) => {
    if (!user) return;
    const { error } = await supabase
      .from("external_resource_results")
      .update({
        source: "validated",
        validated_by: user.id,
        validated_at: new Date().toISOString(),
      })
      .eq("id", resultId);
    if (error) {
      toast.error("Validation échouée", { description: error.message });
      return;
    }
    toast.success("Résultat validé");
    refetchExternalResults();
  };

  const { data: nextSession } = useQuery({
    queryKey: ["next-session-bilan", id],
    queryFn: async () => {
      if (!session) return null;
      const { data, error } = await supabase
        .from("sessions")
        .select("*")
        .eq("group_id", (session as any).group?.id || session.group_id)
        .gt("date_seance", session.date_seance)
        .order("date_seance")
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!session,
  });

  const exercises = sessionExercices ?? [];
  const uncheckedExercises = exercises.filter((e) => !checkedIds.has(e.id));

  // Avancement groupe = part d’exercices cochés par compétence (pas un score d’acquisition).
  useEffect(() => {
    if (manualProgressOverride || exercises.length === 0) return;
    const progress = computeGroupExerciseProgress({
      competences: COMPETENCES,
      exercises: exercises.map((e) => ({
        competence: (e as { exercice?: { competence?: string } }).exercice?.competence,
        checked: checkedIds.has(e.id),
      })),
    });
    setGroupProgressScores({
      CO: progress.CO.percent,
      CE: progress.CE.percent,
      EE: progress.EE.percent,
      EO: progress.EO.percent,
      Structures: progress.Structures.percent,
    });
  }, [checkedIds, exercises, manualProgressOverride]);

  const exerciseRefsForBilan: SessionExerciseRef[] = exercises.flatMap((se) => {
    const ex = (se as { exercice?: { id?: string; competence?: string; contenu?: unknown }; exercice_id?: string }).exercice;
    const exerciseId = ex?.id || (se as { exercice_id?: string }).exercice_id;
    const competence = parseSessionExerciseCompetence(ex?.competence);
    if (!exerciseId || !competence) return [];
    return [{ exerciseId, competence, contenu: ex?.contenu }];
  });

  const exerciseIdsKey = exerciseRefsForBilan.map((e) => e.exerciseId).sort().join(",");
  const { data: individualObservations = [] } = useQuery({
    queryKey: ["session-bilan-individual-observations", id, session?.group_id, exerciseIdsKey],
    queryFn: async (): Promise<Array<LearnerCompetenceObservation & { prenom: string; nom: string }>> => {
      if (!session?.group_id || !id) return [];
      const { data: members, error: membersErr } = await supabase
        .from("group_members")
        .select("eleve_id, profile:profiles(nom, prenom)")
        .eq("group_id", session.group_id);
      if (membersErr) throw membersErr;
      const learnerIds = (members ?? []).map((m) => m.eleve_id);
      const nameById = new Map(
        (members ?? []).map((m: { eleve_id: string; profile?: { nom?: string; prenom?: string } | null }) => [
          m.eleve_id,
          { prenom: m.profile?.prenom || "", nom: m.profile?.nom || "" },
        ]),
      );
      const exerciseIds = exerciseRefsForBilan.map((e) => e.exerciseId);
      let attempts: SessionAttemptInput[] = [];
      let helpEvents: HelpLiveEvent[] = [];
      if (learnerIds.length > 0 && exerciseIds.length > 0) {
        const { data: attemptRows, error: attemptErr } = await (supabase as any)
          .from("exercise_attempts")
          .select("id, learner_id, exercise_id, status, score_normalized, item_results, completed_at, session_id")
          .eq("session_id", id)
          .in("exercise_id", exerciseIds)
          .in("learner_id", learnerIds)
          .eq("status", "completed");
        if (attemptErr) throw attemptErr;
        attempts = ((attemptRows ?? []) as Array<{
          id: string;
          learner_id: string | null;
          exercise_id: string | null;
          status: string | null;
          score_normalized: number | null;
          item_results: unknown;
          completed_at: string | null;
        }>).map((row) => ({
          id: row.id,
          learnerId: row.learner_id as string,
          exerciseId: row.exercise_id as string,
          status: row.status,
          scoreNormalized: typeof row.score_normalized === "number" ? row.score_normalized : null,
          itemResults: row.item_results as SessionAttemptInput["itemResults"],
          completedAt: row.completed_at,
        }));

        const { data: liveRows, error: liveErr } = await supabase
          .from("session_live_events")
          .select("session_id, eleve_id, event_type, payload")
          .eq("session_id", id)
          .eq("event_type", "aide_demandee")
          .in("eleve_id", learnerIds);
        if (liveErr) throw liveErr;
        helpEvents = (liveRows ?? [])
          .filter((row) => (row.payload as { kind?: string } | null)?.kind === PRESENTED_HINT_KIND)
          .map((row) => ({
            event_type: "aide_demandee" as const,
            session_id: row.session_id,
            eleve_id: row.eleve_id as string,
            payload: row.payload as HelpLiveEvent["payload"],
          }));
      }

      const bilans = computeSessionIndividualBilans({
        learnerIds,
        exercises: exerciseRefsForBilan,
        attempts,
        helpEvents,
      });
      return bilans.map((b) => ({
        ...b,
        prenom: nameById.get(b.eleveId)?.prenom ?? "",
        nom: nameById.get(b.eleveId)?.nom ?? "",
      }));
    },
    enabled: !!id && !!session?.group_id && exerciseRefsForBilan.length > 0,
  });

  const toggleCheck = (seId: string) => {
    setCheckedIds((prev) => {
      const next = new Set(prev);
      if (next.has(seId)) next.delete(seId); else next.add(seId);
      return next;
    });
  };

  const addBlockedStudent = () => {
    if (!newBlockedName.trim()) return;
    setBlockedStudents((prev) => [...prev, { nom: newBlockedName.trim(), competence: newBlockedCompetence }]);
    setNewBlockedName("");
  };

  const removeBlockedStudent = (index: number) => {
    setBlockedStudents((prev) => prev.filter((_, i) => i !== index));
  };

  const handleValidate = () => {
    if (checkedIds.size === 0) {
      toast.error("Cochez au moins un exercice traité.");
      return;
    }
    if (uncheckedExercises.length > 0) {
      // Pre-select all unchecked exercises for tronc commun
      setTroncCommunSelected(new Set(uncheckedExercises.map((e) => e.id)));
      setShowTroncCommunModal(true);
    } else {
      saveWithAction("none", []);
    }
  };

  const handleTroncCommunConfirm = async () => {
    setShowTroncCommunModal(false);
    const selectedTronc = uncheckedExercises.filter((e) => troncCommunSelected.has(e.id));
    const nonSelectedUnchecked = uncheckedExercises.filter((e) => !troncCommunSelected.has(e.id));
    // Report non-selected unchecked exercises
    if (nonSelectedUnchecked.length > 0) {
      await supabase
        .from("session_exercices")
        .update({ statut: "reporte" as any, updated_at: new Date().toISOString() })
        .in("id", nonSelectedUnchecked.map((e) => e.id));
    }
    await saveWithAction("tronc_commun", selectedTronc);
  };

  const handleTroncCommunSkip = async () => {
    setShowTroncCommunModal(false);
    setConfirmOpen(true);
  };

  const saveWithAction = async (action: "devoir" | "reporter" | "none" | "tronc_commun", troncExercises: any[] = []) => {
    setSaving(true);
    try {
      if (checkedIds.size > 0) {
        const { error: e1 } = await supabase
          .from("session_exercices")
          .update({ statut: "traite_en_classe" as any, updated_at: new Date().toISOString() })
          .in("id", Array.from(checkedIds));
        if (e1) throw e1;
      }

      // Section A: Tronc commun devoirs
      if (action === "tronc_commun" && troncExercises.length > 0) {
        // Mark as devoir_remediation in session_exercices
        await supabase
          .from("session_exercices")
          .update({ statut: "devoir_remediation" as any, updated_at: new Date().toISOString() })
          .in("id", troncExercises.map((e) => e.id));

        if (session?.group_id) {
          const { data: members } = await supabase
            .from("group_members").select("eleve_id").eq("group_id", session.group_id);
          if (members && members.length > 0) {
            const devoirs = troncExercises.flatMap((se) =>
              (members ?? []).map((m) => ({
                eleve_id: m.eleve_id,
                exercice_id: (se as any).exercice_id,
                formateur_id: user!.id,
                raison: "consolidation" as const,
                statut: "en_attente" as const,
                date_echeance: effectiveDeadline.toISOString(),
                source_label: "tronc_commun",
              }))
            );
            const { error: e3 } = await supabase.from("devoirs").insert(devoirs as any);
            if (e3) throw e3;
          }
        }
      } else if (uncheckedExercises.length > 0) {
        if (action === "devoir") {
          const { error: e2 } = await supabase
            .from("session_exercices")
            .update({ statut: "devoir_remediation" as any, updated_at: new Date().toISOString() })
            .in("id", uncheckedExercises.map((e) => e.id));
          if (e2) throw e2;

          if (session?.group_id) {
            const { data: members } = await supabase
              .from("group_members").select("eleve_id").eq("group_id", session.group_id);
            if (members && members.length > 0) {
              const devoirs = uncheckedExercises.flatMap((se) =>
                (members ?? []).map((m) => ({
                  eleve_id: m.eleve_id,
                  exercice_id: (se as any).exercice_id,
                  formateur_id: user!.id,
                  raison: "remediation" as const,
                  statut: "en_attente" as const,
                  date_echeance: effectiveDeadline.toISOString(),
                  source_label: "individualise",
                }))
              );
              const { error: e3 } = await supabase.from("devoirs").insert(devoirs as any);
              if (e3) throw e3;
            }
          }
        } else if (action === "reporter") {
          const { error: e2 } = await supabase
            .from("session_exercices")
            .update({ statut: "reporte" as any, updated_at: new Date().toISOString() })
            .in("id", uncheckedExercises.map((e) => e.id));
          if (e2) throw e2;
        }
      }

      await supabase.from("sessions")
        .update({ statut: "terminee" as any, updated_at: new Date().toISOString() })
        .eq("id", id!);

      // Profil compétence : volontairement non modifié ici.
      // Les observations individuelles (tentatives + aides) restent affichées ;
      // aucun seuil % → statut n’est appliqué sans validation pédagogique.

      toast.success("Bilan de séance validé !", {
        description: `${checkedIds.size} traité(s), ${uncheckedExercises.length} ${action === "devoir" ? "en devoirs" : action === "reporter" ? "reporté(s)" : ""}`.trim(),
      });
      setConfirmOpen(false);

      // MAILLON 1: Generate bilan test from checked exercises
      await generateBilanTest();
    } catch (e: any) {
      console.error(e);
      toast.error("Erreur", { description: e.message });
    } finally {
      setSaving(false);
    }
  };

  const generateBilanTest = async () => {
    setGeneratingTest(true);
    try {
      const checkedExercises = exercises
        .filter((e) => checkedIds.has(e.id))
        .map((e) => (e as any).exercice)
        .filter(Boolean);

      const { data, error } = await supabase.functions.invoke("generate-bilan-test", {
        body: {
          exercices: checkedExercises.map((ex: any) => ({
            titre: ex.titre,
            competence: ex.competence,
            format: ex.format,
            consigne: ex.consigne,
            niveau_vise: ex.niveau_vise,
          })),
          sessionTitle: session?.titre,
          niveauCible: session?.niveau_cible,
        },
      });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      setGeneratedTest(data);
      setShowTestModal(true);
    } catch (e: any) {
      console.error("Test generation failed:", e);
      toast.error("Génération du test échouée", { description: e.message });
      // Still proceed with adaptation
      if (nextSession) await triggerAdaptation();
      else navigate("/formateur/seances");
    } finally {
      setGeneratingTest(false);
    }
  };

  const handleSendNowClick = async () => {
    if (session?.group_id) {
      const { data: members } = await supabase
        .from("group_members")
        .select("eleve_id, profile:profiles(nom, prenom)")
        .eq("group_id", session.group_id);

      const { data: presences } = await supabase
        .from("presences")
        .select("eleve_id, present")
        .eq("session_id", id!);

      const presenceMap = new Map((presences ?? []).map((p: any) => [p.eleve_id, p.present]));

      const mapped = (members || []).map((m: any) => ({
        eleve_id: m.eleve_id,
        nom: m.profile?.nom || "",
        prenom: m.profile?.prenom || "",
        present: presenceMap.get(m.eleve_id) ?? true,
      }));
      setGroupMembers(mapped);
      setSelectedStudentIds(new Set(mapped.map((m: any) => m.eleve_id)));
    }
    setConfirmSendOpen(true);
  };

  const handleSendTest = async (sendNow: boolean) => {
    if (!generatedTest || !session) return;
    setSendingTest(true);
    setConfirmSendOpen(false);
    try {
      const statut = sendNow ? "envoye" : "pret";
      const { error } = await supabase.from("bilan_tests").insert({
        session_id: id!,
        formateur_id: user!.id,
        statut,
        contenu: generatedTest.questions || [],
        competences_couvertes: generatedTest.competences_couvertes || [],
        nb_questions: generatedTest.questions?.length || 0,
      });
      if (error) throw error;

      if (sendNow) {
        const targetIds = Array.from(selectedStudentIds);
        if (targetIds.length > 0) {
          const notifs = targetIds.map((eleveId) => ({
            user_id: eleveId,
            titre: "Évaluation de séance disponible",
            message: `Une évaluation pour la séance "${session.titre}" est prête. Passez-la pour valider vos acquis.`,
            link: "/eleve",
          }));
          await supabase.from("notifications").insert(notifs);
        }
        toast.success(`Test envoyé à ${targetIds.length} élève(s) !`, { description: `${generatedTest.questions?.length} questions` });
      } else {
        toast.success("Test sauvegardé", { description: "Vous pourrez l'envoyer plus tard depuis le tableau de bord." });
      }

      setShowTestModal(false);

      if (nextSession) await triggerAdaptation();
      else navigate("/formateur/seances");
    } catch (e: any) {
      toast.error("Erreur", { description: e.message });
    } finally {
      setSendingTest(false);
    }
  };

  const handleSkipTest = async () => {
    setShowTestModal(false);
    // Archive the test
    if (generatedTest && session) {
      await supabase.from("bilan_tests").insert({
        session_id: id!,
        formateur_id: user!.id,
        statut: "archive",
        contenu: generatedTest.questions || [],
        competences_couvertes: generatedTest.competences_couvertes || [],
        nb_questions: generatedTest.questions?.length || 0,
      }).then(() => {});
    }
    if (nextSession) await triggerAdaptation();
    else navigate("/formateur/seances");
  };

  const triggerAdaptation = async () => {
    setAdapting(true);
    try {
      const exercicesTraites = exercises.filter((e) => checkedIds.has(e.id)).map((e) => (e as any).exercice?.titre);
      const exercicesNonTraites = uncheckedExercises.map((e) => (e as any).exercice?.titre);

      // RGPD: récupérer les IDs des élèves du groupe pour la vérif consentement batch.
      let eleveIds: string[] = [];
      if (session?.group_id) {
        const { data: groupMembersForConsent } = await supabase
          .from("group_members").select("eleve_id").eq("group_id", session.group_id);
        eleveIds = (groupMembersForConsent ?? []).map((m: any) => m.eleve_id).filter(Boolean);
      }

      const { data, error } = await supabase.functions.invoke("adapt-next-session", {
        body: {
          sessionTitle: session?.titre, bilanScores: groupProgressScores, blockedStudents, exercicesTraites, exercicesNonTraites,
          nextSessionTitle: nextSession?.titre, nextSessionObjectifs: nextSession?.objectifs,
          nextSessionNiveauCible: nextSession?.niveau_cible,
          sessionId: id,
          nextSessionId: nextSession?.id,
          formateurId: user?.id,
          eleveIds,
        },
      });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      setAdaptationResult(data.adaptation);
      setShowAdaptation(true);
    } catch (e: any) {
      console.error(e);
      toast.error("L'adaptation IA a échoué", { description: e.message });
      navigate("/formateur/seances");
    } finally {
      setAdapting(false);
    }
  };

  const updateRecommendationStatus = async (status: "accepted" | "rejected") => {
    if (!nextSession || !user) return;
    await supabase
      .from("session_recommendations" as any)
      .update({
        status,
        validated_by: user.id,
        validated_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      } as any)
      .eq("target_session_id", nextSession.id)
      .eq("source_session_id", id!)
      .eq("status", "proposed");
  };

  const applyAdaptation = async () => {
    if (!nextSession || !adaptationResult) return;
    setSaving(true);
    try {
      await supabase.from("sessions").update({ objectifs: adaptationResult.objectifs_ajustes, updated_at: new Date().toISOString() }).eq("id", nextSession.id);
      await updateRecommendationStatus("accepted");
      await supabase.from("notifications").insert({ user_id: user!.id, titre: "Séance adaptée par l'IA", message: adaptationResult.message_formateur, link: `/formateur/seances/${nextSession.id}/pilote` });
      qc.invalidateQueries({ queryKey: ["formateur-sessions"] });
      toast.success("Séance N+1 adaptée !", { description: adaptationResult.message_formateur });
      setShowAdaptation(false);
      navigate("/formateur/seances");
    } catch (e: any) { toast.error("Erreur", { description: e.message }); }
    finally { setSaving(false); }
  };

  const handlePrint = () => window.print();

  if (isLoading) {
    return (
      <div className="space-y-4 max-w-3xl mx-auto">
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-40 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-3 print:hidden">
        <Button variant="ghost" size="icon" onClick={() => navigate(-1)}>
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div>
          <h1 className="text-2xl font-bold">Bilan de séance</h1>
          <p className="text-sm text-muted-foreground">
            {session?.titre} · {(session as any)?.group?.nom} · {exercises.length} exercices
          </p>
        </div>
      </div>

      {/* Print header */}
      <div className="hidden print:block mb-6">
        <h1 className="text-2xl font-bold">Fiche Séance — CAP TCF</h1>
        <p>{session?.titre} · {new Date().toLocaleDateString("fr-FR")}</p>
      </div>

      {/* Summary bar + select all */}
      <div className="flex items-center justify-between gap-2 print:hidden">
        <div className="flex gap-2 text-sm">
          <Badge variant="outline" className="gap-1 border-green-500/30 text-green-600">
            <CheckCircle2 className="h-3 w-3" />{checkedIds.size}/{exercises.length}
          </Badge>
        </div>
        <Button
          variant="ghost" size="sm" className="text-xs h-7"
          onClick={() => {
            if (checkedIds.size === exercises.length) setCheckedIds(new Set());
            else setCheckedIds(new Set(exercises.map((e) => e.id)));
          }}
        >
          {checkedIds.size === exercises.length ? "Tout désélectionner" : "Tout cocher"}
        </Button>
      </div>

      {/* Compact exercise list */}
      <div className="border rounded-lg divide-y overflow-hidden overflow-y-auto max-h-[50vh] md:max-h-[400px]">
        {exercises.map((se, i) => {
          const ex = (se as any).exercice;
          const isChecked = checkedIds.has(se.id);
          return (
            <div
              key={se.id}
              className={cn(
                "flex items-center gap-2 px-3 py-2 cursor-pointer transition-colors",
                isChecked && "bg-green-50/60 dark:bg-green-950/10"
              )}
              onClick={() => toggleCheck(se.id)}
            >
              <Checkbox checked={isChecked} onCheckedChange={() => toggleCheck(se.id)} className="print:hidden shrink-0" onClick={(e) => e.stopPropagation()} />
              <span className="text-xs font-bold text-muted-foreground w-5 shrink-0">{i + 1}</span>
              <span className="text-sm truncate flex-1">{ex?.titre || "Exercice"}</span>
              <Badge variant="secondary" className="text-[9px] shrink-0 hidden sm:inline-flex">{ex?.competence}</Badge>
            </div>
          );
        })}
      </div>

      {exercises.length === 0 && (
        <Card className="border-dashed">
          <CardContent className="py-12 text-center">
            <BookOpen className="h-10 w-10 mx-auto text-muted-foreground/40 mb-3" />
            <p className="text-muted-foreground">Aucun exercice rattaché à cette séance.</p>
          </CardContent>
        </Card>
      )}

      {/* External resources list — with CSV import */}
      {externalResourcesList && externalResourcesList.length > 0 && (
        <Card className="print:hidden">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-primary" />
              Ressources externes de la séance
              <Badge variant="secondary" className="ml-2">{externalResourcesList.length}</Badge>
            </CardTitle>
            <CardDescription>
              Importez les résultats CSV exportés depuis Wordwall, LearningApps, Quizlet, Educaplay…
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="border-t divide-y">
              {externalResourcesList.map((res: any) => (
                <div key={res.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                  <span className="font-medium flex-1 truncate">{res.title}</span>
                  <Badge variant="outline" className="text-[10px] shrink-0">
                    {res.provider}
                  </Badge>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs gap-1 shrink-0"
                    onClick={() => setCsvImportResourceId(res.id)}
                  >
                    <FileUp className="h-3.5 w-3.5" /> Importer CSV
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {externalResultsRows && externalResultsRows.length > 0 && (
        <Card className="print:hidden">
          <CardHeader className="pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <BookOpen className="h-4 w-4 text-primary" />
              Résultats — Ressources externes
              <Badge variant="secondary" className="ml-2">{externalResultsRows.length}</Badge>
            </CardTitle>
            <CardDescription>
              Scores rapportés par les élèves pour les ressources Wordwall, LearningApps, H5P, etc.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <div className="border-t divide-y">
              {externalResultsRows.map((r: any) => {
                const sourceMap: Record<string, { label: string; cls: string }> = {
                  declared:     { label: "Déclaré",  cls: "border-orange-500/40 text-orange-600" },
                  auto_captured:{ label: "Auto",     cls: "border-blue-500/40 text-blue-600" },
                  imported_csv: { label: "CSV",      cls: "border-purple-500/40 text-purple-600" },
                  validated:    { label: "Validé",   cls: "border-green-500/40 text-green-600" },
                };
                const src = sourceMap[r.source] || sourceMap.declared;
                const canValidate = r.source === "declared" || r.source === "imported_csv";
                return (
                  <div key={r.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <span className="font-medium flex-1 truncate">
                      {r.student?.prenom} {r.student?.nom}
                    </span>
                    <span className="text-muted-foreground truncate hidden md:inline max-w-[180px]">
                      {r.external_resource?.title}
                    </span>
                    <Badge variant="outline" className="text-[10px] border-purple-500/40 text-purple-600 shrink-0">
                      Externe
                    </Badge>
                    <Badge variant="outline" className={cn("text-[10px] shrink-0", src.cls)}>
                      {src.label}
                    </Badge>
                    <span className="font-bold w-12 text-right shrink-0">
                      {r.score != null ? `${Math.round(Number(r.score))}%` : "—"}
                    </span>
                    {canValidate && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="h-7 text-xs gap-1 shrink-0"
                        onClick={() => handleValidateExternalResult(r.id)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Valider
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Observation par élève (formateur uniquement) */}
      {id && (
        <>
          <SessionStudentOutcomesTable
            sessionId={id}
            groupId={(session as any)?.group?.id ?? (session as any)?.group_id ?? null}
          />
          <div className="flex justify-end print:hidden">
            <Button
              variant="outline"
              onClick={() => setOutcomeDevoirsOpen(true)}
              disabled={!user}
            >
              <Sparkles className="h-4 w-4 mr-2" />
              Proposer les devoirs depuis le bilan
            </Button>
          </div>
          {user && (
            <OutcomeDevoirsPreviewDialog
              open={outcomeDevoirsOpen}
              onOpenChange={setOutcomeDevoirsOpen}
              sessionId={id}
              formateurId={user.id}
              defaultDeadlineDays={defaultDeadlineDays}
            />
          )}
        </>
      )}

      {/* Avancement groupe (exercices traités) — distinct des résultats individuels */}
      <Card className="border-primary/20 print:hidden">
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Brain className="h-5 w-5 text-primary" />Bilan de fin de cours
          </CardTitle>
          <CardDescription>
            Distinguez l’avancement des exercices traités (groupe) et les résultats individuels (tentatives et aides).
            Le profil de compétence des élèves n’est pas modifié automatiquement.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-4">
            <Label className="text-sm font-semibold">Avancement des exercices traités (groupe)</Label>
            <p className="text-xs text-muted-foreground">
              Part d’exercices cochés « traités » par compétence — ce n’est ni un score d’acquisition ni un statut de compétence.
            </p>
            {COMPETENCES.map((comp) => {
              const total = exercises.filter((e) => (e as { exercice?: { competence?: string } }).exercice?.competence === comp).length;
              const checked = exercises.filter((e) => (e as { exercice?: { competence?: string } }).exercice?.competence === comp && checkedIds.has(e.id)).length;
              if (total === 0) return null;
              return (
                <div key={comp} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium">{comp}</span>
                    <Badge variant="outline" className="text-xs text-muted-foreground">
                      {checked}/{total} traités ({groupProgressScores[comp]}%)
                    </Badge>
                  </div>
                  <Slider
                    value={[groupProgressScores[comp]]}
                    onValueChange={([v]) => {
                      setManualProgressOverride(true);
                      setGroupProgressScores((prev) => ({ ...prev, [comp]: v }));
                    }}
                    min={0}
                    max={100}
                    step={5}
                    className="w-full"
                  />
                  <p className="text-[10px] text-muted-foreground/70">
                    Ajustable pour l’adaptation de la séance suivante uniquement.
                  </p>
                </div>
              );
            })}
          </div>

          <div className="space-y-3 rounded-md border border-border/60 p-3">
            <Label className="text-sm font-semibold flex items-center gap-2">
              <Users className="h-4 w-4 text-primary" />Résultats individuels (tentatives et aides)
            </Label>
            <p className="text-xs text-muted-foreground">
              Par élève, à partir de ses propres tentatives de séance et de ses aides. Absence de tentative = non observé.
              Aucun statut de profil n’est écrit automatiquement.
            </p>
            {individualObservations.length === 0 ? (
              <p className="text-xs text-muted-foreground italic">Aucune observation individuelle pour cette séance.</p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {Array.from(new Set(individualObservations.map((o) => o.eleveId))).map((eleveId) => {
                  const rows = individualObservations.filter((o) => o.eleveId === eleveId);
                  const first = rows[0];
                  const label = `${first.prenom} ${first.nom}`.trim() || "Élève";
                  return (
                    <div key={eleveId} className="rounded-md bg-muted/40 px-3 py-2 space-y-1">
                      <p className="text-sm font-medium">{label}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {rows.map((o) => (
                          <Badge key={`${o.eleveId}-${o.competence}`} variant="secondary" className="text-[10px] font-normal">
                            {o.competence}
                            {!o.observed
                              ? " · non observé"
                              : !o.measurable
                                ? ` · ${autonomyLabel(o.autonomy, o.observed)} (score non mesurable)`
                                : ` · ${o.scorePercent}% · ${autonomyLabel(o.autonomy, o.observed)}`}
                            {o.attemptCount > 1 ? ` · ${o.attemptCount} tent.` : ""}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-3">
            <Label className="text-sm font-semibold flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-orange-500" />Élèves en difficulté
            </Label>
            {blockedStudents.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {blockedStudents.map((s, i) => (
                  <Badge key={i} variant="secondary" className="gap-1 pr-1">
                    {s.nom} ({s.competence})
                    <button onClick={() => removeBlockedStudent(i)} className="ml-1 rounded-full hover:bg-muted p-0.5"><X className="h-3 w-3" /></button>
                  </Badge>
                ))}
              </div>
            )}
            <div className="flex gap-2">
              <input type="text" value={newBlockedName} onChange={(e) => setNewBlockedName(e.target.value)} placeholder="Nom de l'élève" className="flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm flex-1" onKeyDown={(e) => e.key === "Enter" && addBlockedStudent()} />
              <select value={newBlockedCompetence} onChange={(e) => setNewBlockedCompetence(e.target.value)} className="h-9 rounded-md border border-input bg-background px-2 text-sm">
                {COMPETENCES.map((c) => (<option key={c} value={c}>{c}</option>))}
              </select>
              <Button size="sm" variant="outline" onClick={addBlockedStudent}>Ajouter</Button>
            </div>
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-semibold">Notes complémentaires</Label>
            <Textarea value={bilanNotes} onChange={(e) => setBilanNotes(e.target.value)} placeholder="Observations, points positifs, ajustements suggérés..." className="min-h-[80px]" />
          </div>
        </CardContent>
      </Card>

      {id && (
        <SessionHomeworkChoicesPanel
          sessionId={id}
          groupId={session?.group_id ?? (session as { group?: { id?: string } } | null)?.group?.id ?? null}
        />
      )}

      {/* Action bar */}
      <div className="flex gap-2 print:hidden">
        <Button onClick={handleValidate} className="flex-1" disabled={saving || adapting || generatingTest}>
          {(saving || adapting || generatingTest) ? (
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          ) : (
            <Save className="h-4 w-4 mr-2" />
          )}
          {generatingTest ? "Génération du test IA..." : adapting ? "Adaptation IA en cours..." : "Valider le bilan"}
        </Button>
        <Button variant="outline" onClick={handlePrint}><Printer className="h-4 w-4 mr-2" />Imprimer</Button>
      </div>

      {nextSession && (
        <p className="text-xs text-muted-foreground text-center print:hidden">
          <Sparkles className="h-3 w-3 inline mr-1" />
          {isAutoAdapt ? `Pilote auto activé — proposition à valider pour "${nextSession.titre}"` : `L'IA proposera des suggestions pour "${nextSession.titre}"`}
        </p>
      )}

      {/* Tronc commun modal — Section A */}
      <Dialog open={showTroncCommunModal} onOpenChange={setShowTroncCommunModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-blue-600" />Devoirs tronc commun
            </DialogTitle>
            <DialogDescription>
              {uncheckedExercises.length} exercice(s) non traité(s). Sélectionnez ceux à envoyer en devoir à tout le groupe.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1 py-2 max-h-60 overflow-y-auto">
            {uncheckedExercises.map((se) => {
              const ex = (se as any).exercice;
              return (
                <label key={se.id} className="flex items-center gap-2 p-2 rounded-md hover:bg-muted/50 cursor-pointer">
                  <Checkbox
                    checked={troncCommunSelected.has(se.id)}
                    onCheckedChange={(checked) => {
                      setTroncCommunSelected((prev) => {
                        const next = new Set(prev);
                        if (checked) next.add(se.id); else next.delete(se.id);
                        return next;
                      });
                    }}
                  />
                  <span className="text-sm flex-1 truncate">{ex?.titre || "Exercice"}</span>
                  <Badge variant="secondary" className="text-[10px] shrink-0">{ex?.competence}</Badge>
                </label>
              );
            })}
          </div>
          <div className="space-y-2 border-t pt-3">
            <Label className="text-sm font-semibold flex items-center gap-2">
              <CalendarIcon className="h-4 w-4" />Date limite
            </Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !devoirDeadline && "text-muted-foreground")}>
                  <CalendarIcon className="h-4 w-4 mr-2" />
                  {format(effectiveDeadline, "EEEE d MMMM yyyy", { locale: fr })}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar mode="single" selected={effectiveDeadline} onSelect={(d) => d && setDevoirDeadline(d)} disabled={(date) => date < minDeadline} initialFocus className="p-3 pointer-events-auto" />
              </PopoverContent>
            </Popover>
          </div>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button onClick={handleTroncCommunConfirm} disabled={saving || troncCommunSelected.size === 0} className="flex-1 gap-2">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Envoyer ({troncCommunSelected.size}) en devoirs
            </Button>
            <Button variant="outline" onClick={handleTroncCommunSkip} className="flex-1">
              Reporter les exercices
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmation dialog for unchecked exercises */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Exercices non traités</DialogTitle>
            <DialogDescription>{uncheckedExercises.length} exercice(s) n'ont pas été traité(s).</DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2 max-h-60 overflow-y-auto">
            {uncheckedExercises.map((se, i) => (
              <div key={se.id} className="text-sm flex items-center gap-2">
                <span className="text-muted-foreground">•</span>
                <span>{(se as any).exercice?.titre || `Exercice ${i + 1}`}</span>
              </div>
            ))}
          </div>
          {/* Date picker for homework deadline */}
          <div className="space-y-2 border-t pt-4">
            <Label className="text-sm font-semibold flex items-center gap-2">
              <CalendarIcon className="h-4 w-4" />Date limite de rendu
            </Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !devoirDeadline && "text-muted-foreground")}>
                  <CalendarIcon className="h-4 w-4 mr-2" />
                  {format(effectiveDeadline, "EEEE d MMMM yyyy", { locale: fr })}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={effectiveDeadline}
                  onSelect={(d) => d && setDevoirDeadline(d)}
                  disabled={(date) => date < minDeadline}
                  initialFocus
                  className="p-3 pointer-events-auto"
                />
              </PopoverContent>
            </Popover>
            <p className="text-xs text-muted-foreground">
              Par défaut : J+{defaultDeadlineDays} — modifiable dans Paramètres
            </p>
          </div>
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button variant="default" onClick={() => saveWithAction("devoir", [])} disabled={saving} className="flex-1">
              {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <BookOpen className="h-4 w-4 mr-2" />}Envoyer en devoirs
            </Button>
            <Button variant="outline" onClick={() => saveWithAction("reporter", [])} disabled={saving} className="flex-1">
              <ArrowRight className="h-4 w-4 mr-2" />Reporter
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* MAILLON 1: Test de bilan généré — modal de confirmation */}
      <Dialog open={showTestModal} onOpenChange={setShowTestModal}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ClipboardCheck className="h-5 w-5 text-primary" />
              <span className="inline-flex items-center gap-1">✨ Test de bilan — {generatedTest?.questions?.length || 0} questions</span>
            </DialogTitle>
            <DialogDescription>
              Vous pouvez modifier, supprimer ou ajouter des questions avant d'envoyer.
            </DialogDescription>
          </DialogHeader>
          {generatedTest && (
            <div className="py-3 space-y-4">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-sm font-medium text-muted-foreground">Compétences :</span>
                {(generatedTest.competences_couvertes || []).map((c: string) => (
                  <Badge key={c} variant="secondary">{c}</Badge>
                ))}
              </div>

              {/* Editable questions list */}
              <div className="space-y-3">
                {(generatedTest.questions || []).map((q: any, i: number) => (
                  <Card key={i} className="border">
                    <CardContent className="py-3 px-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 flex-1 min-w-0">
                          <span className="text-xs font-bold text-primary shrink-0">Q{i + 1}</span>
                          <Badge variant="outline" className="text-[10px] shrink-0">{q.competence}</Badge>
                          <Badge variant="secondary" className="text-[10px] shrink-0">{q.format?.replace(/_/g, " ")}</Badge>
                        </div>
                        <div className="flex gap-1 shrink-0">
                          <Button
                            variant="ghost" size="icon" className="h-7 w-7"
                            onClick={() => {
                              setEditingQuestionIdx(editingQuestionIdx === i ? null : i);
                            }}
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive"
                            onClick={() => {
                              const updated = { ...generatedTest };
                              updated.questions = updated.questions.filter((_: any, idx: number) => idx !== i);
                              if (editingQuestionIdx === i) setEditingQuestionIdx(null);
                              else if (editingQuestionIdx !== null && editingQuestionIdx > i) setEditingQuestionIdx(editingQuestionIdx - 1);
                              setGeneratedTest(updated);
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>

                      {editingQuestionIdx === i ? (
                        <div className="space-y-2 border-t pt-2">
                          <div className="space-y-1">
                            <Label className="text-xs">Question</Label>
                            <Textarea
                              value={q.question}
                              onChange={(e) => {
                                const updated = { ...generatedTest };
                                updated.questions = [...updated.questions];
                                updated.questions[i] = { ...updated.questions[i], question: e.target.value };
                                setGeneratedTest(updated);
                              }}
                              className="min-h-[50px] text-sm"
                            />
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div className="space-y-1">
                              <Label className="text-xs">Compétence</Label>
                              <Select
                                value={q.competence}
                                onValueChange={(v) => {
                                  const updated = { ...generatedTest };
                                  updated.questions = [...updated.questions];
                                  updated.questions[i] = { ...updated.questions[i], competence: v };
                                  setGeneratedTest(updated);
                                }}
                              >
                                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  {["CO", "CE", "EE", "EO", "Structures"].map((c) => (
                                    <SelectItem key={c} value={c}>{c}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                            <div className="space-y-1">
                              <Label className="text-xs">Format</Label>
                              <Select
                                value={q.format}
                                onValueChange={(v) => {
                                  const updated = { ...generatedTest };
                                  updated.questions = [...updated.questions];
                                  updated.questions[i] = { ...updated.questions[i], format: v };
                                  setGeneratedTest(updated);
                                }}
                              >
                                <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                                <SelectContent>
                                  {["qcm", "vrai_faux", "texte_lacunaire"].map((f) => (
                                    <SelectItem key={f} value={f}>{f.replace(/_/g, " ")}</SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>
                          {(q.options?.length > 0) && (
                            <div className="space-y-1">
                              <Label className="text-xs">Options</Label>
                              {q.options.map((opt: string, oi: number) => (
                                <div key={oi} className="flex gap-1 items-center">
                                  <Input
                                    value={opt}
                                    onChange={(e) => {
                                      const updated = { ...generatedTest };
                                      updated.questions = [...updated.questions];
                                      const newOpts = [...updated.questions[i].options];
                                      newOpts[oi] = e.target.value;
                                      updated.questions[i] = { ...updated.questions[i], options: newOpts };
                                      setGeneratedTest(updated);
                                    }}
                                    className={cn("h-7 text-xs", opt === q.bonne_reponse && "border-green-500 bg-green-50/50 dark:bg-green-950/20")}
                                  />
                                  {opt === q.bonne_reponse && <CheckCircle2 className="h-3.5 w-3.5 text-green-600 shrink-0" />}
                                </div>
                              ))}
                            </div>
                          )}
                          <div className="space-y-1">
                            <Label className="text-xs">Bonne réponse</Label>
                            <Input
                              value={q.bonne_reponse}
                              onChange={(e) => {
                                const updated = { ...generatedTest };
                                updated.questions = [...updated.questions];
                                updated.questions[i] = { ...updated.questions[i], bonne_reponse: e.target.value };
                                setGeneratedTest(updated);
                              }}
                              className="h-8 text-xs"
                            />
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Explication</Label>
                            <Textarea
                              value={q.explication || ""}
                              onChange={(e) => {
                                const updated = { ...generatedTest };
                                updated.questions = [...updated.questions];
                                updated.questions[i] = { ...updated.questions[i], explication: e.target.value };
                                setGeneratedTest(updated);
                              }}
                              className="min-h-[40px] text-xs"
                            />
                          </div>
                        </div>
                      ) : (
                        <div>
                          <p className="text-sm">{q.question}</p>
                          {q.options?.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {q.options.map((opt: string, oi: number) => (
                                <Badge key={oi} variant={opt === q.bonne_reponse ? "default" : "outline"} className="text-[10px]">{opt}</Badge>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>

              {/* Add question button */}
              <Button
                variant="outline" size="sm" className="w-full gap-2"
                onClick={() => {
                  const updated = { ...generatedTest };
                  updated.questions = [...(updated.questions || []), {
                    question: "", competence: "CE", format: "qcm",
                    options: ["", "", "", ""], bonne_reponse: "", explication: "",
                  }];
                  setGeneratedTest(updated);
                  setEditingQuestionIdx(updated.questions.length - 1);
                }}
              >
                <Plus className="h-4 w-4" />Ajouter une question
              </Button>
            </div>
          )}
          <DialogFooter className="flex-col gap-2">
            <Button onClick={handleSendNowClick} disabled={sendingTest || !generatedTest?.questions?.length} className="w-full gap-2">
              {sendingTest ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Envoyer maintenant aux élèves
            </Button>
            <Button variant="outline" onClick={() => handleSendTest(false)} disabled={sendingTest || !generatedTest?.questions?.length} className="w-full gap-2">
              <Clock className="h-4 w-4" />Envoyer plus tard
            </Button>
            <Button variant="ghost" onClick={handleSkipTest} disabled={sendingTest} className="w-full text-muted-foreground">
              Ne pas envoyer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmation dialog for sending test */}
      <Dialog open={confirmSendOpen} onOpenChange={setConfirmSendOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Envoyer le test</DialogTitle>
            <DialogDescription>
              Sélectionnez les élèves à qui envoyer le test.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <div className="flex items-center gap-2 mb-2 flex-wrap">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  if (selectedStudentIds.size === groupMembers.length) {
                    setSelectedStudentIds(new Set());
                  } else {
                    setSelectedStudentIds(new Set(groupMembers.map((m) => m.eleve_id)));
                  }
                }}
                className="text-xs"
              >
                {selectedStudentIds.size === groupMembers.length ? "Tout désélectionner" : "Tout sélectionner"}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSelectedStudentIds(new Set(groupMembers.filter((m) => m.present !== false).map((m) => m.eleve_id)));
                }}
                className="text-xs gap-1"
              >
                <Users className="h-3 w-3" />
                Présents uniquement
              </Button>
              <span className="text-xs text-muted-foreground ml-auto">{selectedStudentIds.size}/{groupMembers.length}</span>
            </div>
            <div className="max-h-60 overflow-y-auto space-y-1">
              {groupMembers.map((m) => (
                <label key={m.eleve_id} className="flex items-center gap-2 p-2 rounded-md hover:bg-muted/50 cursor-pointer">
                  <Checkbox
                    checked={selectedStudentIds.has(m.eleve_id)}
                    onCheckedChange={(checked) => {
                      setSelectedStudentIds((prev) => {
                        const next = new Set(prev);
                        if (checked) next.add(m.eleve_id); else next.delete(m.eleve_id);
                        return next;
                      });
                    }}
                  />
                  <span className="text-sm">{m.prenom} {m.nom}</span>
                  {m.present === false && (
                    <Badge variant="outline" className="text-[10px] ml-auto">Absent</Badge>
                  )}
                </label>
              ))}
            </div>
          </div>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setConfirmSendOpen(false)}>Annuler</Button>
            <Button onClick={() => handleSendTest(true)} disabled={sendingTest || selectedStudentIds.size === 0} className="gap-1.5">
              {sendingTest ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Envoyer ({selectedStudentIds.size})
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* AI Adaptation result dialog */}
      <Dialog open={showAdaptation} onOpenChange={setShowAdaptation}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />Adaptation IA — Séance N+1
            </DialogTitle>
            <DialogDescription>Suggestions basées sur le bilan d'aujourd'hui</DialogDescription>
          </DialogHeader>
          {adaptationResult && (
            <div className="space-y-4 py-2">
              <div>
                <Label className="text-xs text-muted-foreground">Focus compétence</Label>
                <Badge className="ml-2">{adaptationResult.competence_focus}</Badge>
              </div>
              <div>
                <Label className="text-xs text-muted-foreground">Analyse</Label>
                <p className="text-sm mt-1">{adaptationResult.analyse_bilan}</p>
              </div>
              {adaptationResult.exercices_remediation?.length > 0 && (
                <div>
                  <Label className="text-xs text-muted-foreground">Exercices de remédiation suggérés</Label>
                  <div className="space-y-2 mt-2">
                    {adaptationResult.exercices_remediation.map((ex: any, i: number) => (
                      <div key={i} className="p-3 rounded-md border bg-muted/30 space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-medium text-sm">{ex.titre}</span>
                          <Badge variant="outline" className="text-[10px]">{ex.competence}</Badge>
                          <Badge variant="secondary" className="text-[10px]">{ex.format}</Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">{ex.description}</p>
                        <span className="text-xs text-muted-foreground">~{ex.duree_minutes} min</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {adaptationResult.recommandations_formateur?.length > 0 && (
                <div>
                  <Label className="text-xs text-muted-foreground">Recommandations à valider</Label>
                  <div className="space-y-2 mt-2">
                    {adaptationResult.recommandations_formateur.map((rec: any, i: number) => (
                      <div key={i} className="p-3 rounded-md border bg-amber-50/70 dark:bg-amber-950/20 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge variant="secondary" className="text-[10px]">{rec.type}</Badge>
                          {rec.competence && <Badge variant="outline" className="text-[10px]">{rec.competence}</Badge>}
                          <span className="text-xs text-muted-foreground">proposée, non appliquée</span>
                        </div>
                        <p className="text-sm font-medium">{rec.action_proposee?.titre || "Action proposée"}</p>
                        <p className="text-xs text-muted-foreground">{rec.raison_formateur}</p>
                        {rec.action_proposee?.description && (
                          <p className="text-xs">{rec.action_proposee.description}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              <div>
                <Label className="text-xs text-muted-foreground">Objectifs ajustés</Label>
                <p className="text-sm mt-1">{adaptationResult.objectifs_ajustes}</p>
              </div>
            </div>
          )}
          <DialogFooter className="flex-col sm:flex-row gap-2">
            <Button onClick={applyAdaptation} disabled={saving} className="flex-1">
              {saving ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <CheckCircle2 className="h-4 w-4 mr-2" />}Valider et appliquer
            </Button>
            <Button variant="outline" onClick={async () => { await updateRecommendationStatus("rejected"); setShowAdaptation(false); navigate("/formateur/seances"); }} className="flex-1">
              Ignorer et continuer
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* CSV import dialog */}
      {csvImportResourceId && session?.group_id && (
        <ExternalCsvImportDialog
          open={!!csvImportResourceId}
          onOpenChange={(o) => !o && setCsvImportResourceId(null)}
          externalResourceId={csvImportResourceId}
          sessionId={id!}
          groupId={session.group_id}
          onImported={() => refetchExternalResults()}
        />
      )}

      <style>{`@media print { nav, header, .print\\:hidden { display: none !important; } body { font-size: 12pt; } }`}</style>
    </div>
  );
};

export default SessionBilan;
