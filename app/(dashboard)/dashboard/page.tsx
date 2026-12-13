import Link from "next/link";
import { connection } from "next/server";
import {
  ArrowDownLeft,
  ArrowUpRight,
  BookOpen,
  CalendarClock,
  Home,
  LogIn,
  LogOut,
  MapPin,
  UserCheck,
  UserPlus,
  Users,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeaderHelp } from "@/components/ui/page-header-help";
import { ActivityChart } from "@/features/dashboard/activity-chart";
import { getDashboardSummary } from "@/services/dashboard.service";
import { listLocations } from "@/services/location.service";

export default async function DashboardPage() {
  await connection();
  const [summary, locations] = await Promise.all([
    getDashboardSummary(),
    listLocations(),
  ]);
  const activeLocation =
    locations.find((l) => l.status === "active") ?? locations[0] ?? null;

  const summaryCards = [
    {
      label: "Total Residents",
      value: summary.totalResidents,
      href: "/accounts",
      icon: Users,
      accent: "text-[#15803D]",
    },
    {
      label: "Residents Checked In",
      value: summary.residentsCheckedIn,
      href: "/logbook?tab=resident&status=checked_in",
      icon: Home,
      accent: "text-[#15803D]",
    },
    {
      label: "Guests Checked In",
      value: summary.guestsCheckedIn,
      href: "/logbook?tab=guest&status=checked_in",
      icon: UserCheck,
      accent: "text-[#15803D]",
    },
    {
      label: "Today's Check-Ins",
      value: summary.todayCheckIns,
      href: "/logbook",
      icon: LogIn,
      accent: "text-[#15803D]",
    },
    {
      label: "Today's Check-Outs",
      value: summary.todayCheckOuts,
      href: "/logbook",
      icon: LogOut,
      accent: "text-[#64748B]",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Clean Page Header with ? Help Icon */}
      <PageHeaderHelp
        title="Dashboard"
        helpText="Monitor live resident and guest check-in and check-out totals and recent activity in Philippine Time."
        actions={
          <>
            <Button asChild>
              <Link href="/accounts">
                <UserPlus className="h-4 w-4" aria-hidden="true" />
                <span>Register Account</span>
              </Link>
            </Button>
            <Button asChild variant="secondary">
              <Link href="/logbook">
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                <span>Open Logbook</span>
              </Link>
            </Button>
          </>
        }
      />

      {/* Current Reference Location Banner */}
      <div className="flex flex-col justify-between gap-3 rounded-2xl border border-[#BBF7D0] bg-[#DCFCE7]/55 px-5 py-3.5 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#15803D] text-white">
            <MapPin className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#15803D]">
              Current Location Setup
            </p>
            <p className="text-sm font-bold text-[#111827]">
              {activeLocation
                ? `${activeLocation.name} · ${activeLocation.allowed_radius_meters} m radius`
                : "No reference location set yet"}
            </p>
          </div>
        </div>
        <Button asChild size="sm" variant="secondary">
          <Link href="/settings">
            {activeLocation ? "Manage Location" : "Set Location"}
          </Link>
        </Button>
      </div>

      {/* Summary Cards */}
      <section
        aria-label="Recorded activity totals"
        className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5"
      >
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.label}
              href={card.href}
              className="group block focus-visible:outline-none"
            >
              <Card className="transition-all duration-150 group-hover:-translate-y-0.5 group-hover:border-[#15803D]/50 group-hover:shadow-md group-focus-visible:ring-2 group-focus-visible:ring-[#15803D]">
                <CardContent className="p-5">
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#15803D]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <span className="text-xs font-bold text-[#15803D] opacity-80 group-hover:opacity-100">
                      View →
                    </span>
                  </div>
                  <p className="mt-4 text-xs font-bold uppercase tracking-wide text-[#4B5563]">
                    {card.label}
                  </p>
                  <p className="mt-1 text-3xl font-extrabold tracking-tight text-[#111827]">
                    {card.value}
                  </p>
                </CardContent>
              </Card>
            </Link>
          );
        })}
      </section>

      {/* Main Content Grid */}
      <div className="grid gap-6 lg:grid-cols-3">
        {/* Entry & Exit Activity Panel */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Entry and Exit Activity</CardTitle>
                <CardDescription>
                  Recorded check-in and check-out totals from the database.
                </CardDescription>
              </div>
              <Badge variant={summary.databaseConnected ? "success" : "neutral"}>
                {summary.databaseConnected ? "Live Database" : "Awaiting Data"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            {summary.dailyActivity.length > 0 ? (
              <ActivityChart data={summary.dailyActivity} />
            ) : (
              <EmptyState
                icon={CalendarClock}
                title="No recorded check-in activity yet"
                description="Daily entry and exit trends will appear here once residents and guests complete check-in and check-out transactions."
                action={
                  <Button asChild size="sm" variant="secondary">
                    <Link href="/properties">Configure Properties</Link>
                  </Button>
                }
              />
            )}
          </CardContent>
        </Card>

        {/* Recent Activity Panel */}
        <Card>
          <CardHeader>
            <CardTitle>Recent Activity</CardTitle>
            <CardDescription>
              Latest recorded resident and guest entries.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {summary.recentActivity.length === 0 ? (
              <div className="rounded-lg border border-dashed border-[#E5E7EB] p-6 text-center text-sm text-[#64748B]">
                No recent transactions recorded.
              </div>
            ) : (
              <ul className="divide-y divide-[#E5E7EB]">
                {summary.recentActivity.map((item) => (
                  <li
                    key={item.id}
                    className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={
                          item.status === "Checked In"
                            ? "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#DCFCE7] text-[#15803D]"
                            : "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#F5F8F6] text-[#64748B]"
                        }
                      >
                        {item.status === "Checked In" ? (
                          <ArrowDownLeft className="h-4 w-4" />
                        ) : (
                          <ArrowUpRight className="h-4 w-4" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#1F2937]">
                          {item.personName}
                        </p>
                        <p className="truncate text-xs text-[#64748B]">
                          {item.unitLabel}
                        </p>
                      </div>
                    </div>
                    <Badge
                      variant={
                        item.status === "Checked In" ? "success" : "neutral"
                      }
                    >
                      {item.status}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
