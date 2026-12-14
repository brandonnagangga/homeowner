import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { PageHeaderHelp } from "@/components/ui/page-header-help";
import { PersonTypeBadge } from "@/components/ui/person-type-badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { PREVIEW_HOMEOWNER_ID, requireApprovedHomeowner } from "@/lib/auth";
import { formatDistanceKm } from "@/lib/geo";
import { residentAccountType } from "@/lib/occupancy";
import { formatPhDateTime } from "@/lib/time";
import { getHomeownerPortalContext } from "@/services/homeowner-portal.service";

export default async function HomeownerLogbookPage() {
  const { profile } = await requireApprovedHomeowner();
  const context = await getHomeownerPortalContext(
    profile.homeowner_id ?? PREVIEW_HOMEOWNER_ID,
  );
  const personTypes = new Map(context.residents.map((resident) => [
    resident.id, residentAccountType(resident.relationship_to_owner),
  ]));

  return (
    <div className="space-y-6">
      <PageHeaderHelp
        eyebrow={`Building ${context.buildingNo} · Unit ${context.unitNo}`}
        title="My Logbook"
        helpText="View check-ins and check-outs for your household and guests in Philippine Time (PHT)."
      />

      {/* Household Resident Logs */}
      <Card>
        <CardHeader>
          <CardTitle>
            My Entry and Exit Records ({context.residentLogs.length})
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {context.residentLogs.length === 0 ? (
            <div className="px-6 py-8 text-center text-sm text-[#64748B]">
              No personal check-in or check-out records yet.
            </div>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="divide-y divide-[#E5E7EB] md:hidden">
                {context.residentLogs.map((l) => (
                  <div key={l.id} className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#111827]">
                          {l.snapshot_resident_name}
                        </p>
                        <PersonTypeBadge type={personTypes.get(l.resident_id)} className="mt-0.5" />
                        <p className="text-xs font-medium text-[#4B5563]">
                          {l.snapshot_reference_location ??
                            l.snapshot_check_in_location}
                        </p>
                      </div>
                      <Badge
                        variant={
                          l.entry_status === "checked_in"
                            ? "success"
                            : "neutral"
                        }
                      >
                        {l.entry_status === "checked_in"
                          ? "Checked In"
                          : "Checked Out"}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#F5F8F6] p-2.5 text-xs">
                      <div>
                        <p className="font-semibold text-[#15803D]">Check-In</p>
                        <p className="font-medium text-[#111827]">
                          {formatPhDateTime(l.check_in_at)}
                        </p>
                        <p className="text-[#4B5563]">
                          {l.check_in_location_availability === "available"
                            ? formatDistanceKm(l.check_in_distance_km)
                            : "Location unavailable"}
                        </p>
                      </div>
                      <div>
                        <p className="font-semibold text-[#4B5563]">Check-Out</p>
                        <p className="font-medium text-[#111827]">
                          {l.check_out_at
                            ? formatPhDateTime(l.check_out_at)
                            : "Still inside"}
                        </p>
                        <p className="text-[#4B5563]">
                          {l.check_out_at
                            ? l.check_out_location_availability === "available"
                              ? formatDistanceKm(l.check_out_distance_km)
                              : "Location unavailable"
                            : "—"}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Person</TableHead>
                      <TableHead>Check-In (PHT)</TableHead>
                      <TableHead>Check-In Distance</TableHead>
                      <TableHead>Check-Out (PHT)</TableHead>
                      <TableHead>Check-Out Distance</TableHead>
                      <TableHead>Reference Location</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {context.residentLogs.map((l) => (
                      <TableRow key={l.id}>
                        <TableCell className="font-semibold">
                          {l.snapshot_resident_name}
                          <div className="mt-1"><PersonTypeBadge type={personTypes.get(l.resident_id)} /></div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs font-medium text-[#15803D]">
                          {formatPhDateTime(l.check_in_at)}
                        </TableCell>
                        <TableCell className="text-xs">
                          {l.check_in_location_availability === "available"
                            ? formatDistanceKm(l.check_in_distance_km)
                            : "Location unavailable"}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs font-medium text-[#111827]">
                          {l.check_out_at
                            ? formatPhDateTime(l.check_out_at)
                            : "—"}
                        </TableCell>
                        <TableCell className="text-xs">
                          {l.check_out_at
                            ? l.check_out_location_availability === "available"
                              ? formatDistanceKm(l.check_out_distance_km)
                              : "Location unavailable"
                            : "—"}
                        </TableCell>
                        <TableCell className="text-xs text-[#4B5563]">
                          {l.snapshot_reference_location ??
                            l.snapshot_check_in_location}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              l.entry_status === "checked_in"
                                ? "success"
                                : "neutral"
                            }
                          >
                            {l.entry_status === "checked_in"
                              ? "Checked In"
                              : "Checked Out"}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* My Guest Logs */}
      <Card>
        <CardHeader>
          <CardTitle>My Guest Records ({context.guestLogs.length})</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {context.guestLogs.length === 0 ? (
            <div className="px-6 py-8 text-center text-sm text-[#64748B]">
              No guest check-in records yet.
            </div>
          ) : (
            <>
              {/* Mobile Cards */}
              <div className="divide-y divide-[#E5E7EB] md:hidden">
                {context.guestLogs.map((g) => (
                  <div key={g.id} className="space-y-2 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#111827]">
                          {g.snapshot_guest_name}
                        </p>
                        <PersonTypeBadge type="Guest" className="mt-0.5" />
                        <p className="text-xs font-medium text-[#4B5563]">
                          {g.snapshot_purpose_of_visit} · Host:{" "}
                          {g.snapshot_host_resident_name}
                        </p>
                      </div>
                      <Badge
                        variant={
                          g.entry_status === "checked_in"
                            ? "success"
                            : "neutral"
                        }
                      >
                        {g.entry_status === "checked_in"
                          ? "Checked In"
                          : "Checked Out"}
                      </Badge>
                    </div>
                    <div className="grid grid-cols-2 gap-2 rounded-lg bg-[#F5F8F6] p-2.5 text-xs">
                      <div>
                        <p className="font-semibold text-[#15803D]">Check-In</p>
                        <p className="font-medium text-[#111827]">
                          {formatPhDateTime(g.check_in_at)}
                        </p>
                      </div>
                      <div>
                        <p className="font-semibold text-[#4B5563]">Check-Out</p>
                        <p className="font-medium text-[#111827]">
                          {g.check_out_at
                            ? formatPhDateTime(g.check_out_at)
                            : "Still inside"}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Guest</TableHead>
                      <TableHead>Host Resident</TableHead>
                      <TableHead>Purpose</TableHead>
                      <TableHead>Check-In (PHT)</TableHead>
                      <TableHead>Check-Out (PHT)</TableHead>
                      <TableHead>Recorded By</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {context.guestLogs.map((g) => (
                      <TableRow key={g.id}>
                        <TableCell className="font-semibold">
                          {g.snapshot_guest_name}
                          <div className="mt-1"><PersonTypeBadge type="Guest" /></div>
                        </TableCell>
                        <TableCell className="text-xs font-medium text-[#111827]">
                          {g.snapshot_host_resident_name}
                        </TableCell>
                        <TableCell className="text-xs">
                          {g.snapshot_purpose_of_visit}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs font-medium text-[#15803D]">
                          {formatPhDateTime(g.check_in_at)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-xs font-medium text-[#111827]">
                          {g.check_out_at
                            ? formatPhDateTime(g.check_out_at)
                            : "—"}
                        </TableCell>
                        <TableCell className="text-xs text-[#4B5563]">
                          {g.recorded_by_name ?? (g.recording_method === "self_service" ? "Homeowner" : "Guard")}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              g.entry_status === "checked_in"
                                ? "success"
                                : "neutral"
                            }
                          >
                            {g.entry_status === "checked_in"
                              ? "Checked In"
                              : "Checked Out"}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
