"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from "@/components/ui/collapsible";
import { ChevronDown, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import SearchTypeahead from "./SearchTypeahead";
import { useSession, type SessionUser } from "@/lib/auth-client";
import {
  DEFAULT_EXPANDED_NAV_GROUPS,
  isActivePath,
  resolveNavSections,
  type NavRegistryItem,
  type NavRegistrySection,
} from "@/lib/navigation/registry";
import { useNavigationPreferences } from "@/contexts/NavigationPreferencesContext";
import { useNavLabel } from "@/lib/navigation/labels";
import { useT } from "@/lib/i18n/react";
import { cn } from "@/lib/utils";

interface SidebarProps {
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  permissions?: string[];
  isAdmin?: boolean;
}

const Sidebar = React.memo(function Sidebar({
  collapsed,
  onCollapsedChange,
  permissions,
  isAdmin: isAdminProp,
}: SidebarProps) {
  const pathname = usePathname();
  const { data: session, isPending } = useSession();
  const user = session?.user as SessionUser | undefined;
  const isAdmin = isAdminProp ?? !!user?.isadmin;
  const { hiddenKeyList } = useNavigationPreferences();
  const labelFor = useNavLabel();
  const t = useT();

  const permissionSet = useMemo(
    () => (permissions ? new Set(permissions) : null),
    [permissions],
  );

  const navReady = typeof isAdminProp === "boolean" || !isPending;

  const filteredSections = useMemo<NavRegistrySection[]>(() => {
    if (!navReady) return [];
    return resolveNavSections({
      isAdmin,
      permissions: permissionSet,
      hiddenKeys: new Set(hiddenKeyList),
    });
  }, [isAdmin, navReady, permissionSet, hiddenKeyList]);

  const activeMap = useMemo(() => {
    const map = new Map<string, boolean>();
    const visit = (items: NavRegistryItem[]) => {
      items.forEach((item) => {
        map.set(item.key, isActivePath(pathname, item.href, item.exact));
        if (item.children) visit(item.children);
      });
    };
    filteredSections.forEach((section) => visit(section.items));
    return map;
  }, [pathname, filteredSections]);

  const [expanded, setExpanded] = useState<Set<string>>(
    () => new Set(DEFAULT_EXPANDED_NAV_GROUPS),
  );

  useEffect(() => {
    const activeGroups = new Set<string>();
    filteredSections.forEach((section) => {
      section.items.forEach((item) => {
        if (!item.children?.length) return;
        const active =
          activeMap.get(item.key) ||
          item.children.some((child) => activeMap.get(child.key));
        if (active) activeGroups.add(item.key);
      });
    });
    if (activeGroups.size) {
      setExpanded((prev) => {
        const next = new Set(prev);
        activeGroups.forEach((k) => next.add(k));
        return next;
      });
    }
  }, [activeMap, filteredSections, pathname]);

  const toggleGroup = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  const renderLeaf = (item: NavRegistryItem) => {
    const Icon = item.icon;
    const active = activeMap.get(item.key);
    const label = labelFor(item);
    const linkClasses = cn(
      "sidebar-nav-item group relative flex h-10 w-full items-center gap-3 rounded px-4 text-sm font-normal transition-colors duration-150",
      collapsed && "justify-center px-2",
      active
        ? "bg-[var(--sidebar-active-bg)] text-[var(--sidebar-active-text)] font-medium"
        : "text-chrome-muted hover:bg-chrome-hover hover:text-chrome-foreground",
    );
    const content = (
      <Link
        href={item.href}
        className={linkClasses}
        data-active={active ? "true" : undefined}
      >
        <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
        {!collapsed && <span className="truncate">{label}</span>}
      </Link>
    );

    if (collapsed) {
      return (
        <Tooltip key={item.key}>
          <TooltipTrigger asChild>{content}</TooltipTrigger>
          <TooltipContent side="right">
            <p>{label}</p>
          </TooltipContent>
        </Tooltip>
      );
    }

    return <React.Fragment key={item.key}>{content}</React.Fragment>;
  };

  const renderItems = (section: NavRegistrySection) => (
    <div className="space-y-0.5">
      {section.items.map((item) => {
        if (item.children?.length) {
          const Icon = item.icon;
          const label = labelFor(item);
          const active =
            activeMap.get(item.key) ||
            item.children.some((child) => activeMap.get(child.key));
          const open = expanded.has(item.key);

          if (collapsed) {
            return (
              <Tooltip key={item.key}>
                <TooltipTrigger asChild>
                  <button
                    type="button"
                    onClick={() => {
                      onCollapsedChange(false);
                      setExpanded((prev) => new Set(prev).add(item.key));
                    }}
                    className={cn(
                      "sidebar-nav-item group relative flex h-10 w-full items-center justify-center rounded px-2 text-sm font-normal transition-colors duration-150",
                      active
                        ? "bg-[var(--sidebar-active-bg)] font-medium text-[var(--sidebar-active-text)]"
                        : "text-chrome-muted hover:bg-chrome-hover hover:text-chrome-foreground",
                    )}
                    data-active={active ? "true" : undefined}
                    aria-label={label}
                  >
                    <Icon
                      className="h-[18px] w-[18px] shrink-0"
                      aria-hidden="true"
                    />
                  </button>
                </TooltipTrigger>
                <TooltipContent side="right">
                  <p>{label}</p>
                </TooltipContent>
              </Tooltip>
            );
          }

          return (
            <Collapsible
              key={item.key}
              open={open}
              onOpenChange={() => toggleGroup(item.key)}
            >
              <CollapsibleTrigger
                className={cn(
                  "sidebar-nav-item group relative flex h-10 w-full items-center gap-3 rounded px-4 text-sm font-normal transition-colors duration-150",
                  active
                    ? "font-medium text-[var(--sidebar-active-text)]"
                    : "text-chrome-muted hover:bg-chrome-hover hover:text-chrome-foreground",
                )}
                data-active={active ? "true" : undefined}
              >
                <Icon
                  className="h-[18px] w-[18px] shrink-0"
                  aria-hidden="true"
                />
                <span className="flex-1 truncate text-left">{label}</span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 shrink-0 transition-transform duration-200",
                    !open && "-rotate-90",
                  )}
                />
              </CollapsibleTrigger>
              <CollapsibleContent className="mt-0.5 space-y-0.5">
                {item.children.map((child) => renderLeaf(child))}
              </CollapsibleContent>
            </Collapsible>
          );
        }
        return renderLeaf(item);
      })}
    </div>
  );

  return (
    <aside
      role="navigation"
      aria-label="Main navigation"
      className={cn(
        "app-chrome sticky top-0 hidden h-[calc(100vh-var(--header-h))] self-start shadow-sm transition-[width] duration-300 ease-in-out lg:flex lg:flex-col",
        "border-r",
        collapsed ? "w-16" : "w-64",
      )}
    >
      <div
        className={cn(
          "flex shrink-0 items-center border-b border-[var(--sidebar-divider)] px-2 py-2",
          collapsed ? "justify-center" : "justify-end",
        )}
      >
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => onCollapsedChange(!collapsed)}
              aria-label={
                collapsed
                  ? t("chrome.expandSidebar")
                  : t("chrome.collapseSidebar")
              }
              className="h-8 w-8 rounded-md text-[var(--sidebar-icon)] hover:bg-[var(--sidebar-hover-bg)] hover:text-[var(--sidebar-text)]"
            >
              {collapsed ? (
                <PanelLeftOpen className="h-4 w-4" />
              ) : (
                <PanelLeftClose className="h-4 w-4" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">
            {collapsed
              ? t("chrome.expandSidebar")
              : t("chrome.collapseSidebar")}
          </TooltipContent>
        </Tooltip>
      </div>

      {!collapsed && (
        <div className="[&_input]:border-chrome-border [&_input]:bg-chrome-hover/60 [&_input]:text-chrome-foreground [&_input]:placeholder:text-chrome-muted [&_input]:focus-visible:ring-ring [&_svg]:text-chrome-muted border-b border-[var(--sidebar-divider)] px-3 py-2">
          <SearchTypeahead />
        </div>
      )}

      <div className="sidebar-scroll flex-1 overflow-y-auto px-2 py-2">
        {filteredSections.map((section) => {
          const hasActiveChild = section.items.some((item) => {
            if (activeMap.get(item.key)) return true;
            return item.children?.some((child) => activeMap.get(child.key));
          });

          if (section.collapsible && !collapsed) {
            return (
              <Collapsible
                key={section.key}
                defaultOpen={hasActiveChild}
                className="mb-2"
              >
                <CollapsibleTrigger className="group text-chrome-muted hover:text-chrome-foreground flex w-full items-center justify-between px-4 py-1.5 text-xs font-semibold tracking-wider uppercase transition-colors">
                  {section.titleKey ? t(section.titleKey) : section.title}
                  <ChevronDown className="text-chrome-muted h-3.5 w-3.5 transition-transform duration-200 group-data-[state=closed]:-rotate-90" />
                </CollapsibleTrigger>
                <CollapsibleContent>{renderItems(section)}</CollapsibleContent>
              </Collapsible>
            );
          }

          return (
            <div key={section.key} className="mb-2">
              {!collapsed && (
                <p className="text-chrome-muted px-4 py-1.5 text-xs font-semibold tracking-wider uppercase">
                  {section.titleKey ? t(section.titleKey) : section.title}
                </p>
              )}
              {renderItems(section)}
            </div>
          );
        })}
      </div>
    </aside>
  );
});

export default Sidebar;
