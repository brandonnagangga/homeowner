export type ResidentAccountType = "Homeowner" | "Resident";
export type OccupantType = ResidentAccountType | "Guest";

export type HostPresence = {
  status: "inside" | "not_inside" | "no_active" | "checked_out";
  checkInAt: string | null;
  checkOutAt: string | null;
};

export const HOST_PRESENCE_LABELS = {
  inside: "Currently Inside",
  not_inside: "Not Currently Inside",
  no_active: "No Active Check-In",
  checked_out: "Check-Out Already Recorded",
} as const;

export interface Occupant {
  id: string;
  fullName: string;
  personCode: string;
  accountType: OccupantType;
  buildingNo: string;
  unitNo: string;
  checkInAt: string;
  checkInMethod: string;
}

export function residentAccountType(relationship: string | null | undefined): ResidentAccountType {
  const value = relationship?.trim().toLowerCase();
  return value === "owner" || value === "registered owner" || value === "homeowner" ? "Homeowner" : "Resident";
}

export function filterOccupants(
  occupants: Occupant[],
  filters: { search: string; type: string; building: string; unit: string },
): Occupant[] {
  const terms = filters.search.toLowerCase().trim().split(/\s+/);
  return occupants.filter(row => {
    const fields = [row.fullName, row.personCode, row.buildingNo, row.unitNo, "building", "unit"].join(" ").toLowerCase();
    return terms.every(term => fields.includes(term))
      && (!filters.type || row.accountType === filters.type)
      && (!filters.building || row.buildingNo === filters.building)
      && (!filters.unit || row.unitNo === filters.unit);
  });
}
