import { Badge } from "@/components/ui/badge";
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
import { PREVIEW_HOMEOWNER_ID, requireApprovedHomeowner } from "@/lib/auth";
import { formatDistanceKm } from "@/lib/geo";
import { getHomeownerPortalContext } from "@/services/homeowner-portal.service";

export default async function HomeownerLogbookPage() {
  const { profile } = await requireApprovedHomeowner();
  const context = await getHomeownerPortalContext(
    profile.homeowner_id ?? PREVIEW_HOMEOWNER_ID,
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-semibold tracking-tight text-[#1F2937]">
          My Logbook
        </h2>
        <p className="text-sm text-[#64748B]">
          Your household check-in and check-out records and guest visits with
          recorded distances in kilometers.
        </p>
      </div>

      {/* Household Resident Logs */}
      <Card>
        <CardHeader>
          <CardTitle>My Entry and Exit Records</CardTitle>
          <CardDescription>
            Reference location and distance are recorded for monitoring only.
          </CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Resident</TableHead>
                <TableHead>Check-In</TableHead>
                <TableHead>Check-In Distance</TableHead>
                <TableHead>Check-Out</TableHead>
                <TableHead>Check-Out Distance</TableHead>
                <TableHead>Reference Location</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {context.residentLogs.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-8 text-center text-sm text-[#64748B]"
                  >
                    No personal check-in or check-out records yet.
                  </TableCell>
                </TableRow>
              ) : (
                context.residentLogs.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="font-medium">
                      {l.snapshot_resident_name}
                    </TableCell>
                    <TableCell className="text-xs">
                      {new Date(l.check_in_at).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-xs">
                      {l.check_in_location_availability === "available"
                        ? formatDistanceKm(l.check_in_distance_km)
                        : "Location unavailable"}
                    </TableCell>
                    <TableCell className="text-xs">
                      {l.check_out_at
                        ? new Date(l.check_out_at).toLocaleString()
                        : "—"}
                    </TableCell>
                    <TableCell className="text-xs">
                      {l.check_out_at
                        ? l.check_out_location_availability === "available"
                          ? formatDistanceKm(l.check_out_distance_km)
                          : "Location unavailable"
                        : "—"}
                    </TableCell>
                    <TableCell className="text-xs text-[#64748B]">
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
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* My Guest Logs */}
      <Card>
        <CardHeader>
          <CardTitle>My Guest Records</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Guest</TableHead>
                <TableHead>Purpose</TableHead>
                <TableHead>Check-In</TableHead>
                <TableHead>Check-In Distance</TableHead>
                <TableHead>Check-Out</TableHead>
                <TableHead>Check-Out Distance</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {context.guestLogs.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-8 text-center text-sm text-[#64748B]"
                  >
                    No guest check-in records yet.
                  </TableCell>
                </TableRow>
              ) : (
                context.guestLogs.map((g) => (
                  <TableRow key={g.id}>
                    <TableCell className="font-medium">
                      {g.snapshot_guest_name}
                    </TableCell>
                    <TableCell>{g.snapshot_purpose_of_visit}</TableCell>
                    <TableCell className="text-xs">
                      {new Date(g.check_in_at).toLocaleString()}
                    </TableCell>
                    <TableCell className="text-xs">
                      {g.check_in_location_availability === "available"
                        ? formatDistanceKm(g.check_in_distance_km)
                        : "Location unavailable"}
                    </TableCell>
                    <TableCell className="text-xs">
                      {g.check_out_at
                        ? new Date(g.check_out_at).toLocaleString()
                        : "—"}
                    </TableCell>
                    <TableCell className="text-xs">
                      {g.check_out_at
                        ? g.check_out_location_availability === "available"
                          ? formatDistanceKm(g.check_out_distance_km)
                          : "Location unavailable"
                        : "—"}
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
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
