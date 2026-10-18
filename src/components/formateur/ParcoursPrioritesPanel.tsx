import { useMemo, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import { Loader2, Target, History } from "lucide-react";
import {
  mapDbRowToPrioriteValidee,
  PARCOURS_PRIORITE_COMPETENCES,
  prioriteStateLabel,
  resolvePrioriteState,
  suggestPrioritesFromPositioning,
  validatePrioriteInput,
  type ParcoursPrioriteCompetence,
  type PrioriteSuggestion,
  type PrioriteValidee,
} from "@/lib/parcoursPriorites";

type MemberRow = {
  eleve_id: string;
  prenom: string;
  nom: string;
  profil: {
    niveau_actuel?: string | null;
    niveau_co?: string | null;
    niveau_ce?: string | null;
    niveau_ee?: string | null;
    niveau_eo?: string | null;
    taux_reussite_co?: number | null;
    taux_reussite_ce?: number | null;
    taux_reussite_ee?: number | null;
    taux_reussite_eo?: number | null;
  } | null;
};

type Props = {
  parcoursId: string;
  formateurId: string;
  groupId: string | null;
  niveauDepart: string | null;
  niveauCible: string | null;
};

const NONE = "__none__";

export function ParcoursPrioritesPanel({
  parcoursId,
  formateurId,
  groupId,
  niveauDepart,
  niveauCible,
}: Props) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const [editing, setEditing] = useState<{
    member: MemberRow;
    draft: {
      competencePrincipale: ParcoursPrioriteCompetence;
      competenceSecondaire: ParcoursPrioriteCompetence | null;
      objectifPrincipal: string;
      objectifSecondaire: string;
      niveauDepart: string;
      niveauVise: string;
    };
    suggestion: PrioriteSuggestion | null;
    validated: PrioriteValidee | null;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [historyFor, setHistoryFor] = useState<string | null>(null);

  const { data: members = [], isLoading: membersLoading } = useQuery({
    queryKey: ["parcours-priorites-members", parcoursId, groupId],
    queryFn: async (): Promise<MemberRow[]> => {
      if (!groupId) return [];
      const { data: gm, error } = await supabase
        .from("group_members")
        .select("eleve_id, profile:profiles(prenom, nom)")
        .eq("group_id", groupId);
      if (error) throw error;
      const ids = (gm ?? []).map((m) => m.eleve_id);
      if (!ids.length) return [];
      const { data: profils, error: pErr } = await supabase
        .from("profils_eleves")
        .select("eleve_id, niveau_actuel, niveau_co, niveau_ce, niveau_ee, niveau_eo, taux_reussite_co, taux_reussite_ce, taux_reussite_ee, taux_reussite_eo")
        .in("eleve_id", ids);
      if (pErr) throw pErr;
      const profilById = new Map((profils ?? []).map((p) => [p.eleve_id, p]));
      return (gm ?? []).map((m: { eleve_id: string; profile?: { prenom?: string; nom?: string } | null }) => ({
        eleve_id: m.eleve_id,
        prenom: m.profile?.prenom || "",
        nom: m.profile?.nom || "",
        profil: profilById.get(m.eleve_id) ?? null,
      }));
    },
    enabled: !!groupId,
  });

  const { data: validatedRows = [], isLoading: prioritesLoading } = useQuery({
    queryKey: ["parcours-priorites-validees", parcoursId],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("parcours_priorites_individuelles")
        .select("*")
        .eq("parcours_id", parcoursId);
      if (error) throw error;
      return ((data ?? []) as Array<Parameters<typeof mapDbRowToPrioriteValidee>[0]>)
        .map(mapDbRowToPrioriteValidee)
        .filter((r): r is PrioriteValidee => !!r);
    },
    enabled: !!parcoursId,
  });

  const { data: historyRows = [], isLoading: historyLoading } = useQuery({
    queryKey: ["parcours-priorites-historique", parcoursId, historyFor],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("parcours_priorites_individuelles_historique")
        .select("*")
        .eq("parcours_id", parcoursId)
        .eq("eleve_id", historyFor!)
        .order("archived_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!historyFor,
  });

  const validatedByEleve = useMemo(() => {
    const map = new Map<string, PrioriteValidee>();
    for (const row of validatedRows) map.set(row.eleveId, row);
    return map;
  }, [validatedRows]);

  const openEditor = (member: MemberRow) => {
    const validated = validatedByEleve.get(member.eleve_id) ?? null;
    const suggestion = suggestPrioritesFromPositioning({
      eleveId: member.eleve_id,
      niveauDepart,
      niveauVise: niveauCible,
      niveauCo: member.profil?.niveau_co,
      niveauCe: member.profil?.niveau_ce,
      niveauEe: member.profil?.niveau_ee,
      niveauEo: member.profil?.niveau_eo,
      tauxCo: member.profil?.taux_reussite_co,
      tauxCe: member.profil?.taux_reussite_ce,
      tauxEe: member.profil?.taux_reussite_ee,
      tauxEo: member.profil?.taux_reussite_eo,
    });
    const source = validated ?? suggestion;
    setEditing({
      member,
      validated,
      suggestion: validated ? null : suggestion,
      draft: {
        competencePrincipale: source.competencePrincipale,
        competenceSecondaire: source.competenceSecondaire,
        objectifPrincipal: source.objectifPrincipal,
        objectifSecondaire: source.objectifSecondaire ?? "",
        niveauDepart: source.niveauDepart ?? niveauDepart ?? "",
        niveauVise: source.niveauVise ?? niveauCible ?? "",
      },
    });
  };

  const save = async () => {
    if (!editing || !user) return;
    if (user.id !== formateurId) {
      toast.error("Accès refusé", { description: "Seul le formateur du parcours peut valider les priorités." });
      return;
    }
    const input = {
      parcoursId,
      eleveId: editing.member.eleve_id,
      competencePrincipale: editing.draft.competencePrincipale,
      competenceSecondaire: editing.draft.competenceSecondaire,
      objectifPrincipal: editing.draft.objectifPrincipal,
      objectifSecondaire: editing.draft.competenceSecondaire
        ? (editing.draft.objectifSecondaire || null)
        : null,
      niveauDepart: editing.draft.niveauDepart || null,
      niveauVise: editing.draft.niveauVise || null,
      motifModification: editing.validated ? "Modification formateur" : null,
    };
    const check = validatePrioriteInput(input);
    if (!check.ok) {
      toast.error(check.error);
      return;
    }
    setSaving(true);
    try {
      const { error } = await (supabase as any).rpc("upsert_parcours_priorite_individuelle", {
        p_parcours_id: input.parcoursId,
        p_eleve_id: input.eleveId,
        p_competence_principale: input.competencePrincipale,
        p_competence_secondaire: input.competenceSecondaire,
        p_objectif_principal: input.objectifPrincipal,
        p_objectif_secondaire: input.objectifSecondaire,
        p_niveau_depart: input.niveauDepart,
        p_niveau_vise: input.niveauVise,
        p_motif_modification: input.motifModification,
      });
      if (error) throw error;
      toast.success(editing.validated ? "Priorités mises à jour" : "Priorités validées");
      setEditing(null);
      qc.invalidateQueries({ queryKey: ["parcours-priorites-validees", parcoursId] });
      qc.invalidateQueries({ queryKey: ["parcours-priorites-historique", parcoursId] });
    } catch (e: unknown) {
      const message = e instanceof Error ? e.message : String(e);
      toast.error("Enregistrement impossible", { description: message });
    } finally {
      setSaving(false);
    }
  };

  if (!groupId) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Target className="h-5 w-5" />Priorités individuelles
          </CardTitle>
          <CardDescription>
            Associez un groupe au parcours pour définir les priorités élève × parcours.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Target className="h-5 w-5" />Priorités individuelles
          </CardTitle>
          <CardDescription>
            Une compétence principale (CO, CE, EO ou EE) et une secondaire facultative, avec objectif observable.
            Les suggestions restent des propositions jusqu’à validation formateur. Elles n’écrasent pas le positionnement général.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {(membersLoading || prioritesLoading) && (
            <p className="text-sm text-muted-foreground flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin" />Chargement…
            </p>
          )}
          {!membersLoading && members.length === 0 && (
            <p className="text-sm text-muted-foreground">Aucun élève dans le groupe du parcours.</p>
          )}
          {members.map((m) => {
            const validated = validatedByEleve.get(m.eleve_id) ?? null;
            const state = resolvePrioriteState({ validated, showSuggestion: !validated });
            const label = `${m.prenom} ${m.nom}`.trim() || "Élève";
            return (
              <div
                key={m.eleve_id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/60 px-3 py-2"
              >
                <div className="min-w-0 space-y-1">
                  <p className="text-sm font-medium truncate">{label}</p>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant={state === "validee" ? "default" : "secondary"} className="text-[10px]">
                      {prioriteStateLabel(state)}
                    </Badge>
                    {validated ? (
                      <>
                        <Badge variant="outline" className="text-[10px]">
                          Principale {validated.competencePrincipale}
                        </Badge>
                        {validated.competenceSecondaire ? (
                          <Badge variant="outline" className="text-[10px]">
                            Secondaire {validated.competenceSecondaire}
                          </Badge>
                        ) : (
                          <Badge variant="outline" className="text-[10px] text-muted-foreground">
                            Sans secondaire
                          </Badge>
                        )}
                      </>
                    ) : (
                      <Badge variant="outline" className="text-[10px] text-muted-foreground">
                        Proposition disponible — non appliquée
                      </Badge>
                    )}
                  </div>
                </div>
                <div className="flex gap-1.5 shrink-0">
                  {validated && (
                    <Button size="sm" variant="ghost" onClick={() => setHistoryFor(m.eleve_id)}>
                      <History className="h-3.5 w-3.5" />
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => openEditor(m)}>
                    {validated ? "Modifier" : "Examiner / valider"}
                  </Button>
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      <Dialog open={!!editing} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Priorités — {editing ? `${editing.member.prenom} ${editing.member.nom}`.trim() : ""}
            </DialogTitle>
            <DialogDescription>
              {editing?.validated
                ? "Modification d’une priorité déjà validée. L’historique conserve les valeurs antérieures."
                : "Proposition basée sur le positionnement. Ce n’est pas une décision tant que vous n’avez pas validé."}
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="space-y-4 py-1">
              {editing.suggestion && (
                <div className="rounded-md bg-muted/50 p-3 space-y-1.5 text-xs">
                  <p className="font-semibold text-sm">Données et raisons de la proposition</p>
                  {editing.suggestion.raisons.map((r) => (
                    <p key={r} className="text-muted-foreground">{r}</p>
                  ))}
                  <div className="flex flex-wrap gap-1 pt-1">
                    {editing.suggestion.preuves.map((p) => (
                      <Badge key={p.competence} variant="outline" className="text-[10px]">
                        {p.competence}
                        {p.taux != null ? ` ${Math.round(p.taux)}%` : " —"}
                        {p.niveau ? ` · ${p.niveau}` : ""}
                      </Badge>
                    ))}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Compétence principale</Label>
                  <Select
                    value={editing.draft.competencePrincipale}
                    onValueChange={(v) =>
                      setEditing({
                        ...editing,
                        draft: {
                          ...editing.draft,
                          competencePrincipale: v as ParcoursPrioriteCompetence,
                          competenceSecondaire:
                            editing.draft.competenceSecondaire === v
                              ? null
                              : editing.draft.competenceSecondaire,
                        },
                      })
                    }
                  >
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {PARCOURS_PRIORITE_COMPETENCES.map((c) => (
                        <SelectItem key={c} value={c}>{c}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Secondaire (facultative)</Label>
                  <Select
                    value={editing.draft.competenceSecondaire ?? NONE}
                    onValueChange={(v) =>
                      setEditing({
                        ...editing,
                        draft: {
                          ...editing.draft,
                          competenceSecondaire: v === NONE ? null : (v as ParcoursPrioriteCompetence),
                          objectifSecondaire: v === NONE ? "" : editing.draft.objectifSecondaire,
                        },
                      })
                    }
                  >
                    <SelectTrigger><SelectValue placeholder="Aucune" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>Aucune</SelectItem>
                      {PARCOURS_PRIORITE_COMPETENCES
                        .filter((c) => c !== editing.draft.competencePrincipale)
                        .map((c) => (
                          <SelectItem key={c} value={c}>{c}</SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label>Objectif observable (principale)</Label>
                <Textarea
                  value={editing.draft.objectifPrincipal}
                  onChange={(e) =>
                    setEditing({ ...editing, draft: { ...editing.draft, objectifPrincipal: e.target.value } })
                  }
                  className="min-h-[72px]"
                />
              </div>

              {editing.draft.competenceSecondaire && (
                <div className="space-y-1.5">
                  <Label>Objectif observable (secondaire)</Label>
                  <Textarea
                    value={editing.draft.objectifSecondaire}
                    onChange={(e) =>
                      setEditing({ ...editing, draft: { ...editing.draft, objectifSecondaire: e.target.value } })
                    }
                    className="min-h-[72px]"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>Niveau de départ</Label>
                  <Input
                    value={editing.draft.niveauDepart}
                    onChange={(e) =>
                      setEditing({ ...editing, draft: { ...editing.draft, niveauDepart: e.target.value } })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Niveau visé</Label>
                  <Input
                    value={editing.draft.niveauVise}
                    onChange={(e) =>
                      setEditing({ ...editing, draft: { ...editing.draft, niveauVise: e.target.value } })
                    }
                  />
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)} disabled={saving}>Annuler</Button>
            <Button onClick={save} disabled={saving}>
              {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {editing?.validated ? "Enregistrer la modification" : "Valider les priorités"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!historyFor} onOpenChange={(open) => !open && setHistoryFor(null)}>
        <DialogContent className="max-w-md max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Historique des priorités</DialogTitle>
            <DialogDescription>Valeurs antérieures conservées lors des modifications.</DialogDescription>
          </DialogHeader>
          {historyLoading && <Loader2 className="h-5 w-5 animate-spin" />}
          {!historyLoading && historyRows.length === 0 && (
            <p className="text-sm text-muted-foreground">Aucune modification archivée.</p>
          )}
          <div className="space-y-2">
            {historyRows.map((h: {
              id: string;
              competence_principale: string;
              competence_secondaire: string | null;
              objectif_principal: string;
              validated_at: string;
              archived_at: string;
              motif_modification: string | null;
            }) => (
              <div key={h.id} className="rounded-md border px-3 py-2 text-xs space-y-1">
                <p className="font-medium">
                  {h.competence_principale}
                  {h.competence_secondaire ? ` + ${h.competence_secondaire}` : " (sans secondaire)"}
                </p>
                <p className="text-muted-foreground line-clamp-2">{h.objectif_principal}</p>
                <p className="text-muted-foreground">
                  Validée le {new Date(h.validated_at).toLocaleString("fr-FR")} · archivée le{" "}
                  {new Date(h.archived_at).toLocaleString("fr-FR")}
                  {h.motif_modification ? ` · ${h.motif_modification}` : ""}
                </p>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
