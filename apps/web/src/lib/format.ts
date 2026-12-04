export const dayMs = 86_400_000;

export function price(amount: string | number | null | undefined, currency?: string | null) {
  if (amount == null) return "—";
  const digits = String(amount).split(".")[1]?.length ?? 0;
  const value = new Intl.NumberFormat("en-PK", { maximumFractionDigits: Math.min(digits, 12) }).format(Number(amount));
  return currency ? `${currency} ${value}` : value;
}

export const number = new Intl.NumberFormat("en-PK");
export const shortDate = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const exactTime = new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });
export const timestamp = (value: number) => `${exactTime.format(value)} UTC`;

export function relative(value: number | null) {
  if (value == null) return "Awaiting check";
  const minutes = Math.max(0, Math.floor((Date.now() - value) / 60_000));
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  if (minutes < 10080) return `${Math.floor(minutes / 1440)}d ago`;
  return shortDate.format(value);
}

export function intervalText(minutes: number) {
  if (minutes % 1440 === 0) return `Every ${minutes / 1440} ${minutes === 1440 ? "day" : "days"}`;
  if (minutes % 60 === 0) return `Every ${minutes / 60} ${minutes === 60 ? "hour" : "hours"}`;
  return `Every ${minutes} minutes`;
}

export const percent = (change: number) => `${change > 0 ? "+" : ""}${change.toFixed(1)}%`;
export const errorText = (error: unknown) => error instanceof Error ? error.message : "Request failed";
