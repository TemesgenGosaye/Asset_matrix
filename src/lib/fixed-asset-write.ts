import type { Prisma } from "@prisma/client";
import {
  generateRowOrderBetween,
  RowOrderGapError,
  rowOrderForIndex,
} from "@/lib/row-order";

export type InsertPosition = "above" | "below" | "end";

function orgWhere(orgId: string): Prisma.assetWhereInput {
  return orgId ? { organizationId: orgId } : {};
}

/**
 * Compute the `rowOrder` value for an insertion relative to a reference row.
 * - `above`/`below`: immediately before/after the reference row.
 * - `end` (or no reference): after the current last row.
 */
export async function computeRowOrder(
  tx: Prisma.TransactionClient,
  orgId: string,
  position: InsertPosition | undefined,
  referenceId: string | null | undefined,
): Promise<string> {
  const base = orgWhere(orgId);

  const last = async () =>
    tx.asset.findFirst({
      where: { ...base, rowOrder: { not: null } },
      orderBy: { rowOrder: "desc" },
      select: { rowOrder: true },
    });

  if (!position || position === "end" || !referenceId) {
    const tail = await last();
    return generateRowOrderBetween(tail?.rowOrder?.toString() ?? null, null);
  }

  const reference = await tx.asset.findFirst({
    where: { ...base, assetid: referenceId },
    select: { assetid: true, rowOrder: true },
  });
  if (!reference) throw new Error("Reference asset not found");

  if (reference.rowOrder === null) {
    const tail = await last();
    return generateRowOrderBetween(tail?.rowOrder?.toString() ?? null, null);
  }

  const refOrder = reference.rowOrder;

  if (position === "above") {
    const previous = await tx.asset.findFirst({
      where: { ...base, rowOrder: { lt: refOrder } },
      orderBy: { rowOrder: "desc" },
      select: { rowOrder: true },
    });
    return generateRowOrderBetween(
      previous?.rowOrder?.toString() ?? null,
      refOrder.toString(),
    );
  }

  const next = await tx.asset.findFirst({
    where: { ...base, rowOrder: { gt: refOrder } },
    orderBy: { rowOrder: "asc" },
    select: { rowOrder: true },
  });
  return generateRowOrderBetween(
    refOrder.toString(),
    next?.rowOrder?.toString() ?? null,
  );
}

/**
 * Renumber every row in an organization with wide gaps. Only invoked when the
 * numeric precision between two neighbours is exhausted (rare).
 */
export async function rebalanceRowOrders(
  tx: Prisma.TransactionClient,
  orgId: string,
): Promise<void> {
  const rows = await tx.asset.findMany({
    where: orgWhere(orgId),
    orderBy: [
      { rowOrder: { sort: "asc", nulls: "last" } },
      { creation_date: "asc" },
      { assetid: "asc" },
    ],
    select: { assetid: true },
  });

  for (let index = 0; index < rows.length; index += 1) {
    await tx.asset.update({
      where: { assetid: rows[index].assetid },
      data: { rowOrder: rowOrderForIndex(index) },
    });
  }
}

/** Compute a row order, transparently rebalancing once if the gap is exhausted. */
export async function computeRowOrderWithRebalance(
  tx: Prisma.TransactionClient,
  orgId: string,
  position: InsertPosition | undefined,
  referenceId: string | null | undefined,
): Promise<string> {
  try {
    return await computeRowOrder(tx, orgId, position, referenceId);
  } catch (error) {
    if (!(error instanceof RowOrderGapError)) throw error;
    await rebalanceRowOrders(tx, orgId);
    return computeRowOrder(tx, orgId, position, referenceId);
  }
}
