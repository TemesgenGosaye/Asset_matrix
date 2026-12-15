import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import ExcelJS from "exceljs";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import pg from "pg";

type ImportType = "occupied" | "free";
type Args = {
  file: string;
  type: ImportType;
  org?: string;
  commit: boolean;
  period: string;
  importKey: string;
  report?: string;
};

type ParsedRow = {
  sourceRow: number;
  serialNo: string | null;
  employeeName: string | null;
  houseNo: string | null;
  location: string;
  department: string | null;
  employeeIdNo: string | null;
  maleRaw: string | null;
  femaleRaw: string | null;
  totalRaw: string | null;
  maleCount: number | null | "invalid";
  femaleCount: number | null | "invalid";
  totalCount: number | null | "invalid";
  dependents: string | null;
  unauthorizedActivities: string | null;
  remarks: string | null;
};

const EXPECTED_HEADERS = [
  "ተ.ቁ",
  "የሠራተኛው ሙሉ ስም",
  "የቤት ቁጥር",
  "Location / የሰፈር ስም",
  "የሥራ ክፍል",
  "መለያ ቁጥር",
  "ወንድ",
  "ሴት",
  "ድምር",
  "በጥገኝነት የሚኖሩ ሙሉ ስም",
  "ያልተፈቀዱ ሥራዎች",
  "መግለጫ",
] as const;

const HEADER_ALIASES = [
  ["ተ", "serial", "no", "sr"],
  ["ሙሉ ስም", "employee", "name", "full name"],
  ["ቤት", "house"],
  ["location", "ሰፈር", "settlement"],
  ["ሥራ", "department", "dept"],
  ["መለያ", "employee id", "id no", "emp id"],
  ["ወንድ", "male"],
  ["ሴት", "female"],
  ["ድምር", "total"],
  ["ጥገኝ", "dependent"],
  ["ያልተፈቀ", "unauthor"],
  ["መግለጫ", "remark", "note"],
] as const;

function usage(): never {
  console.log(
    [
      "Usage:",
      "  node --experimental-strip-types scripts/import-register.ts --file <path> --type occupied|free --org <id-or-slug> [--commit] [--period 2025/2026] [--import-key key] [--report out.csv]",
      "",
      "Default is dry-run. Pass --commit to write.",
      "Import is additive and writes into existing HouseAllocation/Household records (no parallel register table).",
    ].join("\n"),
  );
  process.exit(0);
}

function parseArgs(argv: string[]): Args {
  const args: Args = {
    file: "",
    type: "occupied",
    commit: false,
    period: "2025/2026",
    importKey: `register-${new Date().toISOString().slice(0, 10)}`,
  };
  for (const arg of argv) {
    if (arg === "--commit") args.commit = true;
    else if (arg === "--dry-run") args.commit = false;
    else if (arg === "--help" || arg === "-h") usage();
    else if (arg.startsWith("--file=")) args.file = arg.slice("--file=".length);
    else if (arg.startsWith("--type=")) {
      const v = arg.slice("--type=".length);
      if (v !== "occupied" && v !== "free")
        throw new Error("--type must be occupied or free");
      args.type = v;
    } else if (arg.startsWith("--org=")) args.org = arg.slice("--org=".length);
    else if (arg.startsWith("--period="))
      args.period = arg.slice("--period=".length);
    else if (arg.startsWith("--import-key="))
      args.importKey = arg.slice("--import-key=".length);
    else if (arg.startsWith("--report="))
      args.report = arg.slice("--report=".length);
    else throw new Error(`Unknown argument: ${arg}`);
  }
  if (!args.file) throw new Error("Missing --file=<path>");
  if (!args.org) throw new Error("Missing --org=<organization id or slug>");
  return args;
}

