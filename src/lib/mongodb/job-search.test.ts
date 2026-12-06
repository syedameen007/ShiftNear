import { describe, expect, it } from "vitest";
import { searchJobsQuerySchema } from "@/lib/jobs/validation";
import { buildGeoNearStage, buildJobSearchFilter, distanceKm, escapeRegex } from "@/lib/mongodb/job-search";

describe("MongoDB Atlas vacancy search", () => {
  it("escapes user-provided search text before using it as a regular expression", () => {
    expect(escapeRegex("cafe.*(helper)" )).toBe("cafe\\.\\*\\(helper\\)");
  });

  it("builds an active, deadline-aware search across role, skills and languages", () => {
    const filters = searchJobsQuerySchema.parse({ q: "Kannada helper", locality: "Whitefield", minPay: "500", food: "true" });
    const filter = buildJobSearchFilter(filters, new Date("2030-01-01T00:00:00.000Z"));
    const json = JSON.stringify(filter);
    expect(json).toContain('"status":"ACTIVE"');
    expect(json).toContain('"application_deadline":{"$gt":"2030-01-01T00:00:00.000Z"}');
    expect(json).toContain("requirements.required_skills");
    expect(json).toContain("requirements.language_requirements");
    expect(json).toContain("Whitefield");
  });

  it("uses a spherical radius and nearest stage only when coordinates are supplied", () => {
    const filters = searchJobsQuerySchema.parse({ latitude: "12.97", longitude: "77.75", radiusKm: "12", sort: "nearest" });
    const filter = buildJobSearchFilter(filters);
    const stage = buildGeoNearStage(filters, buildJobSearchFilter(filters, new Date(), false));
    expect(JSON.stringify(filter)).toContain("$geoWithin");
    expect(stage.maxDistance).toBe(12000);
    expect(stage.near).toEqual({ type: "Point", coordinates: [77.75, 12.97] });
  });

  it("calculates distance in kilometres and leaves unknown locations unranked", () => {
    expect(distanceKm(12.9716, 77.5946, 12.9352, 77.6245)).toBeGreaterThan(4);
    expect(distanceKm(12.9716, 77.5946, null, 77.62)).toBeNull();
  });
});
