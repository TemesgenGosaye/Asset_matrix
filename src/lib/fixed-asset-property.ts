import type { Prisma } from "@prisma/client";
import {
  stepPropertyNumber,
  type PropertyNumberReason,
} from "@/lib/property-number";

export type PropertyInsertPosition = "above" | "below" | "end";

export type PropertyDerivationReason =
  PropertyNumberReason | "reference_missing" | "conflict";

/** Raised when an automatic/seeded Property No cannot be produced safely. */
export class PropertyCodeError extends Error {
  readonly reason: PropertyDerivationReason;
  readonly conflictCode?: string;

  constructor(reason: PropertyDerivationReason, conflictCode?: string) {
    super(describePropertyError(reason, conflictCode));
    this.name = "PropertyCodeError";
    this.reason = reason;
    this.conflictCode = conflictCode;
  }
}

function describePropertyError(
  reason: PropertyDerivationReason,
  conflictCode?: string,
): string {
  switch (reason) {
    case "missing":
      return "No existing Property No to continue from; enter one manually.";
    case "non_numeric":
      return "The neighbouring Property No has no numeric suffix to continue from; enter one manually.";
    case "underflow":
      return "Automatic numbering would fall below zero; enter a Property No manually.";
    case "reference_missing":
      return "The reference row for this insert could not be found.";
    case "conflict":
      return `Property No${conflictCode ? ` "${conflictCode}"` : ""} is already in use; enter one manually.`;
  }
}

function orgWhere(orgId: string): Prisma.assetWhereInput {
  return orgId ? { organizationId: orgId } : {};
}

export interface ResolvePropertyCodesInput {
  orgId: string;
  position: PropertyInsertPosition | undefined;
  referenceId: string | null | undefined;
  count: number;
  mode: "auto" | "manual";
  manualCode?: string | null;
}

/**
 * Resolve the Property No for each row of an insertion.
 *
 * In `auto` mode the number is derived from a neighbour: one *below* an
 * existing row continues from that row (+1, +2, …); one *above* counts down to
 * land immediately before it; an insert at the *end* continues from the last
 * row. In `manual` mode the caller-supplied value is used (and seeded for
 * additional rows when `count > 1`).
 *
 * Everything is checked against the globally-unique `serialnumber`/`assettag`
 * columns, so a derivation that would collide fails with
 * {@link PropertyCodeError} instead of surfacing a raw database error.
 */
export async function resolvePropertyCodes(
  tx: Prisma.TransactionClient,
  input: ResolvePropertyCodesInput,
): Promise<string[]> {
  const count = Math.max(1, Math.min(50, Math.floor(input.count)));
  const codes =
    input.mode === "manual"
      ? deriveFromManual(input.manualCode, count)
      : await deriveFromNeighbour(tx, input, count);

  await assertNoCollisions(tx, codes);
  return codes;
}

function deriveFromManual(
  manualCode: string | null | undefined,
  count: number,
): string[] {
  const base = (manualCode ?? "").trim();
  if (!base) throw new PropertyCodeError("missing");
  const codes: string[] = [base];
  for (let index = 1; index < count; index += 1) {
    const stepped = stepPropertyNumber(base, index);
    if (!stepped.ok || stepped.value === null) {
      throw new PropertyCodeError(stepped.reason ?? "non_numeric");
    }
    codes.push(stepped.value);
  }
  return codes;
}

async function deriveFromNeighbour(
  tx: Prisma.TransactionClient,
  input: ResolvePropertyCodesInput,
  count: number,
): Promise<string[]> {
  const { orgId, position, referenceId } = input;
  const base = orgWhere(orgId);

  let baseSerial: string | null = null;

  if (!position || position === "end" || !referenceId) {
    const tail = await tx.asset.findFirst({
      where: { ...base, rowOrder: { not: null } },
      orderBy: { rowOrder: "desc" },
      select: { serialnumber: true },
    });
    baseSerial = tail?.serialnumber ?? null;
  } else {
    const reference = await tx.asset.findFirst({
      where: { ...base, assetid: referenceId },
      select: { serialnumber: true },
    });
    if (!reference) throw new PropertyCodeError("reference_missing");
    baseSerial = reference.serialnumber ?? null;
  }

  if (!baseSerial || !baseSerial.trim()) {
    throw new PropertyCodeError("missing");
  }

  const codes: string[] = [];
  for (let index = 0; index < count; index += 1) {
    // Above: the block ends at base-1, so the first row is base-count.
    // Below / end: the block starts at base+1.
    const delta = position === "above" ? index - count : index + 1;
    const stepped = stepPropertyNumber(baseSerial, delta);
    if (!stepped.ok || stepped.value === null) {
      throw new PropertyCodeError(stepped.reason ?? "non_numeric");
    }
    codes.push(stepped.value);
  }
  return codes;
}

/**
 * Reject codes that already exist anywhere in the table. The `serialnumber`
 * and `assettag` columns are globally unique, so the lookup is intentionally
 * not scoped to the organization.
 */
async function assertNoCollisions(
  tx: Prisma.TransactionClient,
  codes: string[],
): Promise<void> {
  if (!codes.length) return;
  const existing = await tx.asset.findMany({
    where: {
      OR: [{ serialnumber: { in: codes } }, { assettag: { in: codes } }],
    },
    select: { serialnumber: true, assettag: true },
    take: 1,
  });
  if (existing.length) {
    const taken = existing[0];
    const conflict =
      codes.find(
        (code) => code === taken.serialnumber || code === taken.assettag,
      ) ?? codes[0];
    throw new PropertyCodeError("conflict", conflict);
  }
}
