const PH_TIMEZONE = "Asia/Manila";

const phDateTimeFormatter = new Intl.DateTimeFormat("en-PH", {
  timeZone: PH_TIMEZONE,
  year: "numeric",
  month: "short",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

const phDateFormatter = new Intl.DateTimeFormat("en-PH", {
  timeZone: PH_TIMEZONE,
  year: "numeric",
  month: "short",
  day: "2-digit",
});

const phTimeFormatter = new Intl.DateTimeFormat("en-PH", {
  timeZone: PH_TIMEZONE,
  hour: "2-digit",
  minute: "2-digit",
  hour12: true,
});

export function formatPhDateTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return `${phDateTimeFormatter.format(d)} PHT`;
}

export function formatPhDate(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return phDateFormatter.format(d);
}

export function formatPhTime(value: string | Date | null | undefined): string {
  if (!value) return "—";
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return "—";
  return `${phTimeFormatter.format(d)} PHT`;
}
