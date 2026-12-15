-- Additive, non-destructive schema for MSF Occupied Houses register & import batches.

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'HouseRegisterSource') THEN
    CREATE TYPE "HouseRegisterSource" AS ENUM ('QUEUE', 'REGISTER_IMPORT', 'MANUAL');
  END IF;
END $$;

CREATE TABLE IF NOT EXISTS "register_import_batches" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organizationId" UUID NOT NULL,
  "fileName" VARCHAR(255) NOT NULL,
  "uploadedBy" UUID,
  "createdAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "rowCount" INTEGER NOT NULL DEFAULT 0,
  "status" VARCHAR(30) NOT NULL DEFAULT 'COMMITTED',
  "summary" JSONB NOT NULL,
  "rolledBackAt" TIMESTAMP(6),
  "rolledBackBy" UUID,
  CONSTRAINT "register_import_batches_pkey" PRIMARY KEY ("id")
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'register_import_batches_organizationId_fkey'
  ) THEN
    ALTER TABLE "register_import_batches"
      ADD CONSTRAINT "register_import_batches_organizationId_fkey"
      FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "register_import_batches_organizationId_createdAt_idx"
  ON "register_import_batches" ("organizationId", "createdAt");

CREATE INDEX IF NOT EXISTS "register_import_batches_organizationId_status_idx"
  ON "register_import_batches" ("organizationId", "status");

CREATE TABLE IF NOT EXISTS "house_register_entries" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organizationId" UUID NOT NULL,
  "allocationId" UUID,
  "employeeId" UUID,
  "householdId" UUID,
  "importBatchId" UUID,
  "rowHash" VARCHAR(64),
  "rowIndex" INTEGER,
  "occupantName" VARCHAR(255),
  "houseNo" VARCHAR(100),
  "location" VARCHAR(160),
  "department" VARCHAR(200),
  "empId" VARCHAR(50),
  "familyMale" INTEGER,
  "familyFemale" INTEGER,
  "familyTotal" INTEGER,
  "dependents" VARCHAR(2000),
  "unauthorizedActivity" VARCHAR(1000),
  "remark" VARCHAR(1000),
  "source" "HouseRegisterSource" NOT NULL DEFAULT 'REGISTER_IMPORT',
  "flags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "importRaw" JSONB,
  "createdAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "house_register_entries_pkey" PRIMARY KEY ("id")
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'house_register_entries_allocationId_key'
  ) THEN
    ALTER TABLE "house_register_entries"
      ADD CONSTRAINT "house_register_entries_allocationId_key"
      UNIQUE ("allocationId");
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'house_register_entries_organizationId_rowHash_key'
  ) THEN
    ALTER TABLE "house_register_entries"
      ADD CONSTRAINT "house_register_entries_organizationId_rowHash_key"
      UNIQUE ("organizationId", "rowHash");
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'house_register_entries_organizationId_fkey'
  ) THEN
    ALTER TABLE "house_register_entries"
      ADD CONSTRAINT "house_register_entries_organizationId_fkey"
      FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'house_register_entries_allocationId_fkey'
  ) THEN
    ALTER TABLE "house_register_entries"
      ADD CONSTRAINT "house_register_entries_allocationId_fkey"
      FOREIGN KEY ("allocationId") REFERENCES "house_allocations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'house_register_entries_employeeId_fkey'
  ) THEN
    ALTER TABLE "house_register_entries"
      ADD CONSTRAINT "house_register_entries_employeeId_fkey"
      FOREIGN KEY ("employeeId") REFERENCES "employees"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'house_register_entries_householdId_fkey'
  ) THEN
    ALTER TABLE "house_register_entries"
      ADD CONSTRAINT "house_register_entries_householdId_fkey"
      FOREIGN KEY ("householdId") REFERENCES "households"("id") ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'house_register_entries_importBatchId_fkey'
  ) THEN
    ALTER TABLE "house_register_entries"
      ADD CONSTRAINT "house_register_entries_importBatchId_fkey"
      FOREIGN KEY ("importBatchId") REFERENCES "register_import_batches"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "house_register_entries_organizationId_idx"
  ON "house_register_entries" ("organizationId");

CREATE INDEX IF NOT EXISTS "house_register_entries_organizationId_location_idx"
  ON "house_register_entries" ("organizationId", "location");

CREATE INDEX IF NOT EXISTS "house_register_entries_organizationId_houseNo_idx"
  ON "house_register_entries" ("organizationId", "houseNo");

CREATE INDEX IF NOT EXISTS "house_register_entries_organizationId_empId_idx"
  ON "house_register_entries" ("organizationId", "empId");

CREATE INDEX IF NOT EXISTS "house_register_entries_organizationId_department_idx"
  ON "house_register_entries" ("organizationId", "department");

CREATE INDEX IF NOT EXISTS "house_register_entries_organizationId_source_idx"
  ON "house_register_entries" ("organizationId", "source");

CREATE INDEX IF NOT EXISTS "house_register_entries_flags_idx"
  ON "house_register_entries" USING GIN ("flags");

CREATE INDEX IF NOT EXISTS "house_register_entries_importBatchId_idx"
  ON "house_register_entries" ("importBatchId");
