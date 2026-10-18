import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "owner" } }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { LevelFamilyPanel } from "@/components/pedagogical-sources/SourceDifferentiationFamilyActions";
import type { DifferentiationFamily } from "@/lib/differentiationFamilies";
let root: Root;
let container: HTMLDivElement;
(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
afterEach(async () => { await act(async () => root?.unmount()); container?.remove(); });
const button = () => [...container.querySelectorAll("button")].find(b => b.textContent?.includes("Publier l’exercice"))!;
const confirm = async () => { await act(async () => (container.querySelector('[role="checkbox"]') as HTMLElement).click()); };
const family = {
  id: "family", target_level: "A2", generation_status: "generated", validation_status: "passed_with_warnings", review_status: "published",
  published_exercise_id: "exercise", linked_exercise: { id: "exercise", statut: "draft", formateur_id: "owner" },
  validation_report: { warnings: [{ code: "WARNING", message: "Écouter le support complet" }], blocking: [] },
  payload: { variants: { A2: { exercise: { title: "Test", items: Array.from({ length: 6 }, (_, i) => ({ id: `q${i}`, instruction: `Question ${i + 1}`, fact_refs: [], choices: [{ id: "a", text: "Réponse", is_correct: true }], justification: "Preuve du support" })) } } } },
} as DifferentiationFamily;
async function show(value = family) {
  container = document.createElement("div"); document.body.append(container); root = createRoot(container);
  const onPublish = vi.fn();
  await act(async () => root.render(<LevelFamilyPanel family={value} busy={false} onReview={vi.fn()} onPublish={onPublish} onFeedback={vi.fn()} feedback="" setFeedback={vi.fn()} feedbackEntries={[]} />));
  return onPublish;
}
describe("human publication preview", () => {
  it("shows six questions and warnings, reports draft inconsistency and requires explicit review", async () => {
    const publish = await show();
    for (let i = 1; i <= 6; i++) expect(container.textContent).toContain(`q${i - 1} — Question ${i}`);
    expect(container.textContent).toContain("WARNING — Écouter le support complet");
    expect(container.querySelector('[role="alert"]')).toHaveTextContent("n’est pas publié");
    expect(button()).toBeDisabled();
    await confirm();
    expect(button()).toBeEnabled();
    await act(async () => button().click());
    expect(publish).toHaveBeenCalledOnce();
  });
  it("does not let another trainer publish the linked draft", async () => {
    await show({ ...family, linked_exercise: { ...family.linked_exercise!, formateur_id: "other" } });
    await confirm();
    expect(button()).toBeDisabled();
  });
  it("does not let acknowledgement lift a blocking issue", async () => {
    await show({ ...family, validation_report: { blocking: [{ code: "BLOCK", message: "Corriger" }] } });
    await confirm();
    expect(button()).toBeDisabled();
  });
});
