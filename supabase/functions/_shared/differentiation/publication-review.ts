export function publicationReviewError(family: {
  generation_status: string; validation_status: string; review_status: string;
  published_exercise_id?: string | null;
  validation_report?: { blocking?: unknown[] } | null;
}, confirmed: unknown) {
  if (confirmed !== true) return "HUMAN_REVIEW_REQUIRED";
  if (family.generation_status !== "generated"
    || !["passed", "passed_with_warnings"].includes(family.validation_status)
    || !(family.review_status === "validated" || (family.review_status === "published" && family.published_exercise_id))
    || (family.validation_report?.blocking?.length ?? 0) > 0) return "FAMILY_NOT_APPROVED_FOR_PUBLICATION";
  return null;
}

export function humanPublicationFields(reviewerId: string, reviewedAt: string) {
  return { statut: "published", validation_status: "approved_human", validation_source: "human", reviewed_by: reviewerId, reviewed_at: reviewedAt };
}

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, entry]) => `${JSON.stringify(key)}:${canonical(entry)}`).join(",")}}`;
  return JSON.stringify(value) ?? "null";
}

export function linkedReviewMatches(linked: { titre: string; consigne: string; contenu?: { items?: unknown[] } }, variant: { title: string; instruction: string; items: unknown[] }) {
  return linked.titre === variant.title && linked.consigne === variant.instruction
    && canonical(linked.contenu?.items) === canonical(variant.items);
}
