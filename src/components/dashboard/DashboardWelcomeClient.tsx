"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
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
      className={`dashboard-welcome border-border/70 relative isolate flex min-h-[190px] items-center overflow-hidden rounded-2xl border px-5 py-6 shadow-[0_18px_50px_-30px_rgba(15,23,42,0.55)] sm:min-h-[240px] sm:px-8 sm:py-10 ${className ?? ""}`}
    >
      <Image
        src="/images/welocme greeting image dashboards.jpg"
        alt=""
        fill
        priority
        sizes="100vw"
        className="pointer-events-none absolute inset-0 -z-10 object-cover"
      />
      <span className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-r from-black/80 via-black/55 to-black/20" />
      <span className="pointer-events-none absolute inset-0 -z-10 bg-gradient-to-t from-black/50 via-transparent to-transparent" />

      <div className="dashboard-welcome__content relative z-10 flex w-full flex-wrap items-end justify-between gap-5">
        <div className="flex min-w-0 items-center gap-4">
          <span className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/30 bg-white/15 shadow-sm backdrop-blur-sm">
            <span className="absolute inset-0 inline-flex animate-ping rounded-xl bg-white/20 opacity-40" />
            <GreetingIcon className="relative h-6 w-6 text-white" />
          </span>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-white/80" />
              <p className="text-[10px] font-semibold tracking-[0.16em] text-white/80 uppercase">
                {t("welcome.badge")}
              </p>
            </div>
            <Heading
              aria-live="polite"
              className="mt-1.5 font-sans text-2xl leading-tight font-semibold tracking-tight text-balance text-white drop-shadow sm:text-4xl"
            >
              {t(greeting.labelKey)}, {fullName}
            </Heading>
            <p className="mt-1.5 text-sm leading-relaxed text-white/80 sm:text-base">
              {t(greeting.noteKey)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 rounded-xl border border-white/25 bg-white/10 px-3.5 py-2.5 shadow-sm backdrop-blur-sm">
          <CalendarDays className="h-4 w-4 shrink-0 text-white/80" />
          <div className="leading-tight">
            <p className="text-[9px] font-semibold tracking-[0.14em] text-white/70 uppercase">
              {t("welcome.today")}
            </p>
            <p className="text-xs font-semibold text-white tabular-nums">
              {dateLabel}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
