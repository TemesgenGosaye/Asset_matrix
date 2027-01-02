"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n/react";

interface DashboardWelcomeClientProps {
  fullName: string;
  initialHour: number;
  initialDateLabel: string;
  headingLevel: 1 | 2;
  className?: string;
}

const GREETINGS: ReadonlyArray<{ labelKey: string; noteKey: string }> = [
  { labelKey: "welcome.morning", noteKey: "welcome.morningNote" },
  { labelKey: "welcome.afternoon", noteKey: "welcome.afternoonNote" },
  { labelKey: "welcome.evening", noteKey: "welcome.eveningNote" },
  { labelKey: "welcome.late", noteKey: "welcome.lateNote" },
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

  return (
    <section
      aria-label="Personalised welcome"
      className={`dashboard-welcome border-border/70 border-b pb-4 ${className ?? ""}`}
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 space-y-1">
          <p className="text-muted-foreground text-[11px] font-medium tracking-[0.08em] uppercase">
            {t("welcome.badge")}
          </p>
          <Heading
            aria-live="polite"
            className="text-foreground font-sans text-lg leading-tight font-semibold tracking-tight sm:text-xl"
          >
            {t(greeting.labelKey)}, {fullName}
          </Heading>
          <p className="text-muted-foreground max-w-2xl text-sm leading-5">
            {t(greeting.noteKey)}
          </p>
        </div>

        <div className="sm:border-border/70 shrink-0 sm:border-l sm:pl-4 sm:text-right">
          <p className="text-muted-foreground text-[11px] font-medium tracking-[0.08em] uppercase">
            {t("welcome.today")}
          </p>
          <p className="text-foreground mt-1 text-sm font-medium tabular-nums">
            {dateLabel}
          </p>
        </div>
      </div>
    </section>
  );
}
