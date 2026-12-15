/**
 * Bulk CLI importer for MSF_Occupied_Houses_FINAL.xlsx.
 *
 * Usage:
 *   npx tsx scripts/import-house-register.ts --file ./MSF_Occupied_Houses_FINAL.xlsx [--org <orgId>] [--dry-run]
 */
import fs from "node:fs/promises";
import path from "node:path";
import prisma from "../src/lib/prisma";
import {
  commitHouseRegisterImport,
  previewHouseRegisterImport,
} from "../src/lib/occupied-houses/occupied-houses-import";

function getArg(flag: string): string | undefined {
  const idx = process.argv.indexOf(flag);
  if (idx === -1) return undefined;
  return process.argv[idx + 1];
}

async function main() {
  const fileArg = getArg("--file");
  if (!fileArg) {
    console.error(
      "Usage: npx tsx scripts/import-house-register.ts --file <path-to-xlsx> [--org <orgId>] [--dry-run]",
    );
    process.exit(1);
  }

  const dryRun = process.argv.includes("--dry-run");
  const orgArg = getArg("--org");

  const resolvedPath = path.resolve(process.cwd(), fileArg);
  const buffer = await fs.readFile(resolvedPath);

  const org = orgArg
    ? await prisma.organization.findUnique({ where: { id: orgArg } })
    : await prisma.organization.findFirst({ orderBy: { createdAt: "asc" } });

  if (!org) {
    console.error("Organization not found.");
    process.exit(1);
  }

  console.log(`Organization: ${org.name} (${org.id})`);
  console.log(`File: ${resolvedPath}`);

  if (dryRun) {
    const preview = await previewHouseRegisterImport(org.id, buffer);
    console.log("DRY-RUN PREVIEW:");
    console.log(JSON.stringify(preview, null, 2));
    return;
  }

  const result = await commitHouseRegisterImport({
    organizationId: org.id,
    fileName: path.basename(resolvedPath),
    buffer,
    userId: null,
  });

  console.log("IMPORT COMMITTED:");
  console.log(JSON.stringify(result, null, 2));
}

main()
  .catch((err) => {
    console.error("Import failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
