"use client";

import { useEffect, useState } from "react";
import {
  CalendarDays,
  MoonStar,
  Sun,
  Sunrise,
  Sunset,
  type LucideIcon,
} from "lucide-react";
import { useT } from "@/lib/i18n/react";

interface DashboardWelcomeClientProps {
  fullName: string;
  initialHour: number;
  initialDateLabel: string;
  headingLevel: 1 | 2;
  className?: string;
}

const GREETINGS: ReadonlyArray<{
  labelKey: string;
  noteKey: string;
  Icon: LucideIcon;
}> = [
  {
    labelKey: "welcome.morning",
    noteKey: "welcome.morningNote",
    Icon: Sunrise,
  },
  {
    labelKey: "welcome.afternoon",
    noteKey: "welcome.afternoonNote",
    Icon: Sun,
  },
  {
    labelKey: "welcome.evening",
    noteKey: "welcome.eveningNote",
    Icon: Sunset,
  },
  {
    labelKey: "welcome.late",
    noteKey: "welcome.lateNote",
    Icon: MoonStar,
  },
];

function greetingIndexForHour(hour: number): number {
  if (hour < 12) return 0;
  if (hour < 17) return 1;
  if (hour < 22) return 2;
  return 3;
}

function localDateLabel(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    weekday: "long",
    month: "long",
    day: "numeric",
  }).format(date);
}

export default function DashboardWelcomeClient({
  fullName,
  initialHour,
  initialDateLabel,
  headingLevel,
  className,
}: DashboardWelcomeClientProps) {
  const [greetingIndex, setGreetingIndex] = useState(() =>
    greetingIndexForHour(initialHour),
  );
  const [dateLabel, setDateLabel] = useState(initialDateLabel);

  useEffect(() => {
    const update = () => {
      const now = new Date();
      setGreetingIndex(greetingIndexForHour(now.getHours()));
      setDateLabel(localDateLabel(now));
    };

    update();
    const timer = window.setInterval(update, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  const t = useT();
  const greeting = GREETINGS[greetingIndex];
  const Heading = headingLevel === 1 ? "h1" : "h2";
  const GreetingIcon = greeting.Icon;

  return (
    <section
      aria-label="Personalised welcome"
      className={`dashboard-welcome border-border bg-card relative isolate overflow-hidden rounded-xl border px-4 py-3.5 sm:px-5 sm:py-4 ${className ?? ""}`}
    >
      {/* Subtle architectural emerald wash aligned with portal chrome */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10"
        style={{
          background:
            "radial-gradient(48% 140% at 100% 0%, rgba(16, 185, 129, 0.08), transparent 68%)",
        }}
      />

      <div className="dashboard-welcome__content relative z-10 flex w-full flex-wrap items-center justify-between gap-3 sm:gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <span
            aria-hidden="true"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-700 ring-1 ring-emerald-500/20 ring-inset"
          >
            <GreetingIcon className="h-4 w-4" strokeWidth={1.85} />
          </span>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500"
              />
              <p className="text-muted-foreground text-[10px] font-medium tracking-[0.06em] uppercase">
                {t("welcome.badge")}
              </p>
            </div>
            <Heading
              aria-live="polite"
              className="text-foreground mt-0.5 truncate font-sans text-lg leading-tight font-semibold tracking-[-0.02em] sm:text-xl"
            >
              {t(greeting.labelKey)}, {fullName}
            </Heading>
            <p className="text-muted-foreground mt-0.5 truncate text-xs leading-tight sm:text-[13px]">
              {t(greeting.noteKey)}
            </p>
          </div>
        </div>

        <div className="border-border bg-muted/40 flex shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5">
          <CalendarDays
            aria-hidden="true"
            className="text-muted-foreground h-3.5 w-3.5 shrink-0"
            strokeWidth={1.75}
          />
          <div className="leading-tight">
            <p className="text-muted-foreground text-[9.5px] font-medium tracking-[0.05em] uppercase">
              {t("welcome.today")}
            </p>
            <p className="text-foreground text-xs font-semibold tabular-nums">
              {dateLabel}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
