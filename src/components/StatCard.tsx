"use client";

import React from "react";
import { Boxes, Puzzle, Users, Package, type LucideIcon } from "lucide-react";
import MetricCard from "@/components/MetricCard";

const iconMap: Record<string, LucideIcon> = {
  Boxes,
  Puzzle,
  Users,
  Package,
};

interface StatCardProps {
  href?: string;
  title: string;
  value: React.ReactNode;
  icon?: string;
  trend?: { value: number; label?: string };
  description?: string;
}

export default function StatCard({
  href,
  title,
  value,
  icon,
  trend,
  description,
}: StatCardProps) {
  const Icon = icon ? iconMap[icon] : undefined;

  return (
    <MetricCard
      href={href}
      title={title}
      value={value}
      icon={Icon}
      variant="navy"
      trend={trend ? { ...trend, suffix: "%" } : undefined}
      subtitle={description}
    />
  );
}
