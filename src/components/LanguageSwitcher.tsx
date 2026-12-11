"use client";

import { useCallback, useSyncExternalStore } from "react";
import { Languages } from "lucide-react";
import { useLocale, useSetLocale, useT } from "@/lib/i18n/react";
import { useUserPreferences } from "@/contexts/UserPreferencesContext";
import { cn } from "@/lib/utils";

const LOCALE_STORAGE_KEY = "app:locale";

const emptySubscribe = () => () => {};

export default function LanguageSwitcher({
  className,
}: {
  className?: string;
} = {}) {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const activeLocale = useLocale();
  const setLocale = useSetLocale();
  const { updatePreferences } = useUserPreferences();
  const t = useT();

  const isAmharic = activeLocale === "am";

  const toggleLocale = useCallback(() => {
    const nextLocale = isAmharic ? "en" : "am";
    setLocale(nextLocale);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, nextLocale);
      document.documentElement.lang = nextLocale;
    }
    updatePreferences({ locale: nextLocale }).catch(() => {});
  }, [isAmharic, setLocale, updatePreferences]);

  if (!mounted) {
    return (
      <div
        className={cn("h-9 w-16 shrink-0 rounded-lg bg-transparent", className)}
        aria-hidden="true"
      />
    );
  }

  const label = isAmharic
    ? t("nav.language.toEnglish")
    : t("nav.language.toAmharic");

  return (
    <button
      type="button"
      onClick={toggleLocale}
      aria-label={label}
      title={label}
      className={cn(
        "border-border/60 bg-background/80 text-foreground hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-all duration-200 ease-in-out focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-95",
        className,
      )}
    >
      <Languages className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{isAmharic ? "አማ" : "EN"}</span>
      <span className="sr-only">{label}</span>
    </button>
  );
}
