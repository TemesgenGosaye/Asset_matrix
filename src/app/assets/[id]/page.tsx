import React from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import Breadcrumb from "@/components/Breadcrumb";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import HistoryTimeline from "@/components/HistoryTimeline";
import {
  getAssetById,
  getLocationById,
  getDepartmentById,
  getUsers,
  getStatus,
  getManufacturers,
  getModel,
  getCategories,
  getUserAssets,
  getSuppliers,
  getEntityHistory,
} from "@/lib/data";
import prisma from "@/lib/prisma";
import { resolveFinanceNo } from "@/lib/asset-columns";
import {
  calculateDepreciation,
  formatCurrency,
  getMethodDisplayName,
  type DepreciationMethod,
} from "@/lib/depreciation";
import {
  calculateHealthScore,
  frequencyToDays,
  labelBgColor,
} from "@/lib/health-score";
import { getOrganizationContext } from "@/lib/organization-context";
import AssetDetailHeader from "./ui/AssetDetailHeader";
import AssetAttachments from "@/components/AssetAttachments";
import AssetLifecycle from "./ui/AssetLifecycle";
import AssetReservations from "./ui/AssetReservations";
import AssetTransfers from "./ui/AssetTransfers";
import AssetAssignment from "./ui/AssetAssignment";
import AssetCheckoutHistory from "./ui/AssetCheckoutHistory";
import { CustomFieldValue } from "@/components/CustomFieldValue";
import ReturnItemButton from "@/components/ReturnItemButton";

export const metadata = {
  title: "Asset Tracker - Asset Details",
  description: "Asset management tool",
};

function asCurrency(value) {
  if (value == null) return "-";
  const n = Number(value);
  if (Number.isNaN(n)) return String(value);
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "USD",
  }).format(n);
}

function booleanPill(val) {
  return (
    <Badge variant={val ? "success" : "muted"}>{val ? "Yes" : "No"}</Badge>
  );
}

