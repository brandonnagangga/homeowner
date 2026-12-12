import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

export interface ModuleOverviewProps {
  icon: LucideIcon;
  title: string;
  description: string;
  phaseLabel: string;
  capabilities: string[];
}

export function ModuleOverview({
  icon: Icon,
  title,
  description,
  phaseLabel,
  capabilities,
}: ModuleOverviewProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-[#1F2937]">
              {title}
            </h2>
            <Badge variant="success">{phaseLabel}</Badge>
          </div>
          <p className="mt-1 text-sm text-[#64748B]">{description}</p>
        </div>

        <Button asChild variant="secondary">
          <Link href="/dashboard">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Dashboard</span>
          </Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-[#15803D]">
            <Icon className="h-5 w-5" aria-hidden="true" />
            <CardTitle>Module Scope</CardTitle>
          </div>
          <CardDescription>
            Planned capabilities for this module in the development roadmap.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="grid gap-2 text-sm text-[#1F2937] sm:grid-cols-2">
            {capabilities.map((item) => (
              <li
                key={item}
                className="flex items-center gap-2 rounded-lg border border-[#E5E7EB] bg-[#F5F8F6] px-3 py-2"
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full bg-[#15803D]"
                  aria-hidden="true"
                />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
    </div>
  );
}
