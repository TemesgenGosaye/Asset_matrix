"use client";

import { useCallback, useState } from "react";
import { usePathname } from "next/navigation";
import dynamic from "next/dynamic";
import Sidebar from "./Sidebar";
import Navigation from "./Navigation";
import MobileNav from "./MobileNav";
import KeyboardShortcuts from "./KeyboardShortcuts";
import OfflineSyncIndicator from "./OfflineSyncIndicator";
import PageTransition from "./PageTransition";
import { isActivePath } from "@/lib/navigation/registry";

const OnboardingWizard = dynamic(() => import("./OnboardingWizard"), {
  ssr: false,
});

const AiCopilotDrawer = dynamic(() => import("./ai/AiCopilotDrawer"), {
  ssr: false,
});

const AssistantLauncher = dynamic(() => import("./ai/AssistantLauncher"), {
  ssr: false,
});

const PUBLIC_ROUTES = [
  "/login",
  "/register",
  "/forgot-password",
  "/reset-password",
  "/mfa-verify",
  "/offline",
  "/terms",
  "/privacy",
];

interface AppShellProps {
  children: React.ReactNode;
  initialSidebarCollapsed: boolean;
  initialPathname?: string;
  permissions?: string[];
  isAdmin?: boolean;
}

export default function AppShell({
  children,
  initialSidebarCollapsed,
  initialPathname,
  permissions,
  isAdmin = false,
}: AppShellProps) {
  const clientPathname = usePathname();
  const pathname = clientPathname || initialPathname || "/";
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    if (typeof window === "undefined") return initialSidebarCollapsed;
    const stored = window.localStorage.getItem("sidebar:collapsed");
    return stored !== null ? stored === "true" : initialSidebarCollapsed;
  });

  const setCollapsed = useCallback((next: boolean) => {
    setSidebarCollapsed(next);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("sidebar:collapsed", String(next));
      document.cookie = `sidebar_collapsed=${next}; path=/; max-age=31536000`;
    }
  }, []);

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== "undefined") {
        window.localStorage.setItem("sidebar:collapsed", String(next));
        document.cookie = `sidebar_collapsed=${next}; path=/; max-age=31536000`;
      }
      return next;
    });
  }, []);

  const isPublicRoute =
    pathname === "/" ||
    PUBLIC_ROUTES.some((route) => isActivePath(pathname, route));

  if (isPublicRoute) {
    return <>{children}</>;
  }

  return (
    <>
      <KeyboardShortcuts />
      <div className="bg-background relative flex h-screen flex-col overflow-hidden transition-colors duration-300">
        <Navigation
          sidebarCollapsed={sidebarCollapsed}
          onToggleSidebar={toggleSidebar}
        />
        <div className="relative flex min-h-0 min-w-0 flex-1 overflow-hidden">
          <Sidebar
            collapsed={sidebarCollapsed}
            onCollapsedChange={setCollapsed}
            permissions={permissions}
            isAdmin={isAdmin}
          />
          <div className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
            <OfflineSyncIndicator />
            <main
              id="main-content"
              className="bg-background flex-1 overflow-y-auto p-4 pb-20 transition-colors duration-300 md:p-8 md:pb-8"
            >
              <PageTransition>{children}</PageTransition>
            </main>
            <MobileNav permissions={permissions} isAdmin={isAdmin} />
          </div>
        </div>
      </div>
      <OnboardingWizard />
      <AiCopilotDrawer />
      <AssistantLauncher />
    </>
  );
}
