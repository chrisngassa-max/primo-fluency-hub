import { supabase } from "@/integrations/supabase/client";

export async function fetchHomeworkLibrary(formateurId: string) {
  const { data, error } = await supabase.from("exercices")
    .select("id, titre, consigne, competence, format, contenu, difficulte, niveau_vise, created_at, is_ai_generated, animation_guide, is_live_ready, play_token, source, statut, formateur_id")
    .or(`formateur_id.eq.${formateurId},and(statut.eq.published,is_template.eq.false,eleve_id.is.null)`)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export async function listHomeworkStudents(formateurId: string) {
  const { data: groups, error: groupError } = await supabase.from("groups").select("id").eq("formateur_id", formateurId);
  if (groupError) throw groupError;
  if (!groups?.length) return [];
  const { data: members, error: memberError } = await supabase.from("group_members").select("eleve_id").in("group_id", groups.map(g => g.id));
  if (memberError) throw memberError;
  const ids = [...new Set((members ?? []).map(m => m.eleve_id))];
  if (!ids.length) return [];
  const { data, error } = await supabase.from("profiles").select("id, prenom, nom").in("id", ids).order("prenom");
  if (error) throw error;
  return data ?? [];
}

export async function sendIndividualHomework(exerciseId: string, studentId: string) {
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) throw authError;
  if (!user) throw new Error("Connexion formateur requise.");
  const students = await listHomeworkStudents(user.id);
  if (!students.some(s => s.id === studentId)) throw new Error("Cet élève n’est pas suivi par le formateur connecté.");
  const { data: exercise, error: exerciseError } = await supabase.from("exercices").select("id, statut").eq("id", exerciseId).single();
  if (exerciseError) throw exerciseError;
  if (exercise.statut !== "published") throw new Error("L’exercice doit être publié après relecture.");
  // Authenticated client: existing RLS and homework assignment trigger remain authoritative.
  const { error } = await supabase.from("devoirs").insert({
    exercice_id: exercise.id, eleve_id: studentId, formateur_id: user.id,
    session_id: null, contexte: "devoir", statut: "en_attente", raison: "consolidation",
  });
  if (error) throw error;
}
