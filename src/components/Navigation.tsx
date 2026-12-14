"use client";

import React, {
  useEffect,
  useState,
  useCallback,
  useOptimistic,
  useTransition,
} from "react";
import Link from "next/link";
import { useSession, signOut, type SessionUser } from "@/lib/auth-client";
import GlobalSearch from "./GlobalSearch";
import {
  Search,
  X,
  Loader2,
  Bell,
  Check,
  Settings,
  User,
  LogOut,
  Sparkles,
  SlidersHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { BrandLogo } from "@/components/BrandLockup";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import ThemeSwitcher from "./ThemeSwitcher";
import LanguageSwitcher from "./LanguageSwitcher";
import { useT, type TranslateFn } from "@/lib/i18n/react";
import { ASSISTANT_BRAND } from "@/lib/ai/brand";
import { TOGGLE_ASSISTANT_EVENT } from "@/lib/ai/events";
import { notify } from "@/lib/feedback/notify";
import { notificationCategoryStyle } from "@/ui/notifications/category-styles";

interface Notification {
  id: string;
  type: string;
  category: string;
  title: string;
  body: string;
  icon: string | null;
  link: string | null;
  metadata: string | null;
  readAt: string | null;
  createdAt: string;
}

interface NavigationProps {
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
}

function formatTimeAgo(dateString: string, t: TranslateFn): string {
  const now = Date.now();
  const then = new Date(dateString).getTime();
  const diffMs = now - then;
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return t("chrome.justNow");
  if (diffMin < 60) return t("chrome.minutesAgo", { count: String(diffMin) });
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return t("chrome.hoursAgo", { count: String(diffHours) });
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return t("chrome.daysAgo", { count: String(diffDays) });
  return new Date(dateString).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

const Navigation = React.memo(function Navigation({
  sidebarCollapsed,
  onToggleSidebar,
}: NavigationProps) {
  const t = useT();
  const [searchOpen, setSearchOpen] = useState(false);
  const router = useRouter();
  const { data: session } = useSession();
  const user = session?.user as SessionUser | undefined;

  const handleLogout = async () => {
    await signOut();
    router.push("/login");
    router.refresh();
  };

  type NotifState = { notifications: Notification[]; unreadCount: number };
  type OptimisticAction =
    | { type: "markRead"; id: string }
    | { type: "markAllReadDisplayed" }
    | { type: "delete"; id: string }
    | { type: "deleteAll" };

  const [state, setState] = useState<NotifState>({
    notifications: [],
    unreadCount: 0,
  });
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [isPending, startTransition] = useTransition();
  const [optimisticState, applyOptimistic] = useOptimistic<
    NotifState,
    OptimisticAction
  >(state, (current, action): NotifState => {
    switch (action.type) {
      case "markRead": {
        const target = current.notifications.find((n) => n.id === action.id);
        const wasUnread = target?.readAt == null;
        return {
          notifications: current.notifications.map((n) =>
            n.id === action.id ? { ...n, readAt: new Date().toISOString() } : n,
          ),
          unreadCount: wasUnread
            ? Math.max(0, current.unreadCount - 1)
            : current.unreadCount,
        };
      }
      case "markAllReadDisplayed": {
        const displayedPending = current.notifications.filter(
          (n) => n.readAt == null,
        ).length;
        return {
          notifications: current.notifications.map((n) =>
            n.readAt == null ? { ...n, readAt: new Date().toISOString() } : n,
          ),
          unreadCount: Math.max(0, current.unreadCount - displayedPending),
        };
      }
      case "delete": {
        const target = current.notifications.find((n) => n.id === action.id);
        const wasUnread = target?.readAt == null;
        return {
          notifications: current.notifications.filter(
            (n) => n.id !== action.id,
          ),
          unreadCount: wasUnread
            ? Math.max(0, current.unreadCount - 1)
            : current.unreadCount,
        };
      }
      case "deleteAll":
        return { notifications: [], unreadCount: 0 };
    }
  });

  const fetchNotifications = useCallback(async () => {
    if (!session?.user?.id) return;
    setNotificationsLoading(true);
    try {
      const response = await fetch("/api/notifications?limit=10");
      if (response.ok) {
        const data = await response.json();
        setState({
          notifications: data.notifications || [],
          unreadCount: data.unreadCount || 0,
        });
      }
    } catch (error) {
      console.error("Failed to fetch notifications:", error);
    } finally {
      setNotificationsLoading(false);
    }
  }, [session?.user?.id]);

  const markAsRead = (id: string) => {
    startTransition(async () => {
      applyOptimistic({ type: "markRead", id });
      try {
        const response = await fetch(`/api/notifications/${id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ read: true }),
        });
        if (!response.ok) throw new Error("Request failed");
        setState((prev) => {
          const target = prev.notifications.find((n) => n.id === id);
          const wasUnread = target?.readAt == null;
          return {
            notifications: prev.notifications.map((n) =>
              n.id === id ? { ...n, readAt: new Date().toISOString() } : n,
            ),
            unreadCount: wasUnread
              ? Math.max(0, prev.unreadCount - 1)
              : prev.unreadCount,
          };
        });
      } catch (error) {
        console.error("Failed to mark notification as read:", error);
        notify.error("Couldn't mark as read");
      }
    });
  };

  const markAllReadDisplayed = () => {
    if (optimisticState.unreadCount === 0) return;
    startTransition(async () => {
      applyOptimistic({ type: "markAllReadDisplayed" });
      try {
        const response = await fetch("/api/notifications/read-all", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({}),
        });
        if (!response.ok) throw new Error("Request failed");
        setState((prev) => ({
          notifications: prev.notifications.map((n) =>
            n.readAt == null ? { ...n, readAt: new Date().toISOString() } : n,
          ),
          unreadCount: 0,
        }));
      } catch (error) {
        console.error("Failed to mark all notifications as read:", error);
        notify.error("Couldn't mark all as read");
        fetchNotifications();
      }
    });
  };

  const deleteNotification = (id: string) => {
    startTransition(async () => {
      applyOptimistic({ type: "delete", id });
      try {
        const response = await fetch(`/api/notifications/${id}`, {
          method: "DELETE",
        });
        if (!response.ok) throw new Error("Request failed");
        setState((prev) => {
          const target = prev.notifications.find((n) => n.id === id);
          const wasUnread = target?.readAt == null;
          return {
            notifications: prev.notifications.filter((n) => n.id !== id),
            unreadCount: wasUnread
              ? Math.max(0, prev.unreadCount - 1)
              : prev.unreadCount,
          };
        });
        notify.success("Notification deleted");
      } catch (error) {
        console.error("Failed to delete notification:", error);
        notify.error("Failed to delete notification");
      }
    });
  };

  const deleteAllNotifications = () => {
    startTransition(async () => {
      applyOptimistic({ type: "deleteAll" });
      try {
        const response = await fetch("/api/notifications", {
          method: "DELETE",
        });
        if (!response.ok) throw new Error("Request failed");
        setState({ notifications: [], unreadCount: 0 });
        notify.success("All notifications deleted");
      } catch (error) {
        console.error("Failed to delete all notifications:", error);
        notify.error("Failed to delete notifications");
      }
    });
  };

  useEffect(() => {
    if (!session?.user?.id) return;
    let rafId: number | null = null;
    const idleCb =
      typeof requestIdleCallback === "function"
        ? requestIdleCallback(() => fetchNotifications(), { timeout: 2000 })
        : (rafId = requestAnimationFrame(() => fetchNotifications()));
    const POLL_INTERVAL = 30_000;
    let intervalId: ReturnType<typeof setInterval> | null = null;
    const startPolling = () => {
      if (!intervalId)
        intervalId = setInterval(fetchNotifications, POLL_INTERVAL);
    };
    const stopPolling = () => {
      if (intervalId) {
        clearInterval(intervalId);
        intervalId = null;
      }
    };
    const handleVisibility = () => {
      if (document.hidden) stopPolling();
      else {
        fetchNotifications();
        startPolling();
      }
    };
    startPolling();
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      if (typeof requestIdleCallback === "function" && idleCb)
        cancelIdleCallback(idleCb);
      else if (rafId) cancelAnimationFrame(rafId);
      stopPolling();
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [session?.user?.id, fetchNotifications]);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setSearchOpen((open) => !open);
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  return (
    <nav className="app-chrome sticky top-0 z-50 border-b shadow-none">
      <div className="flex h-[var(--header-h)] min-h-[var(--header-h)] items-center">
        <div
          className={cn(
            "flex h-full shrink-0 items-center gap-2 border-r border-[var(--nav-border)] px-3 transition-[width] duration-300 ease-in-out md:px-4",
            sidebarCollapsed ? "lg:w-16 lg:justify-center lg:px-2" : "lg:w-64",
          )}
        >
          <Link
            href="/dashboard"
            className="flex min-w-0 items-center gap-2.5 transition-opacity hover:opacity-90"
            aria-label={t("chrome.workspace")}
          >
            <BrandLogo className="h-8 w-8 ring-1 ring-white/25" />
            <span
              className={cn(
                "min-w-0 truncate text-sm font-semibold tracking-tight text-[var(--nav-text)]",
                sidebarCollapsed && "lg:hidden",
              )}
            >
              {t("chrome.workspace")}
            </span>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggleSidebar}
            aria-label={
              sidebarCollapsed
                ? t("chrome.expandSidebar")
                : t("chrome.collapseSidebar")
            }
            className={cn(
              "hidden h-9 w-9 shrink-0 rounded-md border border-[var(--nav-search-border)] bg-[var(--nav-search-bg)] text-[var(--nav-text)] hover:bg-[var(--nav-hover)] hover:text-[var(--nav-text)] lg:inline-flex",
              !sidebarCollapsed && "ml-auto",
            )}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="h-4 w-4" />
            ) : (
              <PanelLeftClose className="h-4 w-4" />
            )}
          </Button>
        </div>

        <div className="flex min-w-0 flex-1 items-center gap-3 px-3 md:px-4">
          <div className="min-w-0 flex-1">
            <Link
              href="/dashboard"
              className="flex min-w-0 items-center gap-2.5 transition-opacity hover:opacity-90"
            >
              <span className="truncate text-base font-bold tracking-tight text-[var(--nav-text)] md:text-lg">
                መተሐራ ስኳር ፋብሪካ
              </span>
              <span className="hidden items-center rounded-[var(--shell-radius-pill)] bg-[var(--nav-search-bg)] px-2.5 py-0.5 text-[11px] font-semibold tracking-wide text-[var(--nav-text)] sm:inline-flex">
                የንብረት እና የቤት ፖርታል
              </span>
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              className="hidden h-10 w-64 items-center gap-2 rounded-[var(--shell-radius-md)] border-[var(--nav-search-border)] bg-[var(--nav-search-bg)] text-[var(--nav-search-text)] shadow-none transition-colors hover:bg-[var(--nav-hover)] md:flex"
              onClick={() => setSearchOpen(true)}
            >
              <Search className="h-4 w-4 shrink-0 text-[var(--nav-muted)]" />
              <span className="flex-1 text-left text-[var(--nav-muted)]">
                Search...
              </span>
              <kbd className="pointer-events-none hidden h-5 items-center gap-1 rounded-[var(--shell-radius-sm)] border-0 bg-[var(--nav-chip-bg)] px-1.5 font-mono text-xs font-medium text-[var(--nav-chip-text)] select-none sm:flex">
                <span className="text-xs">⌘</span>K
              </kbd>
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="text-chrome-muted hover:bg-chrome-hover hover:text-chrome-foreground rounded-full md:hidden"
              onClick={() => setSearchOpen(true)}
            >
              <Search className="h-5 w-5" />
            </Button>

            <GlobalSearch open={searchOpen} onOpenChange={setSearchOpen} />

            <DropdownMenu
              onOpenChange={(open) => {
                if (open) fetchNotifications();
              }}
            >
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-chrome-muted hover:bg-chrome-hover hover:text-chrome-foreground relative rounded-full"
                >
                  <Bell className="h-5 w-5" />
                  {optimisticState.unreadCount > 0 && (
                    <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-medium text-white">
                      {optimisticState.unreadCount > 99
                        ? "99+"
                        : optimisticState.unreadCount}
                    </span>
                  )}
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-96">
                <div className="flex items-center justify-between px-3 py-2">
                  <span className="text-sm font-semibold">
                    {t("chrome.notifications")}
                  </span>
                  <div className="flex items-center gap-1">
                    {optimisticState.unreadCount > 0 && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-muted-foreground h-7 text-xs"
                        onClick={markAllReadDisplayed}
                      >
                        {t("chrome.markAllRead")}
                      </Button>
                    )}
                    {notificationsLoading && (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    )}
                  </div>
                </div>
                <DropdownMenuSeparator />
                {optimisticState.notifications.length === 0 ? (
                  <div className="text-muted-foreground py-8 text-center text-sm">
                    <Bell className="text-muted-foreground/30 mx-auto mb-2 h-8 w-8" />
                    <p>{t("chrome.allCaughtUp")}</p>
                  </div>
                ) : (
                  <div className="max-h-96 overflow-y-auto">
                    {optimisticState.notifications.map((notification) => {
                      const isUnread = notification.readAt == null;
                      const timeAgo = formatTimeAgo(notification.createdAt, t);
                      const style = notificationCategoryStyle(
                        notification.category,
                      );
                      const Icon = style.icon;
                      return (
                        <div
                          key={notification.id}
                          className={cn(
                            "group flex gap-3 border-b px-3 py-2.5 last:border-0",
                            isUnread && "bg-primary/5",
                          )}
                        >
                          <div className="mt-1.5 shrink-0">
                            {isUnread ? (
                              <span className="bg-primary block h-2 w-2 rounded-full" />
                            ) : (
                              <span className="block h-2 w-2" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p
                              className={cn(
                                "text-sm leading-snug",
                                isUnread && "font-medium",
                              )}
                            >
                              {notification.title}
                            </p>
                            <p className="text-muted-foreground mt-0.5 line-clamp-2 text-xs leading-relaxed">
                              {notification.body
                                .replace(/<[^>]*>/g, "")
                                .slice(0, 120)}
                            </p>
                            <div className="mt-1 flex items-center gap-1.5">
                              <span
                                className={cn(
                                  "inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-medium",
                                  style.className,
                                )}
                              >
                                <Icon className="h-3 w-3" />
                                {style.label}
                              </span>
                              <span className="text-muted-foreground/60 text-[11px]">
                                {timeAgo}
                              </span>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-start gap-0.5 opacity-0 transition-opacity group-hover:opacity-100">
                            {isUnread && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-6 w-6"
                                title={t("chrome.markAsRead")}
                                onClick={() => markAsRead(notification.id)}
                              >
                                <Check className="h-3 w-3" />
                              </Button>
                            )}
                            <Button
                              variant="ghost"
                              size="icon"
                              className="text-muted-foreground hover:text-destructive h-6 w-6"
                              title={t("chrome.dismiss")}
                              onClick={() =>
                                deleteNotification(notification.id)
                              }
                            >
                              <X className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
                {optimisticState.notifications.length > 0 && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem asChild>
                      <Link
                        href="/notifications"
                        className="text-muted-foreground cursor-pointer justify-center text-xs"
                      >
                        {t("chrome.viewAllNotifications")}
                      </Link>
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      className="text-muted-foreground cursor-pointer justify-center text-xs"
                      onClick={deleteAllNotifications}
                      disabled={isPending}
                    >
                      {isPending ? (
                        <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                      ) : null}
                      {t("chrome.deleteAllNotifications")}
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>

            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                if (typeof window !== "undefined")
                  window.dispatchEvent(new CustomEvent(TOGGLE_ASSISTANT_EVENT));
              }}
              className="text-chrome-muted hover:bg-chrome-hover hover:text-chrome-foreground flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors"
              title={`Open ${ASSISTANT_BRAND.lockup} (Ctrl+J)`}
              aria-label={`Open ${ASSISTANT_BRAND.latin}, the system assistant`}
            >
              <Sparkles className="h-4 w-4 text-[var(--nav-text)]" />
              <span className="hidden md:inline">{t("chrome.askAi")}</span>
            </Button>

            <LanguageSwitcher className="rounded-full border-[var(--nav-search-border)] bg-[var(--nav-search-bg)] text-[var(--nav-text)] hover:bg-[var(--nav-hover)] hover:text-[var(--nav-text)]" />
            <ThemeSwitcher className="rounded-full border-[var(--nav-search-border)] bg-[var(--nav-search-bg)] text-[var(--nav-text)] hover:bg-[var(--nav-hover)] hover:text-[var(--nav-text)]" />

            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="text-chrome-muted hover:bg-chrome-hover hover:text-chrome-foreground focus-visible:ring-ring focus-visible:ring-offset-chrome relative h-9 w-9 rounded-full transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
                  aria-label={t("chrome.accountMenu")}
                >
                  <User className="h-5 w-5" strokeWidth={2} />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <div className="px-2 py-2">
                  <p className="truncate text-sm font-medium">
                    {user?.firstname} {user?.lastname}
                  </p>
                  <p className="text-muted-foreground truncate text-xs">
                    {user?.email}
                  </p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem asChild>
                  <Link href="/settings/navigation">
                    <SlidersHorizontal className="mr-2 h-4 w-4" />
                    {t("chrome.navigation")}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href={`/user/${user?.id}/settings`}>
                    <Settings className="mr-2 h-4 w-4" />
                    {t("chrome.settings")}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href={`/user/${user?.id}`}>
                    <User className="mr-2 h-4 w-4" />
                    {t("chrome.profile")}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuItem asChild>
                  <Link href="/user/tickets">
                    <Bell className="mr-2 h-4 w-4" />
                    {t("chrome.myTickets")}
                  </Link>
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  onClick={handleLogout}
                  className="text-destructive focus:text-destructive"
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  {t("chrome.logOut")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
      </div>
    </nav>
  );
});

export default Navigation;
