"use client";
import React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useT } from "@/lib/i18n/react";

const BREADCRUMB_KEYS: Record<string, string> = {
  Home: "breadcrumb.home",
  Dashboard: "nav.dashboard",
  "Facility & House": "nav.section.housing",
  "House Dashboard": "hams.dashboard.title",
  Assets: "nav.assets",
  Employees: "nav.employees",
  Users: "nav.users",
  Settings: "chrome.settings",
  Notifications: "nav.notifications",
  "House Request": "nav.houseRequest",
  "House Register": "nav.houseRegister",
  "House Queue": "nav.houseQueue",
  Allocated: "nav.houseAllocated",
  Terminated: "nav.houseTerminated",
  Inspections: "nav.houseInspections",
  "Pay Rent": "nav.payRent",
  Accessories: "nav.accessories",
  Consumables: "nav.consumables",
  Components: "nav.components",
  Licences: "nav.licences",
  Locations: "nav.locations",
  Manufacturers: "nav.manufacturers",
  Suppliers: "nav.suppliers",
  Models: "nav.models",
  Reports: "nav.reports",
  Approvals: "nav.approvals",
  Maintenance: "nav.maintenance",
  Procurement: "nav.procurement",
  Administration: "nav.section.administration",
};

interface BreadcrumbOption {
  label: string;
  labelKey?: string;
  href?: string;
  current?: boolean;
}

const Breadcrumb = ({ options }: { options: BreadcrumbOption[] }) => {
  const t = useT();
  const resolveLabel = (option: BreadcrumbOption) => {
    const key = option.labelKey ?? BREADCRUMB_KEYS[option.label];
    if (!key) return option.label;
    const translated = t(key);
    return translated === key ? option.label : translated;
  };

  return (
    <nav aria-label="breadcrumb">
      <ol className="text-muted-foreground flex items-center gap-2 text-sm">
        {options.map((option, index) => (
          <li key={index} className="flex items-center gap-2">
            {index > 0 && <ChevronRight className="h-4 w-4" />}
            {index === options.length - 1 ? (
              <span className="text-foreground font-medium">
                {resolveLabel(option)}
              </span>
            ) : (
              <Link
                href={option.href ?? "#"}
                className="hover:text-foreground transition-colors"
              >
                {resolveLabel(option)}
              </Link>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
};

export default Breadcrumb;
