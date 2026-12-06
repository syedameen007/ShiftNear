import type { Document, Filter } from "mongodb";
import type { z } from "zod";
import type { MongoJob } from "@/lib/mongodb/models";
import type { searchJobsQuerySchema } from "@/lib/jobs/validation";

export type JobSearchFilters = z.infer<typeof searchJobsQuerySchema>;

export function escapeRegex(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function buildJobSearchFilter(filters: JobSearchFilters, now = new Date(), applyRadius = true): Filter<MongoJob> {
  const clauses: Document[] = [
    { status: "ACTIVE" },
    { application_deadline: { $gt: now } },
    { vacancy_expires_at: { $gt: now } },
  ];
  if (filters.q) {
    const pattern = escapeRegex(filters.q);
    clauses.push({ $or: [
      { title: { $regex: pattern, $options: "i" } },
      { description: { $regex: pattern, $options: "i" } },
      { locality: { $regex: pattern, $options: "i" } },
      { "requirements.required_skills": { $regex: pattern, $options: "i" } },
      { "requirements.language_requirements": { $regex: pattern, $options: "i" } },
    ] });
  }
  if (filters.categoryId) clauses.push({ category_id: filters.categoryId });
  if (filters.locality) clauses.push({ locality: { $regex: `^${escapeRegex(filters.locality)}$`, $options: "i" } });
  if (filters.jobType) clauses.push({ job_type: filters.jobType });
  if (filters.minPay !== undefined || filters.maxPay !== undefined) {
    const pay: Document = { $ne: null };
    if (filters.minPay !== undefined) pay.$gte = filters.minPay;
    if (filters.maxPay !== undefined) pay.$lte = filters.maxPay;
    clauses.push({ pay_amount: pay });
  }
  if (filters.verifiedOnly === "true") clauses.push({ employer_verified_snapshot: true });
  if (filters.urgentOnly === "true") clauses.push({ job_type: "URGENT" });
  if (filters.food === "true") clauses.push({ has_food: true });
  if (filters.accommodation === "true") clauses.push({ has_accommodation: true });
  if (filters.startDate) clauses.push({ $or: [
    { schedules: { $elemMatch: { kind: "SPECIFIC", work_date: { $gte: filters.startDate } } } },
    { schedules: { $elemMatch: { kind: "RECURRING", recurrence_until: { $gte: filters.startDate } } } },
    { schedules: { $elemMatch: { kind: "FLEXIBLE" } } },
  ] });
  if (applyRadius && filters.radiusKm && filters.latitude !== undefined && filters.longitude !== undefined) {
    clauses.push({ location: { $geoWithin: { $centerSphere: [[filters.longitude, filters.latitude], filters.radiusKm / 6378.1] } } });
  }
  return { $and: clauses } as Filter<MongoJob>;
}

export function buildGeoNearStage(filters: JobSearchFilters, filter: Filter<MongoJob>): Document {
  return {
    near: { type: "Point", coordinates: [filters.longitude, filters.latitude] },
    distanceField: "distance_meters",
    spherical: true,
    key: "location",
    query: filter,
    ...(filters.radiusKm ? { maxDistance: filters.radiusKm * 1000 } : {}),
  };
}

export function distanceKm(lat1: number, lon1: number, lat2: number | null, lon2: number | null): number | null {
  if (lat2 === null || lon2 === null) return null;
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const dLat = radians(lat2 - lat1);
  const dLon = radians(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371.0088 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