function formatDate(value) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function MetricTile({ label, value, hint }) {
  return (
    <div className="metric-card flex min-w-0 flex-col justify-between">
      <p className="text-muted-foreground truncate text-[11px] leading-tight font-medium tracking-[0.03em] uppercase">
        {label}
      </p>
      <p className="text-foreground mt-1.5 truncate text-xl leading-tight font-semibold tracking-tight tabular-nums">
        {value}
      </p>
      {hint ? (
        <p className="text-muted-foreground mt-1 truncate text-[11px] leading-tight">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export default async function Page(props: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string | string[] }>;
}) {
  const params = await props.params;
  const searchParams = await props.searchParams;
  const initialEditOpen = searchParams.edit === "1";
  let isAdmin = true;
  let ctx: Awaited<ReturnType<typeof getOrganizationContext>> = null;
  try {
    ctx = await getOrganizationContext();
    isAdmin = ctx?.isAdmin ?? true;
  } catch {}
  // First: fetch the asset (needed by subsequent queries)
  let assetRaw;
  try {
    assetRaw = await getAssetById(params.id);
  } catch {
    notFound();
  }
  const asset = {
    ...assetRaw,
    purchaseprice:
      assetRaw.purchaseprice !== null && assetRaw.purchaseprice !== undefined
        ? Number(assetRaw.purchaseprice)
        : null,
  };

  // Then: fetch all independent data in parallel
  const [
    location,
    department,
    users,
    status,
    manufacturers,
    models,
    categories,
    suppliers,
    userAssets,
    historyEntries,
    depreciationSettings,
    maintenanceSchedules,
    customFieldDefs,
    customFieldValues,
    activeItemRequest,
  ] = await Promise.all([
    asset?.locationid ? getLocationById(asset.locationid) : null,
    asset?.departmentId ? getDepartmentById(asset.departmentId) : null,
    getUsers(),
    getStatus(),
    getManufacturers(),
    getModel(),
    getCategories(),
    getSuppliers(),
    getUserAssets(),
    getEntityHistory("asset", params.id),
    asset.assetcategorytypeid
      ? prisma.depreciation_settings.findUnique({
          where: { categoryId: asset.assetcategorytypeid },
        })
      : null,
    prisma.maintenance_schedules.findMany({
      where: { assetId: params.id },
      include: {
        user: { select: { userid: true, firstname: true, lastname: true } },
        maintenance_logs: {
          orderBy: { completedAt: "desc" },
          take: 1,
          select: { completedAt: true },
        },
      },
      orderBy: { nextDueDate: "asc" },
      take: 5,
    }),
    prisma.custom_field_definitions.findMany({
      where: { entityType: "asset", isActive: true },
      orderBy: { displayOrder: "asc" },
    }),
    prisma.custom_field_values.findMany({
      where: { entityId: params.id },
    }),
    // Find an active (approved) item request for this asset+user, for the Return button
    ctx?.userId
      ? prisma.itemRequest.findFirst({
          where: {
            entityType: "asset",
            entityId: params.id,
            userId: ctx.userId,
            status: "approved",
          },
        })
      : null,
  ]);

  // Compute depreciation if we have settings and a purchase price
  let depreciationData: {
    currentValue: number;
    accumulatedDepreciation: number;
    percentDepreciated: number;
  } | null = null;
  if (
    depreciationSettings &&
    asset.purchaseprice != null &&
    asset.creation_date
  ) {
    const result = calculateDepreciation({
      purchasePrice: asset.purchaseprice,
      purchaseDate: new Date(asset.creation_date),
      method: depreciationSettings.method as DepreciationMethod,
      usefulLifeYears: depreciationSettings.usefulLifeYears,
      salvagePercent: Number(depreciationSettings.salvagePercent),
    });
    depreciationData = result;
  }

  // Compute warranty status
  let warrantyStatus: {
    label: string;
    variant: "destructive" | "warning" | "success";
  } | null = null;
  if (asset.warrantyExpires) {
    const now = new Date();
    const expires = new Date(asset.warrantyExpires);
    const daysUntilExpiry = Math.ceil(
      (expires.getTime() - now.getTime()) / (1000 * 60 * 60 * 24),
    );
    if (daysUntilExpiry < 0) {
      warrantyStatus = { label: "Expired", variant: "destructive" };
    } else if (daysUntilExpiry <= 90) {
      warrantyStatus = {
        label: `Expiring Soon (${daysUntilExpiry}d)`,
        variant: "warning",
      };
    } else {
      warrantyStatus = { label: "Active", variant: "success" };
    }
  }
  // Compute health score from data already fetched
  const healthScoreMaintenanceData = (() => {
    if (maintenanceSchedules.length === 0)
      return { lastMaintenanceDate: null, maintenanceFrequencyDays: null };
    let lastDate: Date | null = null;
    let minFreqDays = Infinity;
    for (const schedule of maintenanceSchedules) {
      const freqDays = frequencyToDays(schedule.frequency);
      if (freqDays < minFreqDays) minFreqDays = freqDays;
      const log = schedule.maintenance_logs?.[0];
      if (log?.completedAt && (!lastDate || log.completedAt > lastDate)) {
        lastDate = log.completedAt;
      }
    }
    return {
      lastMaintenanceDate: lastDate,
      maintenanceFrequencyDays: minFreqDays === Infinity ? null : minFreqDays,
    };
  })();

  const healthScore = calculateHealthScore({
    purchaseDate: asset.purchasedate ? new Date(asset.purchasedate) : null,
    expectedEndOfLife: asset.expectedEndOfLife
      ? new Date(asset.expectedEndOfLife)
      : null,
    warrantyExpires: asset.warrantyExpires
      ? new Date(asset.warrantyExpires)
      : null,
    lastMaintenanceDate: healthScoreMaintenanceData.lastMaintenanceDate,
    maintenanceFrequencyDays:
      healthScoreMaintenanceData.maintenanceFrequencyDays,
    percentDepreciated: depreciationData?.percentDepreciated ?? null,
  });

  const cfValueMap = new Map(
    customFieldValues.map((v) => [v.fieldId, v.value]),
  );
  const customFields = customFieldDefs.map((def) => ({
    name: def.name,
    fieldType: def.fieldType,
    value: cfValueMap.get(def.id) ?? null,
  }));

  const userByAsset = userAssets.find((ua) => ua.assetid === asset.assetid);
  const assignedUser = userByAsset
    ? users.find((u) => u.userid === userByAsset.userid)
    : null;
  const assignedEmployee =
    userByAsset?.userid && ctx?.organization?.id
      ? await prisma.employee.findFirst({
          where: {
            organizationId: ctx.organization.id,
            userid: userByAsset.userid,
          },
          select: {
            employeeNumber: true,
            firstname: true,
            lastname: true,
            department: { select: { name: true } },
            user: { select: { email: true } },
          },
        })
      : null;
  const currentAssignment = userByAsset
    ? {
        userId: userByAsset.userid,
        name: assignedEmployee
          ? `${assignedEmployee.firstname} ${assignedEmployee.lastname}`.trim()
          : assignedUser
            ? `${assignedUser.firstname} ${assignedUser.lastname}`.trim()
            : userByAsset.userid,
        employeeNumber: assignedEmployee?.employeeNumber ?? null,
        department: assignedEmployee?.department?.name ?? null,
        email: assignedEmployee?.user?.email ?? assignedUser?.email ?? null,
      }
    : null;

  const statusName = asset.statustypeid
    ? status.find((s) => s.statustypeid === asset.statustypeid)?.statustypename
    : null;
  const manufacturerName = asset.manufacturerid
    ? manufacturers.find((m) => m.manufacturerid === asset.manufacturerid)
        ?.manufacturername
    : null;
  const modelName = asset.modelid
    ? models.find((m) => m.modelid === asset.modelid)?.modelname
    : null;
  const categoryName = asset.assetcategorytypeid
    ? categories.find(
        (c) => c.assetcategorytypeid === asset.assetcategorytypeid,
      )?.assetcategorytypename
    : null;
  const supplierName = asset.supplierid
    ? suppliers.find((s) => s.supplierid === asset.supplierid)?.suppliername
    : null;

  const breadcrumbOptions = [
    { label: "Home", href: "/" },
    { label: "Assets", href: "/assets" },
    { label: asset.assetname, href: `/assets/${asset.assetid}` },
  ];

  return (
    <div className="mx-auto w-full max-w-7xl">
      <Breadcrumb options={breadcrumbOptions} />
      <div className="flex w-full flex-col gap-4 pb-6">
        <AssetDetailHeader
          asset={asset}
          statuses={status}
          isAdmin={isAdmin}
          initialEditOpen={initialEditOpen}
        />

        <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
          <MetricTile
            label="Condition"
            value={statusName || "Not set"}
            hint={`Category: ${categoryName || "Not set"}`}
          />
          <MetricTile
            label="Assigned to"
            value={currentAssignment?.name || "Unassigned"}
            hint={currentAssignment?.department || "No department"}
          />
          <MetricTile
            label="Health score"
            value={`${healthScore.overall}/100`}
            hint={healthScore.label || "Not calculated"}
          />
          <MetricTile
            label="Warranty"
            value={warrantyStatus?.label || "No warranty"}
            hint={
              asset.warrantyExpires
                ? formatDate(asset.warrantyExpires)
                : "No expiry recorded"
            }
          />
        </div>

        <Tabs defaultValue="overview" className="w-full">
          <TabsList className="bg-muted/60 h-10 w-full justify-start gap-1 rounded-xl p-1 sm:w-auto">
            <TabsTrigger
              value="overview"
              className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
            >
              Overview
            </TabsTrigger>
            <TabsTrigger
              value="insights"
              className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
            >
              Insights
            </TabsTrigger>
            <TabsTrigger
              value="operations"
              className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
            >
              Operations
            </TabsTrigger>
            <TabsTrigger
              value="activity"
              className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
            >
              Files &amp; History
            </TabsTrigger>
          </TabsList>

          <TabsContent value="overview" className="mt-3 space-y-4">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <section className="detail-card md:col-span-1">
                <h2 className="text-muted-foreground mb-3 text-xs font-semibold tracking-wider uppercase">
                  Summary
                </h2>
                <dl className="grid grid-cols-1 gap-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-foreground-500">Asset ID</dt>
                    <dd className="text-foreground font-medium">
                      {asset.assetid}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-foreground-500">Category</dt>
                    <dd className="text-foreground font-medium">
                      {categoryName || "-"}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-foreground-500">Status</dt>
                    <dd className="text-foreground font-medium">
                      {statusName || "-"}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-foreground-500">Requestable</dt>
                    <dd className="font-medium">
                      {booleanPill(Boolean(asset.requestable))}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-foreground-500">Mobile</dt>
                    <dd className="font-medium">
                      {booleanPill(Boolean(asset.mobile))}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-foreground-500">Department</dt>
                    <dd className="font-medium">
                      {department
                        ? `${department.code ? department.code + " — " : ""}${department.name}`
                        : asset?.departmentCode
                          ? `${asset.departmentCode}`
                          : "-"}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-foreground-500">Finance No</dt>
                    <dd className="font-medium">
                      {resolveFinanceNo(asset) || "-"}
                    </dd>
                  </div>
                </dl>
              </section>

              <section className="detail-card">
                <h2 className="text-muted-foreground mb-3 text-xs font-semibold tracking-wider uppercase">
                  Specifications
                </h2>
                <dl className="grid grid-cols-1 gap-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-foreground-500">Manufacturer</dt>
                    <dd className="font-medium">{manufacturerName || "-"}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-foreground-500">Model</dt>
                    <dd className="font-medium">{modelName || "-"}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-foreground-500">Specs</dt>
                    <dd
                      className="max-w-[60%] truncate text-right font-medium"
                      title={asset.specs || undefined}
                    >
                      {asset.specs || "-"}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-foreground-500">Notes</dt>
                    <dd
                      className="max-w-[60%] truncate text-right font-medium"
                      title={asset.notes || undefined}
                    >
                      {asset.notes || "-"}
                    </dd>
                  </div>
                </dl>
              </section>

              <section className="detail-card">
                <h2 className="text-muted-foreground mb-3 text-xs font-semibold tracking-wider uppercase">
                  Procurement
                </h2>
                <dl className="grid grid-cols-1 gap-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-foreground-500">Supplier</dt>
                    <dd className="font-medium">{supplierName || "-"}</dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-foreground-500">Purchase Price</dt>
                    <dd className="font-medium">
                      {asCurrency(asset.purchaseprice)}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-foreground-500">Created</dt>
                    <dd className="font-medium">
                      {asset.creation_date
                        ? new Date(asset.creation_date).toLocaleString()
                        : "-"}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-foreground-500">Updated</dt>
                    <dd className="font-medium">
                      {asset.change_date
                        ? new Date(asset.change_date).toLocaleString()
                        : "-"}
                    </dd>
                  </div>
                </dl>
              </section>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <section className="detail-card">
                <h2 className="text-muted-foreground mb-3 text-xs font-semibold tracking-wider uppercase">
                  Assigned To
                </h2>
                {currentAssignment ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <span className="block truncate font-medium">
                          {currentAssignment.name}
                        </span>
                        <span className="text-foreground-500 block truncate text-sm">
                          {[
                            currentAssignment.employeeNumber
                              ? `Employee ${currentAssignment.employeeNumber}`
                              : null,
                            currentAssignment.department,
                            currentAssignment.email,
                          ]
                            .filter(Boolean)
                            .join(" · ") || "No contact details"}
                        </span>
                      </div>
                      <Link
                        href={`/user/${currentAssignment.userId}`}
                        className="text-primary shrink-0 text-sm font-medium hover:underline"
                      >
                        View
                      </Link>
                    </div>
                    {!isAdmin && userByAsset?.userid === ctx?.userId && (
                      <ReturnItemButton
                        requestId={activeItemRequest?.id}
                        entityId={asset.assetid}
                        entityName={asset.assetname}
                        entityType="asset"
                      />
                    )}
                  </div>
                ) : (
                  <p className="text-foreground-500 text-sm">
                    No employee assigned.
                  </p>
                )}
              </section>

              <section className="detail-card border-dashed md:col-span-2">
                <h2 className="text-muted-foreground mb-3 text-xs font-semibold tracking-wider uppercase">
                  Identifiers
                </h2>
                <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                  <div className="flex justify-between">
                    <span className="text-foreground-500">Asset Tag</span>
                    <span className="font-medium">{asset.assettag}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-foreground-500">
                      PID (Property ID)
                    </span>
                    <span className="font-medium">{asset.serialnumber}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-foreground-500">Reviews Date</span>
                    <span className="font-medium">
                      {formatDate(asset.reviewsDate)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-foreground-500">Remark</span>
                    <span className="font-medium">{asset.remark || "-"}</span>
                  </div>
                </div>
              </section>
            </div>

            {customFields.length > 0 && (
              <section className="detail-card">
                <h2 className="text-muted-foreground mb-3 text-xs font-semibold tracking-wider uppercase">
                  Custom Fields
                </h2>
                <dl className="grid grid-cols-1 gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3">
                  {customFields.map((cf) => (
                    <CustomFieldValue
                      key={cf.name}
                      name={cf.name}
                      fieldType={cf.fieldType}
                      value={cf.value}
                    />
                  ))}
                </dl>
              </section>
            )}
          </TabsContent>

          <TabsContent value="insights" className="mt-3">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <section className="detail-card">
                <h2 className="text-muted-foreground mb-3 text-xs font-semibold tracking-wider uppercase">
                  Health Score
                </h2>
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-1 text-sm font-semibold capitalize ${labelBgColor(healthScore.label)}`}
                    >
                      {healthScore.label}
                    </span>
                    <span className="text-2xl font-bold">
                      {healthScore.overall}
                    </span>
                  </div>
                  <dl className="grid grid-cols-1 gap-1.5 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-foreground-500">Age</dt>
                      <dd className="font-medium">
                        {healthScore.ageFactor}/25
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-foreground-500">Warranty</dt>
                      <dd className="font-medium">
                        {healthScore.warrantyFactor}/25
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-foreground-500">Maintenance</dt>
                      <dd className="font-medium">
                        {healthScore.maintenanceFactor}/25
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-foreground-500">Depreciation</dt>
                      <dd className="font-medium">
                        {healthScore.depreciationFactor}/25
                      </dd>
                    </div>
                  </dl>
                </div>
              </section>

              <section className="detail-card">
                <h2 className="text-muted-foreground mb-3 text-xs font-semibold tracking-wider uppercase">
                  Warranty
                </h2>
                <dl className="grid grid-cols-1 gap-2 text-sm">
                  <div className="flex justify-between">
                    <dt className="text-foreground-500">Status</dt>
                    <dd className="font-medium">
                      {warrantyStatus ? (
                        <Badge variant={warrantyStatus.variant}>
                          {warrantyStatus.label}
                        </Badge>
                      ) : (
                        <Badge variant="muted">No warranty</Badge>
                      )}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-foreground-500">Duration</dt>
                    <dd className="font-medium">
                      {asset.warrantyMonths
                        ? `${asset.warrantyMonths} months`
                        : "-"}
                    </dd>
                  </div>
                  <div className="flex justify-between">
                    <dt className="text-foreground-500">Expires</dt>
                    <dd className="font-medium">
                      {asset.warrantyExpires
                        ? new Date(asset.warrantyExpires).toLocaleDateString()
                        : "-"}
                    </dd>
                  </div>
                </dl>
              </section>

              <section className="detail-card">
                <h2 className="text-muted-foreground mb-3 text-xs font-semibold tracking-wider uppercase">
                  Depreciation
                </h2>
                {depreciationData && depreciationSettings ? (
                  <dl className="grid grid-cols-1 gap-2 text-sm">
                    <div className="flex justify-between">
                      <dt className="text-foreground-500">Method</dt>
                      <dd className="font-medium">
                        {getMethodDisplayName(
                          depreciationSettings.method as DepreciationMethod,
                        )}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-foreground-500">Useful Life</dt>
                      <dd className="font-medium">
                        {depreciationSettings.usefulLifeYears} years
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-foreground-500">Current Value</dt>
                      <dd className="font-medium text-green-700">
                        {formatCurrency(depreciationData.currentValue)}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-foreground-500">Depreciated</dt>
                      <dd className="font-medium text-red-600">
                        {formatCurrency(
                          depreciationData.accumulatedDepreciation,
                        )}{" "}
                        ({depreciationData.percentDepreciated.toFixed(1)}%)
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <p className="text-foreground-500 text-sm">
                    {asset.purchaseprice == null
                      ? "No purchase price set."
                      : "No depreciation settings for this category."}
                  </p>
                )}
              </section>

              <section className="detail-card">
                <h2 className="text-muted-foreground mb-3 text-xs font-semibold tracking-wider uppercase">
                  Maintenance
                </h2>
                {maintenanceSchedules.length > 0 ? (
                  <div className="space-y-2">
                    {maintenanceSchedules.map((schedule) => {
                      const isDue =
                        new Date(schedule.nextDueDate) <= new Date();
                      return (
                        <div
                          key={schedule.id}
                          className="flex items-center justify-between text-sm"
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-medium">
                              {schedule.title}
                            </p>
                            <p className="text-foreground-500 text-xs">
                              {schedule.frequency} &middot;{" "}
                              {schedule.user
                                ? `${schedule.user.firstname} ${schedule.user.lastname}`
                                : "Unassigned"}
                            </p>
                          </div>
                          <Badge
                            variant={isDue ? "destructive" : "info"}
                            className="ml-2 shrink-0"
                          >
                            {isDue
                              ? "Due"
                              : new Date(
                                  schedule.nextDueDate,
                                ).toLocaleDateString()}
                          </Badge>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <p className="text-foreground-500 text-sm">
                    No maintenance schedules.
                  </p>
                )}
              </section>
            </div>
          </TabsContent>

          <TabsContent value="operations" className="mt-3 space-y-4">
            <div className="space-y-4">
              {isAdmin && (
                <section className="detail-card">
                  <AssetAssignment
                    assetId={asset.assetid}
                    assetTag={asset.assettag}
                    currentAssignment={currentAssignment}
                  />
                </section>
              )}
              <section className="detail-card">
                <AssetLifecycle
                  assetId={asset.assetid}
                  currentStatus={statusName}
                  isAssigned={!!currentAssignment}
                  statuses={status}
                  isAdmin={isAdmin}
                />
              </section>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <section className="detail-card overflow-hidden">
                <AssetReservations
                  assetId={asset.assetid}
                  assetName={asset.assetname}
                />
              </section>
              {isAdmin && (
                <section className="detail-card overflow-hidden">
                  <AssetTransfers
                    assetId={asset.assetid}
                    currentUserId={userByAsset?.userid}
                    currentLocationId={asset.locationid ?? undefined}
                    currentOrgId={asset.organizationId ?? undefined}
                  />
                </section>
              )}
              {isAdmin && (
                <section className="detail-card overflow-hidden md:col-span-2">
                  <AssetCheckoutHistory
                    assetId={asset.assetid}
                    assetName={asset.assetname}
                  />
                </section>
              )}
            </div>
          </TabsContent>

          <TabsContent value="activity" className="mt-3 space-y-4">
            {isAdmin && (
              <div className="detail-card">
                <AssetAttachments assetId={asset.assetid} />
              </div>
            )}

            <div className="detail-card">
              <h2 className="text-muted-foreground mb-1 text-xs font-semibold tracking-wider uppercase">
                Asset History
              </h2>
              <Separator className="my-3" />
              <HistoryTimeline entries={historyEntries} entityType="asset" />
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}
