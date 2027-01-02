import Link from "next/link";
import { FileText, ArrowRight, Plus } from "lucide-react";
import QuickCreateMenu from "@/components/QuickCreateMenu";

interface QuickActionsProps {
  canRequestHouse?: boolean;
}

export default function QuickActions({
  canRequestHouse = false,
}: QuickActionsProps) {
  if (!canRequestHouse) return null;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link
        href="/house-request"
        title="Submit a house request"
        className="group border-border bg-card text-foreground hover:bg-muted/40 focus-visible:ring-ring inline-flex h-9 shrink-0 items-center gap-2 rounded-lg border px-3 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none"
      >
        <FileText className="text-muted-foreground h-3.5 w-3.5" />
        House Request
        <ArrowRight className="text-muted-foreground h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
      </Link>
      <QuickCreateMenu
        label="Create"
        className="bg-primary text-primary-foreground hover:bg-primary/90"
      />
    </div>
  );
}
