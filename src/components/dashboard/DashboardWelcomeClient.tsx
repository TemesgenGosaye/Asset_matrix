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
      className={`dashboard-welcome border-border bg-card border-l-primary/70 rounded-lg border border-l-2 px-4 py-3 ${className ?? ""}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <p className="text-muted-foreground text-[10px] leading-none font-medium tracking-[0.08em] uppercase">
            {t("welcome.badge")}
          </p>
          <Heading
            aria-live="polite"
            className="text-foreground mt-1 font-sans text-base leading-tight font-semibold tracking-tight sm:text-lg"
          >
            {t(greeting.labelKey)}, {fullName}
          </Heading>
          <p className="text-muted-foreground mt-0.5 text-xs leading-tight">
            {t(greeting.noteKey)}
          </p>
        </div>

        <p className="text-muted-foreground shrink-0 text-xs font-medium tabular-nums">
          {dateLabel}
        </p>
      </div>
    </section>
  );
}
