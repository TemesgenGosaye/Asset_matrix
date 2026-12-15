# Resident Register Changes

## What changed

- Converted `/houses/allocated` (`src/app/houses/allocated/page.tsx`) to the official MSF Resident Register view while keeping the existing standard allocation view behind a toggle.
- Added additive Prisma fields/models only (no queue model rewrites):
  - `Household.block`, `Household.blockSortOrder` for Location/block grouping.
  - `HouseAllocation.familyMale/familyFemale/familyTotal/dependentsText/unauthorizedActivities/remarks` for the 6 register-managed fields.
  - `RegistrationPeriod` for org-scoped print period header (`2025/2026` default).
  - `AllocationRegisterAudit` for per-field before/after register edits.
  - `ImportUnmatchedRow` for rejected import rows (no guessing).
- Added register read/update services and APIs:
  - `GET /api/register` (org-scoped register payload)
  - `PATCH /api/register/cell` (audited inline edit; RBAC via `house_queue:allocate|manage`)
- Added Excel/PDF export in the official register layout and Amharic font asset (`public/fonts/NotoSerifEthiopic-Regular.ttf`, `src/app/globals.css` font-face).
- Added compatible import CLI: `scripts/import-register.ts` (dry-run default, `--commit` to apply).

## How register data relates to existing models

- `HouseAllocation` remains the source of truth for who is allocated to which house. The register reads live allocations (`LIVE_ALLOCATION_STATUSES`) and does not create a parallel allocation ledger.
- `Household` remains the source of truth for house identity/status; free rows are derived when a household has no active non-terminal allocation.
- Register-only values are stored on `HouseAllocation` (because they belong to that occupancy record). Audits are written to `AllocationRegisterAudit` and the existing `audit_logs` trail.
- Queue/release/inspection engines and state machine were not modified.

## Import (compatible, additive)

Dry-run:

```powershell
node --experimental-strip-types scripts/import-register.ts --file <path.xlsx> --type occupied --org <org-id-or-slug>
```

Commit:

```powershell
node --experimental-strip-types scripts/import-register.ts --file <path.xlsx> --type occupied --org <org-id-or-slug> --commit --import-key register-2025-2026
```

Notes:

- Supports the 12-column Excel layout (including `Location / ???? ??`). Header row is validated; unexpected headers fail with a clear error.
- Preserves raw markers like `-` and `��` in text fields; employee IDs are kept as text (leading zeros preserved). Family counts parse only clean non-negative integers.
- Matches existing active allocations by house number + employee ID (or exact name only when ID is missing). No fuzzy matching, no guessed allocations/employees.
- Duplicate house numbers inside one Location are warned but not merged/dropped. Blank house number rows are reported as unmatched.
- Unmatched rows are written to `ImportUnmatchedRow` (on commit) and a CSV report; DB writes for matched rows are transactional per row.
- This intentionally does NOT create a parallel `HouseRegisterEntry` table, to avoid drift from the House Queue allocation ledger.

## Verification

- `npx prisma validate`
- `npx vitest run src/lib/register/__tests__/format.test.ts src/lib/register/__tests__/import.test.ts`
- `npx eslint src/lib/register src/app/api/register src/ui/houses/ResidentRegisterClient.tsx src/ui/houses/AllocatedHousesClient.tsx src/app/houses/allocated/page.tsx`
- Full `npx tsc --noEmit` still fails on pre-existing unrelated `src/lib/__tests__/row-order.test.ts(17,34)` (`TS2737`, BigInt literal target).

## Assumptions / incomplete

- Migration SQL is additive and checked in, but was not applied to a live DB in this session.
- The compatible import updates existing allocation/household records; it cannot create missing historical allocations without guessing.
- PDF Amharic rendering uses bundled `public/fonts/NotoSerifEthiopic-Regular.ttf`; browser/system must allow font fetch.
- `temp-live.html` (pre-existing untracked file) was left untouched.
