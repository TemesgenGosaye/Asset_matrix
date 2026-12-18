import { z } from "zod";
import type { AllocatedHousesFilterParams } from "./occupied-houses-query";

export const allocatedQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(10).max(200).default(50),
  q: z.string().max(200).optional(),
  location: z.array(z.string()).optional(),
  department: z.array(z.string()).optional(),
  flag: z.array(z.string()).optional(),
  source: z.enum(["ALL", "QUEUE", "REGISTER_IMPORT", "MANUAL"]).default("ALL"),
  sort: z
    .enum([
      "default",
      "occupantName",
      "houseNo",
      "location",
      "department",
      "empId",
      "familyMale",
      "familyFemale",
      "familyTotal",
      "source",
    ])
    .default("default"),
  dir: z.enum(["asc", "desc"]).default("asc"),
  familySizeMin: z.coerce.number().int().min(0).optional(),
  familySizeMax: z.coerce.number().int().min(0).optional(),
});

export function parseAllocatedSearchParams(
  searchParams: URLSearchParams,
): AllocatedHousesFilterParams {
  const rawLocations = [
    ...searchParams.getAll("location"),
    ...searchParams.getAll("location[]"),
  ].filter(Boolean);
  const rawDepartments = [
    ...searchParams.getAll("department"),
    ...searchParams.getAll("department[]"),
  ].filter(Boolean);
  const rawFlags = [
    ...searchParams.getAll("flag"),
    ...searchParams.getAll("flag[]"),
  ].filter(Boolean);

  const parsed = allocatedQuerySchema.parse({
    page: searchParams.get("page") ?? undefined,
    pageSize: searchParams.get("pageSize") ?? undefined,
    q: searchParams.get("q") ?? undefined,
    location: rawLocations.length > 0 ? rawLocations : undefined,
    department: rawDepartments.length > 0 ? rawDepartments : undefined,
    flag: rawFlags.length > 0 ? rawFlags : undefined,
    source: searchParams.get("source") ?? undefined,
    sort: searchParams.get("sort") ?? undefined,
    dir: searchParams.get("dir") ?? undefined,
    familySizeMin: searchParams.get("familySizeMin") || undefined,
    familySizeMax: searchParams.get("familySizeMax") || undefined,
  });

  return {
    page: parsed.page,
    pageSize: parsed.pageSize,
    q: parsed.q,
    locations: parsed.location,
    departments: parsed.department,
    flags: parsed.flag,
    source: parsed.source,
    sort: parsed.sort,
    dir: parsed.dir,
    familySizeMin: parsed.familySizeMin,
    familySizeMax: parsed.familySizeMax,
  };
}

export const patchAllocatedEntrySchema = z.object({
  occupantName: z.string().max(255).nullable().optional(),
  houseNo: z.string().max(100).nullable().optional(),
  location: z.string().max(160).nullable().optional(),
  department: z.string().max(200).nullable().optional(),
  empId: z.string().max(50).nullable().optional(),
  familyMale: z.number().int().min(0).nullable().optional(),
  familyFemale: z.number().int().min(0).nullable().optional(),
  familyTotal: z.number().int().min(0).nullable().optional(),
  dependents: z.string().max(2000).nullable().optional(),
  unauthorizedActivity: z.string().max(1000).nullable().optional(),
  remark: z.string().max(1000).nullable().optional(),
});

export const rollbackImportSchema = z.object({
  batchId: z.string().uuid(),
});

export const adoptOccupiedEntrySchema = z.object({
  note: z.string().max(500).optional(),
});

export const prepareReleaseOccupiedEntrySchema = z.object({
  note: z.string().max(500).optional(),
});
