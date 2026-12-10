import type { Prisma } from "@prisma/client";
import {
  generateRowOrderBetween,
  generateRowOrderSequence,
  RowOrderGapError,
  rowOrderForIndex,
} from "@/lib/row-order";

export type InsertPosition = "above" | "below" | "end";

function orgWhere(orgId: string): Prisma.assetWhereInput {
  return orgId ? { organizationId: orgId } : {};
}

interface RowOrderNeighbours {
  previous: string | null;
  next: string | null;
}

/**
 * Resolve the two `rowOrder` values that bracket an insertion point.
 * For `above` the reference becomes `next`; for `below` it becomes
 * `previous`; for `end` (or an unknown reference) the tail is `previous`.
 */
async function resolveNeighbours(
  tx: Prisma.TransactionClient,
  orgId: string,
  position: InsertPosition | undefined,
  referenceId: string | null | undefined,
): Promise<RowOrderNeighbours> {
  const base = orgWhere(orgId);

  const last = async () =>
    tx.asset.findFirst({
      where: { ...base, rowOrder: { not: null } },
      orderBy: { rowOrder: "desc" },
      select: { rowOrder: true },
    });

  if (!position || position === "end" || !referenceId) {
    const tail = await last();
    return { previous: tail?.rowOrder?.toString() ?? null, next: null };
  }

  const reference = await tx.asset.findFirst({
    where: { ...base, assetid: referenceId },
    select: { assetid: true, rowOrder: true },
  });
  if (!reference) throw new Error("Reference asset not found");

  if (reference.rowOrder === null) {
    const tail = await last();
    return { previous: tail?.rowOrder?.toString() ?? null, next: null };
  }

  const refOrder = reference.rowOrder?.toString() ?? null;
  if (refOrder === null) {
    const tail = await last();
    return { previous: tail?.rowOrder?.toString() ?? null, next: null };
  }

  if (position === "above") {
    const previous = await tx.asset.findFirst({
      where: { ...base, rowOrder: { lt: reference.rowOrder } },
      orderBy: { rowOrder: "desc" },
      select: { rowOrder: true },
    });
    return { previous: previous?.rowOrder?.toString() ?? null, next: refOrder };
  }

  const next = await tx.asset.findFirst({
    where: { ...base, rowOrder: { gt: reference.rowOrder } },
    orderBy: { rowOrder: "asc" },
    select: { rowOrder: true },
  });
  return { previous: refOrder, next: next?.rowOrder?.toString() ?? null };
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
  const { previous, next } = await resolveNeighbours(
    tx,
    orgId,
    position,
    referenceId,
  );
  return generateRowOrderBetween(previous, next);
}

/**
 * Compute `count` ascending `rowOrder` values for a contiguous block inserted
 * at one position, so a batch of rows lands together in the requested order.
 */
export async function computeRowOrderSequence(
  tx: Prisma.TransactionClient,
  orgId: string,
  position: InsertPosition | undefined,
  referenceId: string | null | undefined,
  count: number,
): Promise<string[]> {
  const { previous, next } = await resolveNeighbours(
    tx,
    orgId,
    position,
    referenceId,
  );
  return generateRowOrderSequence(previous, next, count);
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

/**
 * Compute a block of `count` row orders, transparently rebalancing once if the
 * numeric precision between neighbours runs out.
 */
export async function computeRowOrderSequenceWithRebalance(
  tx: Prisma.TransactionClient,
  orgId: string,
  position: InsertPosition | undefined,
  referenceId: string | null | undefined,
  count: number,
): Promise<string[]> {
  try {
    return await computeRowOrderSequence(
      tx,
      orgId,
      position,
      referenceId,
      count,
    );
  } catch (error) {
    if (!(error instanceof RowOrderGapError)) throw error;
    await rebalanceRowOrders(tx, orgId);
    return computeRowOrderSequence(tx, orgId, position, referenceId, count);
  }
}
