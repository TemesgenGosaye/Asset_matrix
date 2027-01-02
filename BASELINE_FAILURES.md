# Baseline Failures

Recorded before release work. These failures are accepted as baseline and are out of scope.

## Test command

`npx vitest run --reporter=dot`

`npm test` failed once with `Unknown: ChildProcess.kill`; direct Vitest was stable. No `--pool=forks` or `--pool=threads` retry was needed.

## Run 1 — 2026-12-17T09:07:02Z

Summary: `Test Files 4 failed | 93 passed (97)`, `Tests 8 failed | 1483 passed (1491)`, duration `161.62s`.

Exact failing tests:

1. `src/lib/__tests__/cache.test.ts > invalidateCacheByPrefix > invalidates all keys with given prefix` — `Error: Test timed out in 5000ms.`
2. `src/lib/__tests__/cache.test.ts > clearCache > invalidates all cached keys` — `Error: Test timed out in 5000ms.`
3. `src/lib/__tests__/cache.test.ts > cache object API > supports invalidatePattern` — `Error: Test timed out in 5000ms.`
4. `src/app/api/__tests__/setup.test.ts > GET /api/setup/status > returns needsSetup true when no users exist` — expected `body.needsSetup` `true`, received `false`.
5. `src/app/api/__tests__/setup.test.ts > GET /api/setup/status > returns needsSetup true on database error (fail-safe to setup)` — expected status `500`, received `200`.
6. `src/lib/employees/__tests__/schemas.test.ts > Employee Zod Schemas > createEmployeeSchema > rejects missing firstname or lastname` — expected `safeParse(...).success` `false`, received `true`.
7. `src/lib/occupied-houses/__tests__/occupied-houses-parse.test.ts > parseOccupiedHousesWorkbook > normalizes '-', resolves department dittos per location, preserves leading-zero empId, and generates flags` — expected `r2.occupantName` `null`, received `"â€oâ€o"`.
8. `src/lib/occupied-houses/__tests__/occupied-houses-parse.test.ts > parseOccupiedHousesWorkbook > round-trips through buildOccupiedHousesWorkbookBuffer with zero errors` — expected `reimported.rows[0]!.remark` `"áŒ¡áˆ¨á‰°áŠ›"`, received `"áŒ¡áˆ ̈á‰°áŠ›"`.

## Run 2 — 2026-12-17T09:20:54Z

Summary: `Test Files 3 failed | 94 passed (97)`, `Tests 5 failed | 1486 passed (1491)`, duration `276.12s`.

Exact failing tests:

1. `src/app/api/__tests__/setup.test.ts > GET /api/setup/status > returns needsSetup true when no users exist`
2. `src/app/api/__tests__/setup.test.ts > GET /api/setup/status > returns needsSetup true on database error (fail-safe to setup)`
3. `src/lib/employees/__tests__/schemas.test.ts > Employee Zod Schemas > createEmployeeSchema > rejects missing firstname or lastname`
4. `src/lib/occupied-houses/__tests__/occupied-houses-parse.test.ts > parseOccupiedHousesWorkbook > normalizes '-', resolves department dittos per location, preserves leading-zero empId, and generates flags`
5. `src/lib/occupied-houses/__tests__/occupied-houses-parse.test.ts > parseOccupiedHousesWorkbook > round-trips through buildOccupiedHousesWorkbookBuffer with zero errors`

Flakiness: the three `cache.test.ts` timeouts appeared in run 1 and disappeared in run 2. The other five failures are deterministic across both runs with the same assertions.

## Typecheck baseline

Command: `npx tsc --noEmit`

Result: 6 errors.

1. `src/lib/__tests__/row-order.test.ts(17,34): error TS2737: BigInt literals are not available when targeting lower than ES2020.`
2. `src/lib/occupied-houses/__tests__/occupied-houses-parse.test.ts(134,7): error TS2739: Type ... is missing the following properties from type 'AllocatedHouseEntryDTO': canStartRelease, releaseBlockedReason`
3. `src/lib/occupied-houses/occupied-houses-query.ts(242,19): error TS2345: Argument of type ... is not assignable to parameter of type 'AllocatedHouseEntryDTO'. ... missing ... canStartRelease, releaseBlockedReason`
4. `src/ui/houses/allocated/AllocatedHousesRegisterClient.tsx(1249,41): error TS2304: Cannot find name 'preparingReleaseId'.`
5. `src/ui/houses/allocated/AllocatedHousesRegisterClient.tsx(1262,59): error TS2304: Cannot find name 'handleRelease'.`
6. `src/ui/houses/allocated/AllocatedHousesRegisterClient.tsx(1269,40): error TS2304: Cannot find name 'preparingReleaseId'.`

## Lint baseline

Command: `npx eslint src/`

Result: `✖ 67 problems (56 errors, 11 warnings)`; `0 errors and 1 warning potentially fixable with the --fix option.`

Notable existing Release-related errors include `src/ui/house-queue/ReleaseWorkflowDialog.tsx:167:7` and `:206:12` (`react-hooks/set-state-in-effect`).
