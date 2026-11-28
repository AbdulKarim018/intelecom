export function currencyCode(value: unknown): string | null {
  if (typeof value !== "string" || !/^[a-z]{3}$/i.test(value)) return null;
  const code = value.toUpperCase();
  return Intl.supportedValuesOf("currency").includes(code) ? code : null;
}

export function currencyDigits(currency: string): number {
  // ISO 4217 accounting units. Locale formatting may round retail prices differently.
  // https://www.six-group.com/en/products-services/financial-information/market-reference-data/data-standards.html
  const exceptions: Record<string, number> = {
    BHD: 3,
    BIF: 0,
    CLF: 4,
    CLP: 0,
    DJF: 0,
    GNF: 0,
    IQD: 3,
    ISK: 0,
    JOD: 3,
    JPY: 0,
    KMF: 0,
    KRW: 0,
    KWD: 3,
    LYD: 3,
    OMR: 3,
    PYG: 0,
    RWF: 0,
    TND: 3,
    UGX: 0,
    UYI: 0,
    UYW: 4,
    VND: 0,
    VUV: 0,
    XAF: 0,
    XOF: 0,
    XPF: 0,
  };
  return exceptions[currency] ?? 2;
}

export function minorUnits(
  price: string | null,
  currency: string | null,
): number | null {
  if (price === null || !currency || !/^\d+(\.\d+)?$/.test(price)) return null;
  const digits = currencyDigits(currency);
  const [whole = "0", fraction = ""] = price.split(".");
  if (/[1-9]/.test(fraction.slice(digits))) return null;
  const amount =
    BigInt(whole) * 10n ** BigInt(digits) +
    BigInt(fraction.slice(0, digits).padEnd(digits, "0") || "0");
  return amount <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(amount) : null;
}

export function decimalPrice(
  value: unknown,
  currency: string | null,
): string | null {
  if (typeof value !== "number" && typeof value !== "string") return null;
  const price = String(value).trim().replace(/,/g, "");
  if (!/^\d+(\.\d+)?$/.test(price)) return null;
  if (!currency) return price;
  const amount = minorUnits(price, currency);
  return amount === null ? null : formatMinor(amount, currency);
}

export function formatMinor(value: number, currency: string): string {
  const digits = currencyDigits(currency);
  const amount = BigInt(value);
  if (digits === 0) return String(amount);
  const factor = 10n ** BigInt(digits);
  return `${amount / factor}.${String(amount % factor).padStart(digits, "0")}`;
}

export function priceChange(
  previous: number | null,
  current: number | null,
  threshold: number,
): number | null {
  if (previous === null || current === null || previous <= 0) return null;
  const change = ((current - previous) / previous) * 100;
  return Math.abs(change) > threshold + Number.EPSILON * 100 ? change : null;
}
