"use client";

import { useCallback, useSyncExternalStore } from "react";
import { Check, Languages } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useLocale, useSetLocale, useT } from "@/lib/i18n/react";
import { useUserPreferences } from "@/contexts/UserPreferencesContext";
import { cn } from "@/lib/utils";

const LOCALE_STORAGE_KEY = "app:locale";

const LANGUAGE_OPTIONS = [
  { code: "en", short: "EN", label: "English", nativeLabel: "English" },
  { code: "am", short: "አማ", label: "Amharic", nativeLabel: "አማርኛ" },
] as const;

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

  const selectLocale = useCallback(
    (code: string) => {
      if (code === activeLocale) return;
      setLocale(code);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(LOCALE_STORAGE_KEY, code);
        document.documentElement.lang = code;
      }
      updatePreferences({ locale: code }).catch(() => {});
    },
    [activeLocale, setLocale, updatePreferences],
  );

  if (!mounted) {
    return (
      <div
        className={cn("h-9 w-16 shrink-0 rounded-lg bg-transparent", className)}
        aria-hidden="true"
      />
    );
  }

  const current =
    LANGUAGE_OPTIONS.find((opt) => opt.code === activeLocale) ??
    LANGUAGE_OPTIONS[0];
  const ariaLabel = t("nav.language.switch");

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={ariaLabel}
          title={ariaLabel}
          className={cn(
            "border-border/60 bg-background/80 text-foreground hover:bg-accent hover:text-accent-foreground focus-visible:ring-ring inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-all duration-200 ease-in-out focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none active:scale-95",
            className,
          )}
        >
          <Languages className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{current.short}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-40">
        {LANGUAGE_OPTIONS.map((opt) => {
          const selected = opt.code === activeLocale;
          return (
            <DropdownMenuItem
              key={opt.code}
              onClick={() => selectLocale(opt.code)}
              className="flex cursor-pointer items-center justify-between"
            >
              <span>{opt.nativeLabel}</span>
              {selected && <Check className="text-primary h-4 w-4" />}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
