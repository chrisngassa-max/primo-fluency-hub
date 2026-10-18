import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { listHomeworkStudents, sendIndividualHomework } from "@/lib/individualHomework";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

export default function SendIndividualHomeworkDialog({ exercise, onClose }: {
  exercise: { id: string; titre: string } | null; onClose: () => void;
}) {
  const { user } = useAuth();
  const [studentId, setStudentId] = useState("");
  const [sending, setSending] = useState(false);
  const lock = useRef(false);
  useEffect(() => { setStudentId(""); }, [exercise?.id]);
  const { data: students = [], isLoading, error } = useQuery({
    queryKey: ["individual-homework-students", user?.id],
    queryFn: () => listHomeworkStudents(user!.id), enabled: !!exercise && !!user,
  });
  const student = students.find(s => s.id === studentId);
  const send = async () => {
    if (!exercise || !student || lock.current) return;
    lock.current = true; setSending(true);
    try {
      await sendIndividualHomework(exercise.id, student.id);
      toast.success("Devoir individuel envoyé sans séance."); onClose();
    } catch (e) { toast.error("Envoi impossible", { description: e instanceof Error ? e.message : "Erreur inconnue" }); }
    finally { lock.current = false; setSending(false); }
  };
  return <Dialog open={!!exercise} onOpenChange={open => { if (!open && !sending) onClose(); }}>
    <DialogContent><DialogHeader><DialogTitle>Envoyer en devoir</DialogTitle>
      <DialogDescription>{exercise?.titre} — devoir individuel sans séance.</DialogDescription></DialogHeader>
      {error ? <p role="alert">Impossible de charger les élèves autorisés.</p> : <label>Élève
        <select aria-label="Élève" value={studentId} disabled={sending || isLoading} onChange={e => setStudentId(e.target.value)} className="block w-full rounded border p-2">
          <option value="">Choisir un élève</option>
          {students.map(s => <option key={s.id} value={s.id}>{s.prenom} {s.nom}</option>)}
        </select></label>}
      {student && <p>Confirmer l’envoi à {student.prenom} {student.nom} uniquement, sans séance.</p>}
      <DialogFooter><Button variant="outline" disabled={sending} onClick={onClose}>Annuler</Button>
        <Button disabled={!student || sending} onClick={send}>{sending ? "Envoi…" : "Confirmer l’envoi"}</Button></DialogFooter>
    </DialogContent>
  </Dialog>;
}
