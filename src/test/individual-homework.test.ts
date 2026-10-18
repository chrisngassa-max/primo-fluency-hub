import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ from: vi.fn(), getUser: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from: mocks.from, auth: { getUser: mocks.getUser } } }));
import { fetchHomeworkLibrary, sendIndividualHomework } from "@/lib/individualHomework";
import { isFamilyPublicationCoherent, type DifferentiationFamily } from "@/lib/differentiationFamilies";

function query(result: any) {
  const q: any = {};
  for (const method of ["select", "eq", "in", "or", "order", "single"]) q[method] = vi.fn(() => q);
  q.then = (resolve: any) => Promise.resolve(result).then(resolve);
  return q;
}
describe("individual homework", () => {
  let insert: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    mocks.getUser.mockResolvedValue({ data: { user: { id: "trainer" } }, error: null });
    insert = vi.fn().mockResolvedValue({ error: null });
    mocks.from.mockImplementation((table: string) => ({
      groups: query({ data: [{ id: "group" }] }),
      group_members: query({ data: [{ eleve_id: "student" }] }),
      profiles: query({ data: [{ id: "student", prenom: "Test", nom: "Student" }] }),
      exercices: query({ data: { id: "exercise", statut: "published" } }),
      devoirs: { insert },
    })[table]);
  });
  it("creates one normal homework with authenticated trainer and no session", async () => {
    await sendIndividualHomework("exercise", "student");
    expect(insert).toHaveBeenCalledExactlyOnceWith({ exercice_id: "exercise", eleve_id: "student", formateur_id: "trainer", session_id: null, contexte: "devoir", statut: "en_attente", raison: "consolidation" });
  });
  it("rejects another student before any insert", async () => {
    await expect(sendIndividualHomework("exercise", "other")).rejects.toThrow("pas suivi");
    expect(insert).not.toHaveBeenCalled();
  });
  it("rejects a draft even if owned by the trainer", async () => {
    const original = mocks.from.getMockImplementation()!;
    mocks.from.mockImplementation(table => table === "exercices" ? query({ data: { id: "exercise", statut: "draft" } }) : original(table));
    await expect(sendIndividualHomework("exercise", "student")).rejects.toThrow("publié");
    expect(insert).not.toHaveBeenCalled();
  });
  it("propagates server access refusal", async () => {
    insert.mockResolvedValue({ error: new Error("homework_student_forbidden") });
    await expect(sendIndividualHomework("exercise", "student")).rejects.toThrow("homework_student_forbidden");
  });
});
describe("publication coherence", () => {
  const family = { review_status: "published", published_exercise_id: "exercise", linked_exercise: { id: "exercise", statut: "published", validation_status: "approved_human", reviewed_by: "trainer", reviewed_at: "2026-10-09" } } as DifferentiationFamily;
  it("requires both published exercise and recorded human review", () => {
    expect(isFamilyPublicationCoherent(family)).toBe(true);
    expect(isFamilyPublicationCoherent({ ...family, linked_exercise: { ...family.linked_exercise!, statut: "draft" } })).toBe(false);
    expect(isFamilyPublicationCoherent({ ...family, linked_exercise: { ...family.linked_exercise!, reviewed_by: null } })).toBe(false);
    expect(isFamilyPublicationCoherent({ ...family, linked_exercise: null })).toBe(false);
  });
});
it("loads owned exercises and published shared bank entries without including shared drafts", async () => {
  const q = query({ data: [{ id: "published-shared" }] });
  mocks.from.mockReturnValue(q);
  expect(await fetchHomeworkLibrary("trainer")).toEqual([{ id: "published-shared" }]);
  expect(q.or).toHaveBeenCalledWith("formateur_id.eq.trainer,and(statut.eq.published,is_template.eq.false,eleve_id.is.null)");
});
