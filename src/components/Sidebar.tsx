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

const NAV_ITEM_BASE =
  "sidebar-nav-item group relative flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-[13.5px] font-normal transition-colors duration-150 motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--sidebar-active-text)]";
const NAV_ITEM_ACTIVE =
  "bg-[var(--sidebar-active-bg)] font-medium text-[var(--sidebar-active-text)]";
const NAV_ITEM_IDLE =
  "text-chrome-muted hover:bg-chrome-hover hover:text-chrome-foreground";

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
      NAV_ITEM_BASE,
      collapsed && "justify-center px-2",
      active ? NAV_ITEM_ACTIVE : NAV_ITEM_IDLE,
    );
    const content = (
      <Link
        href={item.href}
        className={linkClasses}
        data-active={active ? "true" : undefined}
      >
        <Icon
          className={cn(
            "h-[17px] w-[17px] shrink-0 transition-colors duration-150",
            active
              ? "text-[var(--sidebar-active-text)]"
              : "text-[var(--sidebar-icon)] group-hover:text-[var(--sidebar-text)]",
          )}
          aria-hidden="true"
        />
        {!collapsed && (
          <span className="truncate tracking-[-0.01em]">{label}</span>
        )}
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
                      NAV_ITEM_BASE,
                      "justify-center px-2",
                      active ? NAV_ITEM_ACTIVE : NAV_ITEM_IDLE,
                    )}
                    data-active={active ? "true" : undefined}
                    aria-label={label}
                  >
                    <Icon
                      className={cn(
                        "h-[17px] w-[17px] shrink-0 transition-colors duration-150",
                        active
                          ? "text-[var(--sidebar-active-text)]"
                          : "text-[var(--sidebar-icon)] group-hover:text-[var(--sidebar-text)]",
                      )}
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
                  NAV_ITEM_BASE,
                  active
                    ? "font-medium text-[var(--sidebar-active-text)]"
                    : NAV_ITEM_IDLE,
                )}
                data-active={active ? "true" : undefined}
              >
                <Icon
                  className={cn(
                    "h-[17px] w-[17px] shrink-0 transition-colors duration-150",
                    active
                      ? "text-[var(--sidebar-active-text)]"
                      : "text-[var(--sidebar-icon)] group-hover:text-[var(--sidebar-text)]",
                  )}
                  aria-hidden="true"
                />
                <span className="flex-1 truncate text-left tracking-[-0.01em]">
                  {label}
                </span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 shrink-0 text-[var(--sidebar-icon)] transition-transform duration-200 motion-reduce:transition-none",
                    !open && "-rotate-90",
                  )}
                />
              </CollapsibleTrigger>
              <CollapsibleContent className="mt-0.5 ml-3.5 space-y-0.5 border-l border-[var(--sidebar-divider)] pl-2">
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
        "app-chrome sticky top-0 hidden h-[calc(100vh-var(--header-h))] self-start transition-[width] duration-300 ease-in-out motion-reduce:transition-none lg:flex lg:flex-col",
        "border-r",
        collapsed ? "w-16" : "w-64",
      )}
    >
      <div
        className={cn(
          "flex shrink-0 items-center border-b border-[var(--sidebar-divider)] px-2.5 py-2",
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
              className="h-8 w-8 rounded-lg text-[var(--sidebar-icon)] hover:bg-[var(--sidebar-hover-bg)] hover:text-[var(--sidebar-text)]"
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
        <div className="[&_input]:border-chrome-border [&_input]:bg-chrome-hover/60 [&_input]:text-chrome-foreground [&_input]:placeholder:text-chrome-muted [&_input]:focus-visible:ring-ring [&_svg]:text-chrome-muted border-b border-[var(--sidebar-divider)] px-3 py-2.5 [&_input]:rounded-lg">
          <SearchTypeahead />
        </div>
      )}

      <div className="sidebar-scroll flex-1 overflow-y-auto px-2 py-2">
        {filteredSections.map((section, index) => {
          const hasActiveChild = section.items.some((item) => {
            if (activeMap.get(item.key)) return true;
            return item.children?.some((child) => activeMap.get(child.key));
          });
          const sectionClasses = cn(
            "mb-1",
            index > 0 && "mt-1 border-t border-[var(--sidebar-divider)] pt-3",
          );
          const headingClasses =
            "group flex w-full items-center justify-between px-3 pb-1.5 pt-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#64748b] transition-colors duration-150 hover:text-[var(--sidebar-text)]";

          if (section.collapsible && !collapsed) {
            return (
              <Collapsible
                key={section.key}
                defaultOpen={hasActiveChild}
                className={sectionClasses}
              >
                <CollapsibleTrigger className={headingClasses}>
                  {section.titleKey ? t(section.titleKey) : section.title}
                  <ChevronDown className="h-3.5 w-3.5 transition-transform duration-200 group-data-[state=closed]:-rotate-90 motion-reduce:transition-none" />
                </CollapsibleTrigger>
                <CollapsibleContent>{renderItems(section)}</CollapsibleContent>
              </Collapsible>
            );
          }

          return (
            <div key={section.key} className={sectionClasses}>
              {!collapsed && (
                <p className={cn(headingClasses, "cursor-default")}>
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