function normalizeCellText(value: unknown): string {
  if (value == null) return "";
  if (typeof value === "string")
    return value
      .normalize("NFKC")
      .replace(/[\u0000-\u001F\u007F]/g, "")
      .trim();
  if (typeof value === "number") return String(value);
  if (typeof value === "boolean") return value ? "true" : "false";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  if (typeof value === "object" && value && "richText" in value) {
    const rich =
      (value as { richText?: Array<{ text?: string }> }).richText ?? [];
    return rich
      .map((r) => r.text ?? "")
      .join("")
      .normalize("NFKC")
      .replace(/[\u0000-\u001F\u007F]/g, "")
      .trim();
  }
  if (typeof value === "object" && value && "text" in value) {
    return String((value as { text?: string }).text ?? "")
      .normalize("NFKC")
      .replace(/[\u0000-\u001F\u007F]/g, "")
      .trim();
  }
  if (typeof value === "object" && value && "result" in value) {
    return normalizeCellText((value as { result?: unknown }).result);
  }
  return String(value)
    .normalize("NFKC")
    .replace(/[\u0000-\u001F\u007F]/g, "")
    .trim();
}

function normalizeKey(value: string): string {
  return normalizeCellText(value).replace(/\s+/g, " ").trim().toLowerCase();
}
function normalizeEmployeeId(value: string | null): string {
  const text = normalizeCellText(value ?? "");
  return text ? text.replace(/\s+/g, "").toUpperCase() : "";
}
function parseCount(value: string | null): number | null | "invalid" {
  if (value == null) return null;
  const text = value.trim();
  if (!text || text === "-") return null;
  if (!/^[0-9]+$/.test(text)) return "invalid";
  const n = Number(text);
  if (!Number.isSafeInteger(n) || n < 0) return "invalid";
  return n;
}
function isFreeRowName(name: string | null, remarks: string | null): boolean {
  const n = (name ?? "").trim();
  const r = (remarks ?? "").trim();
  return !n || n.includes("??") || r.includes("??");
}
function csvEscape(value: unknown): string {
  const text = value == null ? "" : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function validateHeaders(headers: string[]): string[] {
  const errors: string[] = [];
  if (headers.length < 12)
    errors.push(`Expected 12 columns, found ${headers.length}.`);
  for (let i = 0; i < EXPECTED_HEADERS.length; i += 1) {
    const actual = normalizeKey(headers[i] ?? "");
    if (!actual) {
      errors.push(
        `Missing header at column ${i + 1} (${EXPECTED_HEADERS[i]}).`,
      );
      continue;
    }
    const aliases = HEADER_ALIASES[i];
    const ok = aliases.some((a) => actual.includes(normalizeKey(a)));
    if (!ok)
      errors.push(
        `Unexpected header at column ${i + 1}: "${headers[i] ?? ""}" expected like "${EXPECTED_HEADERS[i]}".`,
      );
  }
  return errors;
}

function parseRow(values: unknown[], sourceRow: number): ParsedRow {
  const raw = (i: number): string | null => {
    const v = normalizeCellText(values[i]);
    return v === "" ? null : v;
  };
  return {
    sourceRow,
    serialNo: raw(0),
    employeeName: raw(1),
    houseNo: raw(2),
    location: raw(3) ?? "Unassigned Location",
    department: raw(4),
    employeeIdNo: raw(5),
    maleRaw: raw(6),
    femaleRaw: raw(7),
    totalRaw: raw(8),
    maleCount: parseCount(raw(6)),
    femaleCount: parseCount(raw(7)),
    totalCount: parseCount(raw(8)),
    dependents: raw(9),
    unauthorizedActivities: raw(10),
    remarks: raw(11),
  };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const stat = fs.statSync(args.file);
  if (!stat.isFile()) throw new Error(`File not found: ${args.file}`);
  if (stat.size > 10 * 1024 * 1024)
    throw new Error("File exceeds 10 MB limit.");
  const ext = path.extname(args.file).toLowerCase();
  if (![".xlsx", ".xlsm"].includes(ext))
    throw new Error("Only .xlsx/.xlsm files are supported.");

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(args.file);
  const ws = workbook.worksheets[0];
  if (!ws) throw new Error("Workbook has no worksheets.");

  let headerRowNumber = -1;
  let headers: string[] = [];
  ws.eachRow((row, rowNumber) => {
    if (headerRowNumber !== -1) return;
    const values: string[] = [];
    for (let i = 1; i <= 12; i += 1)
      values.push(normalizeCellText(row.getCell(i).value));
    const joined = normalizeKey(values.join(" "));
    if (
      joined.includes("employee") ||
      joined.includes("?? ??") ||
      joined.includes("house")
    ) {
      headerRowNumber = rowNumber;
      headers = values;
    }
  });
  if (headerRowNumber === -1)
    throw new Error(
      "Could not find header row (row containing employee/house headers).",
    );
  const headerErrors = validateHeaders(headers);
  if (headerErrors.length) {
    throw new Error(
      `Header validation failed:\n- ${headerErrors.join("\n- ")}`,
    );
  }

  const rows: ParsedRow[] = [];
  ws.eachRow((row, rowNumber) => {
    if (rowNumber <= headerRowNumber) return;
    const values: unknown[] = [];
    for (let i = 1; i <= 12; i += 1) values.push(row.getCell(i).value);
    if (values.every((v) => normalizeCellText(v) === "")) return;
    // skip repeated header rows
    const probe = values.map((v) => normalizeCellText(v));
    if (
      normalizeKey(probe.join(" ")).includes("employee full name") ||
      normalizeKey(probe.join(" ")).includes("?? ??")
    )
      return;
    rows.push(parseRow(values, rowNumber));
  });

  const warnings: string[] = [];
  const seenHouseLocation = new Map<string, number[]>();
  const byLocation = new Map<string, number>();
  for (const row of rows) {
    byLocation.set(row.location, (byLocation.get(row.location) ?? 0) + 1);
    if (!row.houseNo) warnings.push(`Row ${row.sourceRow}: blank house number`);
    if (
      [row.maleCount, row.femaleCount, row.totalCount].includes(
        "invalid" as never,
      )
    ) {
      warnings.push(
        `Row ${row.sourceRow}: invalid numeric family count (raw kept as text)`,
      );
    }
    if (
      args.type === "occupied" &&
      isFreeRowName(row.employeeName, row.remarks)
    ) {
      warnings.push(
        `Row ${row.sourceRow}: occupied import row looks free/blank`,
      );
    }
    if (args.type === "free" && !isFreeRowName(row.employeeName, row.remarks)) {
      warnings.push(
        `Row ${row.sourceRow}: free import row contains occupant name`,
      );
    }
    const hl = `${normalizeKey(row.location)}::${normalizeKey(row.houseNo ?? "")}`;
    if (row.houseNo) {
      const arr = seenHouseLocation.get(hl) ?? [];
      arr.push(row.sourceRow);
      seenHouseLocation.set(hl, arr);
    }
  }
  for (const [key, list] of seenHouseLocation) {
    if (list.length > 1)
      warnings.push(
        `Duplicate house number within location (${key}): rows ${list.join(", ")}`,
      );
  }

  const dbUrl = process.env.DATABASE_URL_NEON || process.env.DATABASE_URL;
  if (!dbUrl) throw new Error("DATABASE_URL_NEON or DATABASE_URL is required");
  const pool = new pg.Pool({ connectionString: dbUrl });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });
  const reportPath =
    args.report ??
    path.resolve(
      process.cwd(),
      `register-import-unmatched-${args.importKey}.csv`,
    );

  try {
    const org = await prisma.organization.findFirst({
      where: { OR: [{ id: args.org }, { slug: args.org }] },
      select: { id: true, slug: true, name: true },
    });
    if (!org) throw new Error(`Organization not found: ${args.org}`);

    const allocations = await prisma.houseAllocation.findMany({
      where: {
        organizationId: org.id,
        status: {
          in: [
            "allocated",
            "pending_release",
            "release_pending",
            "released_pending_inspection",
          ] as never[],
        },
      },
      select: {
        id: true,
        householdId: true,
        status: true,
        familyMale: true,
        familyFemale: true,
        familyTotal: true,
        dependentsText: true,
        unauthorizedActivities: true,
        remarks: true,
        household: { select: { id: true, houseNumber: true, block: true } },
        employee: {
          select: { employeeNumber: true, firstname: true, lastname: true },
        },
      },
    });
    const byHouseAndEmp = new Map<string, typeof allocations>();
    const byHouse = new Map<string, typeof allocations>();
    for (const a of allocations) {
      const houseKey = normalizeKey(a.household?.houseNumber ?? "");
      const empKey = normalizeEmployeeId(a.employee?.employeeNumber ?? "");
      if (!houseKey) continue;
      (byHouse.get(houseKey) ?? byHouse.set(houseKey, []).get(houseKey)!).push(
        a,
      );
      if (empKey) {
        const k = `${houseKey}::${empKey}`;
        (byHouseAndEmp.get(k) ?? byHouseAndEmp.set(k, []).get(k)!).push(a);
      }
    }

    const unmatched: Array<{ row: ParsedRow; reason: string }> = [];
    let updated = 0;
    let unchanged = 0;
    let wouldUpdate = 0;
    let missingHousehold = 0;

    for (const row of rows) {
      const houseKey = normalizeKey(row.houseNo ?? "");
      const empKey = normalizeEmployeeId(row.employeeIdNo);
      if (!houseKey) {
        unmatched.push({ row, reason: "Missing house number" });
        continue;
      }
      if (
        [row.maleCount, row.femaleCount, row.totalCount].includes(
          "invalid" as never,
        )
      ) {
        unmatched.push({
          row,
          reason: "Invalid family count; expected non-negative integer or '-'",
        });
        continue;
      }

      let candidates = empKey
        ? (byHouseAndEmp.get(`${houseKey}::${empKey}`) ?? [])
        : [];
      if (candidates.length === 0 && !empKey && row.employeeName) {
        const nameKey = normalizeKey(row.employeeName);
        candidates = (byHouse.get(houseKey) ?? []).filter(
          (a) =>
            normalizeKey(
              `${a.employee?.firstname ?? ""} ${a.employee?.lastname ?? ""}`,
            ) === nameKey,
        );
      }
      if (candidates.length === 0 && args.type === "free") {
        // Free rows are reconciled by house; they do not require an active allocation.
        const household = await prisma.household.findFirst({
          where: {
            organizationId: org.id,
            houseNumber: {
              equals: row.houseNo ?? undefined,
              mode: "insensitive",
            } as never,
          },
          select: { id: true, block: true },
        });
        if (!household) {
          missingHousehold += 1;
          unmatched.push({
            row,
            reason: "Free-house row: household not found",
          });
          continue;
        }
        const needsBlock =
          !household.block &&
          row.location &&
          row.location !== "Unassigned Location";
        if (needsBlock) {
          wouldUpdate += 1;
          if (args.commit) {
            await prisma.household.update({
              where: { id: household.id },
              data: { block: row.location },
            });
            updated += 1;
          }
        } else {
          unchanged += 1;
        }
        continue;
      }

      if (candidates.length !== 1) {
        unmatched.push({
          row,
          reason:
            candidates.length === 0
              ? "No exact active allocation match (house number + employee ID/name)"
              : "Multiple active allocations matched; refused to guess",
        });
        continue;
      }

      const match = candidates[0];
      const data = {
        familyMale: (row.maleCount === "invalid" ? null : row.maleCount) as
          number | null,
        familyFemale: (row.femaleCount === "invalid"
          ? null
          : row.femaleCount) as number | null,
        familyTotal: (row.totalCount === "invalid" ? null : row.totalCount) as
          number | null,
        dependentsText: row.dependents,
        unauthorizedActivities: row.unauthorizedActivities,
        remarks: row.remarks,
      };
      const changed =
        match.familyMale !== data.familyMale ||
        match.familyFemale !== data.familyFemale ||
        match.familyTotal !== data.familyTotal ||
        (match.dependentsText ?? null) !== data.dependentsText ||
        (match.unauthorizedActivities ?? null) !==
          data.unauthorizedActivities ||
        (match.remarks ?? null) !== data.remarks ||
        ((match.household?.block ?? null) !== row.location &&
          row.location !== "Unassigned Location");

      if (!changed) {
        unchanged += 1;
        continue;
      }
      wouldUpdate += 1;
      if (!args.commit) continue;

      await prisma.$transaction(async (tx) => {
        await tx.houseAllocation.update({ where: { id: match.id }, data });
        if (
          match.householdId &&
          row.location &&
          row.location !== "Unassigned Location"
        ) {
          await tx.household.update({
            where: { id: match.householdId },
            data: { block: row.location },
          });
        }
        await tx.allocationRegisterAudit.create({
          data: {
            organizationId: org.id,
            allocationId: match.id,
            changedFields: Object.keys(data),
            beforeValues: {
              familyMale: match.familyMale,
              familyFemale: match.familyFemale,
              familyTotal: match.familyTotal,
              dependentsText: match.dependentsText,
              unauthorizedActivities: match.unauthorizedActivities,
              remarks: match.remarks,
            } as never,
            afterValues: data as never,
            source: "import",
          },
        });
        await tx.audit_logs.create({
          data: {
            action: "UPDATE",
            entity: "house_queue",
            entityId: match.id,
            details: JSON.stringify({
              source: "resident_register_import",
              importKey: args.importKey,
              type: args.type,
              sourceRow: row.sourceRow,
              location: row.location,
              houseNo: row.houseNo,
              employeeIdNo: row.employeeIdNo,
            }),
            ipAddress: "script",
            userAgent: "scripts/import-register.ts",
          },
        });
      });
      updated += 1;
    }

    if (args.commit) {
      for (const item of unmatched) {
        await prisma.importUnmatchedRow.upsert({
          where: {
            organizationId_importKey_sourceRow: {
              organizationId: org.id,
              importKey: args.importKey,
              sourceRow: item.row.sourceRow,
            },
          },
          update: {
            block: item.row.location,
            employeeName: item.row.employeeName,
            employeeId: item.row.employeeIdNo,
            houseNumber: item.row.houseNo,
            reason: item.reason,
            rawRow: item.row as never,
          },
          create: {
            organizationId: org.id,
            importKey: args.importKey,
            block: item.row.location,
            sourceRow: item.row.sourceRow,
            employeeName: item.row.employeeName,
            employeeId: item.row.employeeIdNo,
            houseNumber: item.row.houseNo,
            reason: item.reason,
            rawRow: item.row as never,
          },
        });
      }
    }

    const header = [
      "sourceRow",
      "location",
      "houseNo",
      "employeeIdNo",
      "employeeName",
      "reason",
      "maleRaw",
      "femaleRaw",
      "totalRaw",
      "dependents",
      "unauthorizedActivities",
      "remarks",
    ];
    const lines = [header.join(",")];
    for (const item of unmatched)
      lines.push(
        [
          item.row.sourceRow,
          item.row.location,
          item.row.houseNo ?? "",
          item.row.employeeIdNo ?? "",
          item.row.employeeName ?? "",
          item.reason,
          item.row.maleRaw ?? "",
          item.row.femaleRaw ?? "",
          item.row.totalRaw ?? "",
          item.row.dependents ?? "",
          item.row.unauthorizedActivities ?? "",
          item.row.remarks ?? "",
        ]
          .map(csvEscape)
          .join(","),
      );
    fs.writeFileSync(reportPath, lines.join("\n"), "utf8");

    const perLocation = [...byLocation.entries()]
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([location, count]) => ({ location, count }));
    const summary = {
      mode: args.commit ? "commit" : "dry-run",
      type: args.type,
      org: org.slug,
      file: path.basename(args.file),
      headerRow: headerRowNumber,
      rowsRead: rows.length,
      perLocation,
      warnings: warnings.slice(0, 50),
      warningCount: warnings.length,
      wouldUpdate,
      updated,
      unchanged,
      unmatched: unmatched.length,
      missingHousehold,
      reportPath,
      note: "No parallel register table is used. Import matches existing live allocations by house number + employee ID (or exact name when ID missing). Unmatched rows are never guessed.",
    };
    console.log(JSON.stringify(summary, null, 2));
    console.log("First 20 rows preview:");
    for (const row of rows.slice(0, 20)) {
      console.log(
        [
          row.sourceRow,
          row.location,
          row.houseNo ?? "",
          row.employeeIdNo ?? "",
          row.employeeName ?? "",
        ]
          .map(csvEscape)
          .join(","),
      );
    }
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
