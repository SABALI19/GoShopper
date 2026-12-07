export function nairaToKobo(value: string): number | null {
  const raw = value.trim();
  if (!/^\d+(?:\.\d{1,2})?$/.test(raw)) return null;
  const [naira, fraction = ""] = raw.split(".");
  const kobo = Number(naira) * 100 + Number(fraction.padEnd(2, "0"));
  return Number.isSafeInteger(kobo) ? kobo : null;
}

export function koboToNairaInput(kobo: number) {
  return (kobo / 100).toFixed(2);
}

export function formatKoboAsNaira(kobo: number, fractionDigits: 0 | 2 = 2) {
  return `₦${(kobo / 100).toLocaleString("en-NG", { minimumFractionDigits: fractionDigits, maximumFractionDigits: fractionDigits })}`;
}
