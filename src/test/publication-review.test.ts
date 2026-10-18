import { describe, expect, it } from "vitest";
import { humanPublicationFields, linkedReviewMatches, publicationReviewError } from "../../supabase/functions/_shared/differentiation/publication-review";
describe("explicit publication review", () => {
  const family = { generation_status: "generated", validation_status: "passed_with_warnings", review_status: "validated", validation_report: { blocking: [] } };
  it("requires explicit confirmation even after family validation", () => {
    expect(publicationReviewError(family, false)).toBe("HUMAN_REVIEW_REQUIRED");
    expect(publicationReviewError(family, true)).toBeNull();
  });
  it("never lets human confirmation bypass blocking errors or failed validation", () => {
    expect(publicationReviewError({ ...family, validation_report: { blocking: [{}] } }, true)).toBe("FAMILY_NOT_APPROVED_FOR_PUBLICATION");
    expect(publicationReviewError({ ...family, validation_status: "failed" }, true)).toBe("FAMILY_NOT_APPROVED_FOR_PUBLICATION");
    expect(publicationReviewError({ ...family, review_status: "draft" }, true)).toBe("FAMILY_NOT_APPROVED_FOR_PUBLICATION");
  });
  it("supports re-review of an already linked family without creating a duplicate", () => {
    expect(publicationReviewError({ ...family, review_status: "published", published_exercise_id: "linked" }, true)).toBeNull();
    expect(publicationReviewError({ ...family, review_status: "published" }, true)).toBe("FAMILY_NOT_APPROVED_FOR_PUBLICATION");
  });
  it("records the explicit reviewer alongside both publication states", () => {
    expect(humanPublicationFields("reviewer", "date")).toEqual({ statut: "published", validation_status: "approved_human", validation_source: "human", reviewed_by: "reviewer", reviewed_at: "date" });
  });
  it("refuses publication when linked questions differ from the review preview", () => {
    const variant = { title: "Title", instruction: "Read", items: [{ id: "one", instruction: "Question" }] };
    const linked = { titre: "Title", consigne: "Read", contenu: { items: [{ instruction: "Question", id: "one" }] } };
    expect(linkedReviewMatches(linked, variant)).toBe(true);
    expect(linkedReviewMatches({ ...linked, contenu: { items: [] } }, variant)).toBe(false);
  });
});
