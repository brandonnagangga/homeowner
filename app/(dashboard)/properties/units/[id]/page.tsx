import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowLeft,
  BookOpen,
  Building2,
  Home,
  UserCheck,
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { requirePermission } from "@/lib/auth";
import { getUnitDetails } from "@/services/property.service";

export default async function UnitDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requirePermission("properties:manage");
  const { id } = await params;

  const details = await getUnitDetails(id);
  if (!details) {
    notFound();
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-2xl font-semibold tracking-tight text-[#1F2937]">
              Building {details.building.building_no} — Unit{" "}
              {details.unit.unit_no}
            </h2>
            <Badge
              variant={details.unit.status === "active" ? "success" : "neutral"}
              className="capitalize"
            >
              {details.unit.status}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-[#64748B]">
            Unit ID: {details.unit.unit_code}
            {details.building.building_name
              ? ` · ${details.building.building_name}`
              : ""}
          </p>
        </div>

        <Button asChild variant="secondary">
          <Link href="/properties">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to Properties</span>
          </Link>
        </Button>
      </div>

      {/* Summary Grid */}
      <div className="grid gap-4 md:grid-cols-2">
        {/* Property Info */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-[#15803D]">
              <Building2 className="h-5 w-5" />
              <CardTitle>Property Information</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-xs text-[#64748B]">Building No.</p>
              <p className="font-medium">
                Building {details.building.building_no}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Unit No.</p>
              <p className="font-medium">Unit {details.unit.unit_no}</p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Unit ID</p>
              <p className="font-mono text-xs">{details.unit.unit_code}</p>
            </div>
            <div>
              <p className="text-xs text-[#64748B]">Status</p>
              <p className="capitalize">{details.unit.status}</p>
            </div>
          </CardContent>
        </Card>

        {/* Registered Homeowner */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-[#15803D]">
              <Home className="h-5 w-5" />
              <CardTitle>Registered Homeowner</CardTitle>
            </div>
            <CardDescription>
              Homeowners do not automatically occupy the unit.
            </CardDescription>
          </CardHeader>
          <CardContent className="text-sm">
            {details.currentOwner ? (
              <div className="space-y-1">
                <p className="text-base font-medium text-[#1F2937]">
                  {details.currentOwner.fullName}
                </p>
                <p className="font-mono text-xs text-[#64748B]">
                  {details.currentOwner.homeownerCode}
                </p>
                <p className="text-xs text-[#64748B]">
                  Ownership Start: {details.currentOwner.ownershipStartDate}
                </p>
              </div>
            ) : (
              <p className="text-[#64748B]">
                No homeowner assigned to this unit yet.
              </p>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Ownership History */}
      {details.ownershipHistory.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>Ownership History</CardTitle>
            <CardDescription>
              Preserved record of current and previous registered owners.
            </CardDescription>
          </CardHeader>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Homeowner</TableHead>
                  <TableHead>Start Date</TableHead>
                  <TableHead>End Date</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {details.ownershipHistory.map((h) => (
                  <TableRow key={h.id}>
                    <TableCell className="font-medium">{h.fullName}</TableCell>
                    <TableCell>{h.ownershipStartDate}</TableCell>
                    <TableCell>{h.ownershipEndDate ?? "Present"}</TableCell>
                    <TableCell>
                      <Badge variant={h.isCurrent ? "success" : "neutral"}>
                        {h.isCurrent ? "Current" : "Previous"}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}

      {/* Registered Residents */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2 text-[#15803D]">
            <Users className="h-5 w-5" />
            <CardTitle>Registered Residents ({details.residents.length})</CardTitle>
          </div>
          <CardDescription>
            Multiple residents can occupy one unit.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {details.residents.length === 0 ? (
            <p className="text-sm text-[#64748B]">
              No residents are assigned to this unit yet.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Resident ID</TableHead>
                  <TableHead>Full Name</TableHead>
                  <TableHead>Relationship to Owner</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {details.residents.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-mono text-xs">
                      {r.residentCode}
                    </TableCell>
                    <TableCell className="font-medium">{r.fullName}</TableCell>
                    <TableCell>{r.relationshipToOwner}</TableCell>
                    <TableCell>
                      <Badge
                        variant={r.status === "active" ? "success" : "neutral"}
                        className="capitalize"
                      >
                        {r.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Guest History & Entry/Exit History */}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-[#15803D]">
              <UserCheck className="h-5 w-5" />
              <CardTitle>Guest History</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            {details.guestHistory.length === 0 ? (
              <p className="text-sm text-[#64748B]">
                No guest visits recorded for this unit yet.
              </p>
            ) : (
              <ul className="divide-y divide-[#E5E7EB] text-sm">
                {details.guestHistory.map((g) => (
                  <li
                    key={g.id}
                    className="flex items-center justify-between py-2.5"
                  >
                    <div>
                      <p className="font-medium">{g.guestName}</p>
                      <p className="text-xs text-[#64748B]">
                        Host: {g.hostName} · {g.purposeOfVisit}
                      </p>
                    </div>
                    <Badge variant="neutral" className="capitalize">
                      {g.visitStatus}
                    </Badge>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className="flex items-center gap-2 text-[#15803D]">
              <BookOpen className="h-5 w-5" />
              <CardTitle>Entry and Exit History</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            {details.entryExitHistory.length === 0 ? (
              <p className="text-sm text-[#64748B]">
                No entry or exit records for this unit yet.
              </p>
            ) : (
              <ul className="divide-y divide-[#E5E7EB] text-sm">
                {details.entryExitHistory.map((log) => (
                  <li
                    key={log.id}
                    className="flex items-center justify-between py-2.5"
                  >
                    <div>
                      <p className="font-medium">{log.personName}</p>
                      <p className="text-xs text-[#64748B]">
                        {log.personType} · {log.checkInAt}
                      </p>
                    </div>
                    <Badge
                      variant={
                        log.entryStatus === "checked_in" ? "success" : "neutral"
                      }
                    >
                      {log.entryStatus === "checked_in"
                        ? "Checked In"
                        : "Checked Out"}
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
