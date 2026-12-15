import React from "react";
import Breadcrumb from "@/components/Breadcrumb";
import AllocatedHousesRegisterClient from "@/ui/houses/allocated/AllocatedHousesRegisterClient";
import { auth } from "@/lib/auth";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getOrganizationContext } from "@/lib/organization-context";
import {
  getAllocatedHousesSummary,
  queryAllocatedHouses,
} from "@/lib/occupied-houses/occupied-houses-query";

export const metadata = {
  title: "Asset Tracker - Allocated Houses",
  description:
    "Official MSF Occupied Houses register and live House Queue allocations.",
};

export default async function AllocatedHousesPage() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session?.user) {
    redirect("/login");
  }

  const ctx = await getOrganizationContext();
  const orgId = ctx?.organization?.id;
  if (!orgId) {
    redirect("/");
  }

  const capabilities = {
    view: ctx.permissions.has("house_queue:view"),
    allocate: ctx.permissions.has("house_queue:allocate"),
    manage: ctx.permissions.has("house_queue:manage"),
    audit: ctx.permissions.has("house_queue:audit"),
  };
  if (!capabilities.view) {
    redirect("/");
  }

  const [initialList, initialSummary] = await Promise.all([
    queryAllocatedHouses(orgId, { page: 1, pageSize: 50 }),
    getAllocatedHousesSummary(orgId),
  ]);

  return (
    <div className="space-y-6">
      <Breadcrumb
        options={[
          { label: "Home", href: "/" },
          { label: "House Hold", href: "/household/register" },
          { label: "Allocated Houses", href: "/houses/allocated" },
        ]}
      />
      <AllocatedHousesRegisterClient
        initialList={initialList}
        initialSummary={initialSummary}
        capabilities={capabilities}
      />
    </div>
  );
}

export const dynamic = "force-dynamic";
