-- MSF Resident Register: additive, non-destructive schema changes.
ALTER TABLE "households"
  ADD COLUMN IF NOT EXISTS "block" VARCHAR(120),
  ADD COLUMN IF NOT EXISTS "blockSortOrder" INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS "households_organizationId_block_blockSortOrder_idx"
  ON "households" ("organizationId", "block", "blockSortOrder");

ALTER TABLE "house_allocations"
  ADD COLUMN IF NOT EXISTS "familyMale" INTEGER,
  ADD COLUMN IF NOT EXISTS "familyFemale" INTEGER,
  ADD COLUMN IF NOT EXISTS "familyTotal" INTEGER,
  ADD COLUMN IF NOT EXISTS "dependentsText" VARCHAR(2000),
  ADD COLUMN IF NOT EXISTS "unauthorizedActivities" VARCHAR(1000),
  ADD COLUMN IF NOT EXISTS "remarks" VARCHAR(1000);

ALTER TABLE "house_allocations"
  ADD CONSTRAINT "house_allocations_familyMale_nonnegative"
  CHECK ("familyMale" IS NULL OR "familyMale" >= 0),
  ADD CONSTRAINT "house_allocations_familyFemale_nonnegative"
  CHECK ("familyFemale" IS NULL OR "familyFemale" >= 0),
  ADD CONSTRAINT "house_allocations_familyTotal_nonnegative"
  CHECK ("familyTotal" IS NULL OR "familyTotal" >= 0);

CREATE TABLE IF NOT EXISTS "registration_periods" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organizationId" UUID NOT NULL,
  "label" VARCHAR(40) NOT NULL,
  "periodFrom" DATE NOT NULL,
  "periodTo" DATE NOT NULL,
  "createdAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(6) NOT NULL,
  CONSTRAINT "registration_periods_pkey" PRIMARY KEY ("id")
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'registration_periods_organizationId_label_key'
  ) THEN
    ALTER TABLE "registration_periods"
      ADD CONSTRAINT "registration_periods_organizationId_label_key"
      UNIQUE ("organizationId", "label");
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'registration_periods_organizationId_fkey'
  ) THEN
    ALTER TABLE "registration_periods"
      ADD CONSTRAINT "registration_periods_organizationId_fkey"
      FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "registration_periods_organizationId_idx"
  ON "registration_periods" ("organizationId");

CREATE TABLE IF NOT EXISTS "allocation_register_audits" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organizationId" UUID NOT NULL,
  "allocationId" UUID NOT NULL,
  "changedById" UUID,
  "changedFields" TEXT[],
  "beforeValues" JSONB NOT NULL,
  "afterValues" JSONB NOT NULL,
  "source" VARCHAR(40) NOT NULL DEFAULT 'inline_edit',
  "createdAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "allocation_register_audits_pkey" PRIMARY KEY ("id")
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'allocation_register_audits_organizationId_fkey'
  ) THEN
    ALTER TABLE "allocation_register_audits"
      ADD CONSTRAINT "allocation_register_audits_organizationId_fkey"
      FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'allocation_register_audits_allocationId_fkey'
  ) THEN
    ALTER TABLE "allocation_register_audits"
      ADD CONSTRAINT "allocation_register_audits_allocationId_fkey"
      FOREIGN KEY ("allocationId") REFERENCES "house_allocations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "allocation_register_audits_org_allocation_created_idx"
  ON "allocation_register_audits" ("organizationId", "allocationId", "createdAt");

CREATE TABLE IF NOT EXISTS "import_unmatched" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "organizationId" UUID NOT NULL,
  "importKey" VARCHAR(100) NOT NULL,
  "block" VARCHAR(120),
  "sourceRow" INTEGER NOT NULL,
  "employeeName" VARCHAR(255),
  "employeeId" VARCHAR(50),
  "houseNumber" VARCHAR(50),
  "reason" VARCHAR(500) NOT NULL,
  "rawRow" JSONB NOT NULL,
  "createdAt" TIMESTAMP(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "import_unmatched_pkey" PRIMARY KEY ("id")
);

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'import_unmatched_organizationId_importKey_sourceRow_key'
  ) THEN
    ALTER TABLE "import_unmatched"
      ADD CONSTRAINT "import_unmatched_organizationId_importKey_sourceRow_key"
      UNIQUE ("organizationId", "importKey", "sourceRow");
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'import_unmatched_organizationId_fkey'
  ) THEN
    ALTER TABLE "import_unmatched"
      ADD CONSTRAINT "import_unmatched_organizationId_fkey"
      FOREIGN KEY ("organizationId") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "import_unmatched_organizationId_importKey_idx"
  ON "import_unmatched" ("organizationId", "importKey");

-- Seed the default budget year period for every organization. Later periods are
-- inserted by an administrator; this row is never overwritten by a migration.
INSERT INTO "registration_periods"
  ("id", "organizationId", "label", "periodFrom", "periodTo", "createdAt", "updatedAt")
SELECT gen_random_uuid(), o."id", '2025/2026', DATE '2025-01-01', DATE '2026-12-31', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "organizations" o
ON CONFLICT ("organizationId", "label") DO NOTHING;
