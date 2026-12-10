-- Add a lexicographically-numeric ordering column for the Excel-style register.
-- A NUMERIC column lets us insert between two rows by writing a single midpoint
-- value, without renumbering the rest of the sheet.
ALTER TABLE "asset"
  ADD COLUMN IF NOT EXISTS "rowOrder" NUMERIC(38, 18);

-- Backfill existing rows from the historical display order (creation date, id),
-- leaving wide gaps (multiples of 1024) so future insertions rarely need a rebalance.
WITH ordered AS (
  SELECT
    "assetid",
    ROW_NUMBER() OVER (
      PARTITION BY "organizationId"
      ORDER BY "creation_date" ASC, "assetid" ASC
    ) AS rn
  FROM "asset"
  WHERE "rowOrder" IS NULL
)
UPDATE "asset" a
SET "rowOrder" = (ordered.rn * 1024)::numeric(38, 18)
FROM ordered
WHERE a."assetid" = ordered."assetid";

CREATE INDEX IF NOT EXISTS "asset_organizationId_rowOrder_idx"
  ON "asset" ("organizationId", "rowOrder");
