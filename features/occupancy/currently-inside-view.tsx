"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { filterOccupants, type Occupant } from "@/lib/occupancy";
import { formatPhDateTime } from "@/lib/time";

const types = ["Homeowner", "Resident", "Guest"] as const;
const selectClass = "rounded-md border border-input bg-background px-3 py-2 text-sm";

export function CurrentlyInsideView({ initialRows }: { initialRows: Occupant[] }) {
  const [rows, setRows] = useState(initialRows);
  const [search, setSearch] = useState("");
  const [type, setType] = useState("");
  const [building, setBuilding] = useState("");
  const [unit, setUnit] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    let pending = false;
    async function refresh() {
      if (document.hidden || pending || controller.signal.aborted) return;
      pending = true;
      try {
        const response = await fetch("/api/currently-inside", { cache: "no-store", signal: controller.signal });
        if (!response.ok) {
          if (response.status === 401 || response.status === 403) setRows([]);
          throw new Error();
        }
        const result = await response.json() as { data: Occupant[] };
        setRows(result.data);
        setError("");
      } catch {
        if (!controller.signal.aborted) setError("Cannot refresh the occupant list. Check your connection or sign in again.");
      } finally {
        pending = false;
      }
    }
    void refresh();
    const timer = window.setInterval(refresh, 5000);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      controller.abort();
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, []);

  const buildings = [...new Set(rows.map(row => row.buildingNo).concat(building ? [building] : []))].sort();
  const units = [...new Set(rows.filter(row => !building || row.buildingNo === building).map(row => row.unitNo).concat(unit ? [unit] : []))].sort();
  const shown = filterOccupants(rows, { search, type, building, unit });
  const totals = [
    ...types.map(value => ({ label: value + "s Currently Inside", count: rows.filter(row => row.accountType === value).length })),
    { label: "Total People Currently Inside", count: rows.length },
  ];

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Link href="/logbook" className="text-sm font-medium text-primary underline">View check-out times in Logbook</Link>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {totals.map(({ label, count }) => (
          <Card key={label}><CardContent className="space-y-1 p-4"><p className="text-sm">{label}</p><p className="text-2xl font-semibold">{count}</p></CardContent></Card>
        ))}
      </div>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <Card>
        <CardContent className="space-y-4 p-4">
          <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr_1fr]">
            <Input aria-label="Search occupants" placeholder="Name, ID, building or unit" value={search} onChange={event => setSearch(event.target.value)} />
            <select className={selectClass} aria-label="Account type" value={type} onChange={event => setType(event.target.value)}>
              <option value="">All account types</option>
              {types.map(value => <option key={value}>{value}</option>)}
            </select>
            <select className={selectClass} aria-label="Building" value={building} onChange={event => { setBuilding(event.target.value); setUnit(""); }}>
              <option value="">All buildings</option>
              {buildings.map(value => <option key={value}>{value}</option>)}
            </select>
            <select className={selectClass} aria-label="Unit" value={unit} onChange={event => setUnit(event.target.value)}>
              <option value="">All units</option>
              {units.map(value => <option key={value}>{value}</option>)}
            </select>
          </div>
          {shown.length ? (
            <Table aria-label="People currently inside">
              <TableHeader><TableRow>{["Full Name", "Resident or Guest ID", "Account Type", "Building", "Unit", "Check-In Time", "Check-In Method", "Status"].map(heading => <TableHead key={heading} scope="col">{heading}</TableHead>)}</TableRow></TableHeader>
              <TableBody>{shown.map(row => (
                <TableRow key={row.accountType + row.id}>
                  <TableCell>{row.fullName}</TableCell>
                  <TableCell>{row.personCode}</TableCell>
                  <TableCell>{row.accountType}</TableCell>
                  <TableCell>{row.buildingNo}</TableCell>
                  <TableCell>{row.unitNo}</TableCell>
                  <TableCell>{formatPhDateTime(row.checkInAt)}</TableCell>
                  <TableCell>{row.checkInMethod}</TableCell>
                  <TableCell><Badge variant="success">Inside</Badge></TableCell>
                </TableRow>
              ))}</TableBody>
            </Table>
          ) : <p role="status" className="py-6 text-center text-sm">{rows.length ? "No occupants match these filters." : "No people are currently checked in."}</p>}
        </CardContent>
      </Card>
    </div>
  );
}
