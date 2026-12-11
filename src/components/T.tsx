"use client";

import { useT } from "@/lib/i18n/react";

/**
 * Reactive translation leaf for Server Components.
 * Renders the translated string for `k` and re-renders whenever the active
 * locale changes, without forcing the parent Server Component to become a
 * Client Component.
 */
export function T({
  k,
  params,
}: {
  k: string;
  params?: Record<string, string>;
}) {
  const t = useT();
  return <>{t(k, params)}</>;
}
